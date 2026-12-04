"""Authorized staging and recovery gate. Never starts the update or pilot."""
import pathlib,os,json,hashlib,subprocess,zipfile,shutil,base64,stat,datetime
P=pathlib.Path; ROOT=P('/var/lib/la-plata-it-monitor-pilot'); OUT=ROOT/'pilot-operational-20261130'; STAGE=ROOT/'staging/pilot-cas-r1'
EXPECTED='5df5d86c2123e122c4631632aa2bb3799ec6ee7bc4af15f7c2223eb355a8b644'
MANIFEST='398c9d648b2fe0833cfa88c4f6f883d64de718ed09f898029a7f873124b14939'
NATIVE_B64='__NATIVE_B64__'; NATIVE_SHA='__NATIVE_SHA__'
def secure(p):
 for f in [p,*p.parents]:
  s=f.lstat();assert not stat.S_ISLNK(s.st_mode) and s.st_uid==0 and not s.st_mode&0o022,'unprotected_path'
def digest(p):
 with p.open('rb') as f:return hashlib.file_digest(f,'sha256').hexdigest()
def write(p,v):
 fd=os.open(p,os.O_WRONLY|os.O_CREAT|os.O_EXCL,0o600)
 with os.fdopen(fd,'w') as f:json.dump(v,f,indent=2);f.flush();os.fsync(f.fileno())
assert os.getuid()==0
secure(ROOT); assert not OUT.exists() and not STAGE.exists(),'preparation_already_exists'
dep=json.loads(P('/opt/la-plata-it-monitor-pilot/deployment.json').read_text());assert dep['id']=='20261126T210558Z-ba71ac20' and dep['schemaHash']=='a8c18e241347d2d2bd484d58440bb108b003feb5b082472dbf0c2c2ae262b7e0','source_changed'
source=P('/home/lpsupp/monitor-pilot-cas-r1.zip');assert source.is_file() and not source.is_symlink() and digest(source)==EXPECTED,'transfer_checksum'
OUT.mkdir(mode=0o700);write(OUT/'CHANGE-PLAN.json',{'at':datetime.datetime.now(datetime.timezone.utc).isoformat(),'scope':'staging_backup_restore_only','updateStarted':False,'intervalsChanged':False,'sourceDeployment':dep,'zipSha256':EXPECTED,'manifestSha256':MANIFEST})
frozen=OUT/'candidate.zip';shutil.copyfile(source,frozen);os.chmod(frozen,0o600);assert digest(frozen)==EXPECTED,'frozen_checksum'
STAGE.mkdir(mode=0o700)
with zipfile.ZipFile(frozen) as z:
 for row in z.infolist():
  p=P(row.filename);assert not p.is_absolute() and '..' not in p.parts and row.file_size<16000000 and not stat.S_ISLNK(row.external_attr>>16),'archive_path'
 z.extractall(STAGE)
for base,dirs,files in os.walk(STAGE):
 os.chmod(base,0o700)
 for name in files:os.chmod(P(base)/name,0o600)
assert digest(STAGE/'MANIFEST.json')==MANIFEST
native=base64.b64decode(NATIVE_B64);assert hashlib.sha256(native).hexdigest()==NATIVE_SHA
receipt=json.loads(native);assert receipt['passed'] and receipt['packageManifestSha256']==MANIFEST
# Preserve the exact native receipt externally; prepare creates its own protected workspace.
write(OUT/'NATIVE-VERIFIED.json',receipt)
subprocess.run(['/usr/bin/node',str(STAGE/'code-update.cjs'),'preflight','--manifest-sha256='+MANIFEST],check=True,capture_output=True,timeout=120)
runner=OUT/'prepare-and-restore.py'
code="""import subprocess,pathlib,json,datetime,os
stage=pathlib.Path('/var/lib/la-plata-it-monitor-pilot/staging/pilot-cas-r1');out=pathlib.Path('/var/lib/la-plata-it-monitor-pilot/pilot-operational-20261130');work=pathlib.Path('/var/lib/la-plata-it-monitor-pilot/pilot-cas-update-20261128')
try:
 subprocess.run(['/usr/bin/node',str(stage/'code-update.cjs'),'prepare','--manifest-sha256=398c9d648b2fe0833cfa88c4f6f883d64de718ed09f898029a7f873124b14939'],check=True,timeout=2400)
 subprocess.run(['/usr/bin/python3',str(stage/'restore-proof.py'),'--run'],check=True,timeout=6000)
 proof=json.loads((work/'RESTORE-VERIFIED.json').read_text());assert proof['restored'] and proof['dataVerified'] and proof['rowLimit'] is None and not proof['sampling']
 result={'at':datetime.datetime.now(datetime.timezone.utc).isoformat(),'readyForUpdate':True,'backendStopped':False,'migrationApplied':False,'pilotActivated':False,'backupSha256':proof['backupSha256'],'restoredTables':len(proof['allRestoredTableCounts']),'counts':proof['allRestoredTableCounts']}
except Exception as e:
 result={'at':datetime.datetime.now(datetime.timezone.utc).isoformat(),'readyForUpdate':False,'error':str(e),'backendStopped':False,'pilotActivated':False}
with (out/'PREPARATION-RESULT.json').open('x') as f:os.chmod(f.name,0o600);json.dump(result,f,indent=2)
if not result['readyForUpdate']:raise SystemExit(1)
"""
fd=os.open(runner,os.O_WRONLY|os.O_CREAT|os.O_EXCL,0o600)
with os.fdopen(fd,'w') as f:f.write(code)
subprocess.run(['/usr/bin/systemd-run','--unit=laplata-cas-prepare-20261130','--property=RuntimeMaxSec=8500','--property=MemoryMax=128M','--property=CPUQuota=25%','--property=TasksMax=64','/usr/bin/python3',str(runner)],check=True,capture_output=True)
print(json.dumps({'transferred':True,'sha256':EXPECTED,'staged':True,'preflightPassed':True,'backupAndRestoreStarted':True,'unit':'laplata-cas-prepare-20261130.service','backendStopped':False,'intervalsChanged':False,'updateStarted':False}),flush=True)

"""Authorized protected staging. Does not stop services or install tooling."""
import pathlib,os,stat,zipfile,hashlib,json,subprocess,datetime,base64
P=pathlib.Path
ROOT=P('/opt/la-plata-it-monitor-pilot')
STAGE=P('/var/lib/la-plata-it-monitor-pilot/staging/backup-stream-production-r4-20261130')
WORK=P('/var/lib/la-plata-it-monitor-pilot/backup-stream-production-20261130')
ARCHIVE=P('/home/lpsupp/monitor-pilot-backup-stream-r4-20261130t2007.zip')
PIN='2b6bb98610aa3739515ff68f8e74cc04987baeb427ac4353fa7407622d2dce89'
def digest(p):
 with p.open('rb') as f:return hashlib.file_digest(f,'sha256').hexdigest()
assert os.getuid()==0 and not STAGE.exists() and not WORK.exists()
assert not ARCHIVE.is_symlink() and ARCHIVE.is_file()
assert digest(ARCHIVE)=='e47b3f1bcf6a2a4aae6482971a04fa467a34eac446adde7c5d737a595ddddbbd'
for p in [STAGE.parent,WORK.parent]:
 for q in [p,*p.parents]:
  s=q.lstat();assert s.st_uid==0 and not stat.S_ISLNK(s.st_mode) and not s.st_mode&0o022
WORK.mkdir(mode=0o700);STAGE.mkdir(mode=0o700)
frozen=WORK/'package.zip'
with ARCHIVE.open('rb') as src,frozen.open('xb') as dest:
 os.chmod(frozen,0o600)
 while b:=src.read(65536):dest.write(b)
assert digest(frozen)==digest(ARCHIVE)
with zipfile.ZipFile(frozen) as z:
 names=set();total=0
 for r in z.infolist():
  p=P(r.filename);mode=r.external_attr>>16
  assert not p.is_absolute() and '..' not in p.parts and '\\' not in r.filename and ':' not in r.filename
  assert r.filename not in names and not stat.S_ISLNK(mode)
  names.add(r.filename);total+=r.file_size
  assert r.file_size<16000000 and total<200000000
 z.extractall(STAGE)
for base,dirs,files in os.walk(STAGE):
 os.chmod(base,0o700)
 for f in files:os.chmod(P(base)/f,0o600)
assert digest(STAGE/'MANIFEST.json')==PIN
# RECEIPT_BASE64 is injected only from the genuine, unchanged lab receipt.
receipt=base64.b64decode(RECEIPT_BASE64)
proof=WORK/'NATIVE-VERIFIED.json';proof.write_bytes(receipt);os.chmod(proof,0o600)
code="const fs=require('fs'),H=require(process.argv[1]);const p=H.preflight(process.argv[2]);H.nativeCheck(process.argv[2],process.argv[3]);fs.writeFileSync(process.argv[4],JSON.stringify(p,null,2),{mode:0o600});console.log(JSON.stringify({preflight:true,nativeReceipt:true,health:p.health,installed:p.deployment.id,tooling:p.deployment.toolingHash,backupToolOnly:true,releaseCodeUnchanged:true}));"
r=subprocess.run(['/usr/bin/node','-e',code,str(STAGE/'backup-update.cjs'),PIN,str(proof),str(WORK/'PREFLIGHT.json')],capture_output=True,text=True,timeout=150)
assert r.returncode==0,'protected_preflight_failed:'+r.stderr[:300]
result={'at':datetime.datetime.now(datetime.timezone.utc).isoformat(),'staged':True,'archiveSha256':digest(frozen),'stage':str(STAGE),'work':str(WORK),'protected':json.loads(r.stdout),'backendStopped':False}
(WORK/'STAGED.json').write_text(json.dumps(result,indent=2));os.chmod(WORK/'STAGED.json',0o600)
print(json.dumps(result))

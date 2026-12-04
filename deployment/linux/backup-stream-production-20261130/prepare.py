"""Custody the proven stale lock, then invoke the tested backup preparation."""
import pathlib,os,stat,json,datetime,subprocess,hashlib,secrets
P=pathlib.Path;W=P('/var/lib/la-plata-it-monitor-pilot/backup-stream-production-20261130')
STAGE=P('/var/lib/la-plata-it-monitor-pilot/staging/backup-stream-production-r4-20261130')
UNIT='la-plata-it-monitor-pilot';ROOT=P('/opt/la-plata-it-monitor-pilot')
def run(a,t=45):
 r=subprocess.run(a,capture_output=True,text=True,timeout=t)
 assert r.returncode==0,'command_failed:'+P(a[0]).name
 return r.stdout.strip()
def save(name,v):
 p=W/name;p.write_text(json.dumps(v,indent=2));os.chmod(p,0o600)
def secure(p):
 for q in [p,*p.parents]:
  s=q.lstat();assert s.st_uid==0 and not stat.S_ISLNK(s.st_mode) and not s.st_mode&0o022
assert os.getuid()==0
applied=json.loads((W/'APPLY-RESULT.json').read_text());assert applied['exitCode']==0 and applied['guard']['ok']
assert json.loads((ROOT/'deployment.json').read_text())['toolingHash']=='eecbb6d4a9c02556729915bc5065f972a5b5914ccf99062b0e56090c6e7b1840'
assert run(['systemctl','is-active',UNIT+'.service'])=='active'
assert json.loads(P('/run/'+UNIT+'/status.json').read_text())['ok']
assert not (W/'LOCK-CUSTODY.json').exists()
run(['systemctl','stop',UNIT+'-backup.timer'])
try:
 state=dict(x.split('=',1) for x in run(['systemctl','show',UNIT+'-backup.service','-p','ActiveState,MainPID,Result']).splitlines())
 assert state['ActiveState'] in ['failed','inactive'] and state['MainPID']=='0'
 for d in P('/proc').iterdir():
  if not d.name.isdigit():continue
  try:
   if (d/'comm').read_text().strip() in ['pg_dump','pg_restore','openssl']:
    assert UNIT+'-backup.service' not in (d/'cgroup').read_text(),'backup_child_still_running'
  except (FileNotFoundError,PermissionError,ProcessLookupError):pass
 lock=P('/run/'+UNIT+'/backup.lock');secure(lock);s=lock.lstat()
 assert stat.S_ISREG(s.st_mode) and stat.S_IMODE(s.st_mode)==0o600 and s.st_size==0
 destination=lock.with_name('backup.lock.custody-20261130-'+secrets.token_hex(6));assert not destination.exists()
 record={'at':datetime.datetime.now(datetime.timezone.utc).isoformat(),'from':str(lock),'to':str(destination),'inode':s.st_ino,'uid':s.st_uid,'mode':'0600','size':s.st_size,'mtimeNs':s.st_mtime_ns,'sha256':hashlib.sha256(b'').hexdigest(),'backupUnitBefore':state,'activeChildExcluded':True,'removed':False}
 save('LOCK-CUSTODY-INTENT.json',record)
 assert lock.lstat()==s
 os.rename(lock,destination)
 assert destination.lstat().st_ino==s.st_ino and not lock.exists()
 save('LOCK-CUSTODY.json',record)
 run(['systemctl','reset-failed',UNIT+'-backup.service'])
finally:
 run(['systemctl','start',UNIT+'-backup.timer'])
code="const U=require(process.argv[1]);U.prepare(process.argv[2]).then(x=>console.log(JSON.stringify(x))).catch(e=>{console.error(e.message);process.exitCode=1;});"
r=subprocess.run(['/usr/bin/systemd-run','--quiet','--unit=laplata-backup-stream-production-prepare-20261130','--property=Type=exec','--property=RuntimeMaxSec=2100','--property=MemoryMax=192M','--property=MemorySwapMax=0','--property=CPUQuota=25%','--property=TasksMax=64','--property=NoNewPrivileges=yes','--property=StandardOutput=append:'+str(W/'BACKUP-PREPARE.log'),'--property=StandardError=append:'+str(W/'BACKUP-PREPARE.log'),'/usr/bin/node','-e',code,str(STAGE/'cas/code-update.cjs'),'5d61c9af3d7cf7ffc35359df4e95cec51ac189dd49b9607f0217f2b9a81c3ddc'],capture_output=True,text=True,timeout=30)
assert r.returncode==0,'prepare_launch_failed'
print(json.dumps({'lockCustodied':True,'retained':str(destination),'backupLaunched':True,'backendStopped':False,'codeUpdateApplied':False}))

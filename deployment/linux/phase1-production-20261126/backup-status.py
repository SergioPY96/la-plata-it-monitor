"""Read-only verification of the already started encrypted backup. NO systemctl start."""
import os,pathlib,json,subprocess,datetime,time,hashlib,gzip,base64
P=pathlib.Path;assert os.getuid()==0
R=P('/opt/la-plata-it-monitor-pilot');unit='la-plata-it-monitor-pilot';d=json.loads((R/'deployment.json').read_text());assert d['id']=='20261123T143130Z-82f6dd49'
def run(a):
 r=subprocess.run(a,capture_output=True,text=True,timeout=30,env={'PATH':'/usr/sbin:/usr/bin:/sbin:/bin','LANG':'C.UTF-8'})
 if r.returncode:raise RuntimeError('readonly_backup_status_failed:'+P(a[0]).name)
 return r.stdout.strip()
deadline=time.monotonic()+1860
while True:
 state=dict(line.split('=',1) for line in run(['systemctl','show',unit+'-backup.service','-p','ActiveState,Result,ExecMainStatus']).splitlines() if '=' in line)
 if state['ActiveState'] in ('inactive','failed'):break
 if time.monotonic()>deadline:raise RuntimeError('backup_completion_not_confirmed_within_deadline')
 time.sleep(5)
assert state=={'Result':'success','ExecMainStatus':'0','ActiveState':'inactive'}
files=sorted(P('/var/backups/la-plata-it-monitor-pilot').glob('*.dump.cms'),key=lambda p:p.stat().st_mtime,reverse=True);assert files
f=files[0];assert f.stat().st_mtime>=datetime.datetime(2026,11,26,17,7,44,tzinfo=datetime.timezone.utc).timestamp()
assert not f.is_symlink() and f.stat().st_uid==0 and not f.stat().st_mode&0o077
meta=json.loads(P(str(f)+'.json').read_text())
with f.open('rb') as stream:sha=hashlib.file_digest(stream,'sha256').hexdigest()
assert sha==meta['sha256'] and meta.get('encrypted')=='CMS AES-256'
assert json.loads((R/'deployment.json').read_text())==d
assert run(['systemctl','is-active',unit+'.service'])=='active'
pid=run(['systemctl','show',unit+'.service','-p','MainPID','--value']);assert pid=='1803707'
health=json.loads(run(['/usr/bin/node',str(R/'tools/production-6518/health.cjs')]))
result={'at':datetime.datetime.now(datetime.timezone.utc).isoformat(),'backupCreated':True,'verificationOnly':True,'newBackupStartedByThisScript':False,'file':str(f),'sha256':sha,'bytes':f.stat().st_size,'backupMetadataAt':meta.get('at'),'encrypted':meta['encrypted'],'backendPidUnchanged':True,'backendStopped':False,'migrationApplied':False,'health':health,'deployment':d,'restoreVerified':False,'blockedReason':'exact_package_restore_history_limit_100000_exceeded'}
packed=gzip.compress(json.dumps(result,separators=(',',':')).encode(),mtime=0);encoded=base64.b64encode(packed).decode();print('PHASE1_BACKUP_BEGIN',flush=True)
for i in range(0,len(encoded),100):print('PHASE1_DATA='+encoded[i:i+100],flush=True)
print('PHASE1_SHA256='+hashlib.sha256(packed).hexdigest(),flush=True);print('PHASE1_BACKUP_END',flush=True)

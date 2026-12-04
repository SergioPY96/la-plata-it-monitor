"""Authorized existing encrypted backup only. Never stops backend or applies migrations."""
import os,pathlib,json,subprocess,datetime,time,hashlib,gzip,base64
P=pathlib.Path;assert os.getuid()==0
R=P('/opt/la-plata-it-monitor-pilot');unit='la-plata-it-monitor-pilot';d=json.loads((R/'deployment.json').read_text())
assert d['id']=='20261123T143130Z-82f6dd49' and d['schemaHash']=='fbb18366a859eac691c4c7e0288cac7393773927ab0b633ef23d4935e9aa19ce'
assert json.loads(P('/run/la-plata-it-monitor-pilot/status.json').read_text())['ok'] is True
def run(a,timeout=30):
 r=subprocess.run(a,capture_output=True,text=True,timeout=timeout,env={'PATH':'/usr/sbin:/usr/bin:/sbin:/bin','LANG':'C.UTF-8'})
 if r.returncode:raise RuntimeError('backup_command_failed:'+P(a[0]).name)
 return r.stdout.strip()
assert run(['systemctl','is-active',unit+'.service'])=='active'
beforePid=run(['systemctl','show',unit+'.service','-p','MainPID','--value']);started=datetime.datetime.now(datetime.timezone.utc);start=time.time()
run(['systemctl','start',unit+'-backup.service'],timeout=1860)
state=run(['systemctl','show',unit+'-backup.service','-p','ActiveState,Result,ExecMainStatus'])
assert 'Result=success' in state and 'ExecMainStatus=0' in state and 'ActiveState=inactive' in state
backups=sorted(P('/var/backups/la-plata-it-monitor-pilot').glob('*.dump.cms'),key=lambda p:p.stat().st_mtime,reverse=True);assert backups and backups[0].stat().st_mtime>=start-5
f=backups[0];meta=json.loads(P(str(f)+'.json').read_text());sha=hashlib.file_digest(f.open('rb'),'sha256').hexdigest();assert sha==meta['sha256']
assert json.loads((R/'deployment.json').read_text())==d
assert run(['systemctl','is-active',unit+'.service'])=='active'
afterPid=run(['systemctl','show',unit+'.service','-p','MainPID','--value']);assert beforePid==afterPid
health=json.loads(run(['/usr/bin/node',str(R/'tools/production-6518/health.cjs')]))
result={'at':datetime.datetime.now(datetime.timezone.utc).isoformat(),'startedAt':started.isoformat(),'backupCreated':True,'file':str(f),'sha256':sha,'bytes':f.stat().st_size,'encrypted':meta.get('encrypted'),'durationSeconds':time.time()-start,'backendPidUnchanged':True,'backendStopped':False,'migrationApplied':False,'historyChangedByThisAction':False,'health':health,'deployment':d,'restoreVerified':False,'blockedReason':'exact_package_restore_history_limit_100000_exceeded'}
packed=gzip.compress(json.dumps(result,separators=(',',':')).encode(),mtime=0);encoded=base64.b64encode(packed).decode();print('PHASE1_BACKUP_BEGIN',flush=True)
for i in range(0,len(encoded),100):print('PHASE1_DATA='+encoded[i:i+100],flush=True)
print('PHASE1_SHA256='+hashlib.sha256(packed).hexdigest(),flush=True);print('PHASE1_BACKUP_END',flush=True)

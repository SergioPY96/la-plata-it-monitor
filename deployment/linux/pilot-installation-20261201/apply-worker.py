"""Run only the native-validated CAS code updater, preserving schema and intervals."""
import pathlib,subprocess,json,os,time,datetime,hashlib
P=pathlib.Path;W=P('/var/lib/la-plata-it-monitor-pilot/pilot-installation-20261201')
S=P('/var/lib/la-plata-it-monitor-pilot/staging/backup-stream-production-r4-20261130');U='la-plata-it-monitor-pilot'
def save(n,v):
 p=W/n;t=p.with_suffix('.next');t.write_text(json.dumps(v,indent=2));os.chmod(t,0o600);os.replace(t,p)
def run(a):
 r=subprocess.run(a,capture_output=True,text=True,timeout=45);assert r.returncode==0;return r.stdout.strip()
def now():return datetime.datetime.now(datetime.timezone.utc).isoformat()
assert os.getuid()==0 and not (W/'APPLY-RESULT.json').exists()
for p in ['/opt/'+U+'/observer-0103','/etc/'+U+'/observer-0103','/var/lib/'+U+'/observer-0103','/etc/systemd/system/la-plata-monitor-pilot-0103-observer.timer']:
 assert not P(p).exists(),'observer_destination_conflict'
intent=json.loads((W/'FRESH-BACKUP-INTENT.json').read_text())
bunit=dict(x.split('=',1) for x in run(['systemctl','show',U+'-backup.service','-p','ActiveState,Result,ExecMainStatus,MemoryPeak,MemoryMax']).splitlines())
assert bunit['ActiveState']=='inactive' and bunit['Result']=='success' and bunit['ExecMainStatus']=='0'
files=sorted(P('/var/backups/'+U).glob('*.dump.cms'),key=lambda p:p.stat().st_mtime,reverse=True);backup=files[0]
assert backup.name not in intent['existingNames'] and backup.stat().st_mtime>=datetime.datetime.fromisoformat(intent['at']).timestamp()
with backup.open('rb') as f:sha=hashlib.file_digest(f,'sha256').hexdigest()
assert sha==json.loads(P(str(backup)+'.json').read_text())['sha256']
assert int(bunit['MemoryMax'])==192*1024**2
peak=int(bunit['MemoryPeak']) if bunit['MemoryPeak'].isdigit() else None
if peak is not None:assert peak<=int(bunit['MemoryMax'])
save('FRESH-BACKUP.json',{'at':now(),'path':str(backup),'sha256':sha,'bytes':backup.stat().st_size,'metadataMatched':True,'unit':bunit,'memoryPeakBytes':peak,'memoryPeakAvailableAfterExit':peak is not None,'memoryLimitBytes':int(bunit['MemoryMax']),'successfulExit':True,'restoredInThisPhase':False,'fullRestoreReceiptRetained':'/var/lib/'+U+'/pilot-cas-stream-update-20261130/RESTORE-VERIFIED.json'})
args=['/usr/bin/node',str(S/'cas/code-update.cjs'),'apply','--manifest-sha256=5d61c9af3d7cf7ffc35359df4e95cec51ac189dd49b9607f0217f2b9a81c3ddc','--confirm=CODE_ONLY_KEEP_020']
save('APPLY-PLAN.json',{'at':now(),'authorized':True,'scope':'Only validated CAS backend code, schema 020 unchanged, preserve backup hotfix, all intervals; do not activate observer','command':args,'rollback':'automatic protected updater rollback on mandatory failure'})
start=time.monotonic();events=[];last=None
with (W/'APPLY.log').open('xb') as log:
 os.chmod(W/'APPLY.log',0o600);child=subprocess.Popen(args,stdout=log,stderr=subprocess.STDOUT)
 while child.poll() is None:
  state=dict(x.split('=',1) for x in run(['systemctl','show',U+'.service','-p','ActiveState,SubState,MainPID']).splitlines())
  if state!=last:
   events.append({'at':now(),'elapsedSeconds':round(time.monotonic()-start,3),**state});last=state;save('APPLY-TIMELINE.json',events)
  time.sleep(.5)
 rc=child.wait()
health=json.loads(run(['/usr/bin/node','/opt/'+U+'/tools/production-6518/health.cjs']))
dep=json.loads(P('/opt/'+U+'/deployment.json').read_text());guard=json.loads(P('/run/'+U+'/status.json').read_text())
value={'at':now(),'exitCode':rc,'elapsedSeconds':round(time.monotonic()-start,3),'deployment':dep,'health':health,'guard':{'ok':guard['ok'],'reasons':guard['reasons']},'events':events,'migrationsApplied':False,'pilotActivated':False,'postgresOrHostRestarted':False}
save('APPLY-RESULT.json',value)
assert rc==0 and dep['stage']=='6.5.42-pilot-cas' and health['ready'] and guard['ok'],'protected_apply_failed_review_rollback'

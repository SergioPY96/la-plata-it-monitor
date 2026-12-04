"""Execute the exact tested tooling-only CLI and observe its controlled pause."""
import pathlib,subprocess,json,time,datetime,os
P=pathlib.Path;WORK=P('/var/lib/la-plata-it-monitor-pilot/backup-stream-production-20261130')
STAGE=P('/var/lib/la-plata-it-monitor-pilot/staging/backup-stream-production-r4-20261130')
UNIT='la-plata-it-monitor-pilot.service'
def save(name,value):
 p=WORK/name;t=p.with_suffix('.next');t.write_text(json.dumps(value,indent=2));os.chmod(t,0o600);os.replace(t,p)
def now():return datetime.datetime.now(datetime.timezone.utc).isoformat()
assert os.getuid()==0 and not (WORK/'APPLY-RESULT.json').exists()
args=['/usr/bin/node',str(STAGE/'backup-update.cjs'),'apply','--manifest-sha256=2b6bb98610aa3739515ff68f8e74cc04987baeb427ac4353fa7407622d2dce89','--confirm=BACKUP_STREAM_ONE_FILE_ONLY','--native-evidence='+str(WORK/'NATIVE-VERIFIED.json')]
save('APPLY-PLAN.json',{'at':now(),'authorizedScope':'Only protected backup tool streaming correction; controlled monitor stop/start; no CAS backend code update, no SQL migrations, no interval changes','command':args,'automaticRollback':'tested installer handles mandatory failures','baselineBackup':'20261128T054012364Z-a976516b.dump.cms'})
at=time.monotonic();events=[];last=None
with (WORK/'APPLY-CLI.log').open('xb') as log:
 os.chmod(WORK/'APPLY-CLI.log',0o600)
 child=subprocess.Popen(args,stdout=log,stderr=subprocess.STDOUT)
 while child.poll() is None:
  r=subprocess.run(['/usr/bin/systemctl','show',UNIT,'-p','ActiveState,SubState,MainPID'],capture_output=True,text=True,timeout=8)
  row=dict(l.split('=',1) for l in r.stdout.splitlines() if '=' in l)
  if row!=last:events.append({'at':now(),'elapsedSeconds':round(time.monotonic()-at,3),**row});last=row;save('APPLY-TIMELINE.json',events)
  time.sleep(.5)
 rc=child.wait()
unit=subprocess.run(['/usr/bin/systemctl','show',UNIT,'-p','ActiveState,SubState,MainPID,NRestarts,ActiveEnterTimestamp,ActiveEnterTimestampMonotonic,InactiveEnterTimestamp,InactiveEnterTimestampMonotonic,InactiveExitTimestamp,InactiveExitTimestampMonotonic'],capture_output=True,text=True,timeout=10)
guard=json.loads(P('/run/la-plata-it-monitor-pilot/status.json').read_text())
deployment=json.loads(P('/opt/la-plata-it-monitor-pilot/deployment.json').read_text())
health=subprocess.run(['/usr/bin/node','/opt/la-plata-it-monitor-pilot/tools/production-6518/health.cjs'],capture_output=True,text=True,timeout=35)
result={'at':now(),'exitCode':rc,'commandElapsedSeconds':round(time.monotonic()-at,3),'unit':unit.stdout,'guard':{'ok':guard.get('ok'),'reasons':guard.get('reasons')},'deployment':deployment,'health':json.loads(health.stdout) if health.returncode==0 else {'ready':False},'events':events,'backupToolOnly':True,'sqlMigrationsApplied':False}
save('APPLY-RESULT.json',result)
assert rc==0 and result['health']['ready'] and guard['ok'], 'protected_update_failed_review_result'

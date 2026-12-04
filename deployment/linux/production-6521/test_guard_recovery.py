from pathlib import Path
import json,hashlib,os,time
R=Path('/opt/la-plata-it-monitor-pilot');W=R/'validation-6521';p=R/'run-6521-probes2-reviewed.py';b=p.read_bytes();assert hashlib.sha256(b).hexdigest()=='f27911d7f9cbd2d8e7de49c2d34d6fabdf0a699ce81d80ef9299cb6d6c923181';n={'__name__':'verified'};exec(compile(b,str(p),'exec'),n)
f=Path('/etc/la-plata-it-monitor-pilot/private/pilot.json');before=f.read_bytes();assert n['run'](['systemctl','is-active','la-plata-it-monitor-pilot.service'])['out']=='active';assert not (W/'pilot-before-fault.json').exists() or (W/'pilot-before-fault.json').read_bytes()==before;
if not (W/'pilot-before-fault.json').exists():n['write'](W/'pilot-before-fault.json',before)
n['event']('inject_expired_own_pilot_policy_verify_guard_fail_closed_and_restore')
result={};restored=False
try:
 c=json.loads(before);c['expiresAt']='2020-01-01T00:00:00Z';tmp=f.with_name(f.name+'.fault-6521');n['write'](tmp,c,0o640,gid=988);os.replace(tmp,f)
 r=n['run'](['systemctl','start','la-plata-it-monitor-pilot-guard.service'],timeout=60)
 assert r['code']!=0,'guard_did_not_reject_expired_policy'
 for _ in range(50):
  if n['run'](['systemctl','is-active','la-plata-it-monitor-pilot.service'])['out']=='inactive':break
  time.sleep(.2)
 assert n['run'](['systemctl','is-active','la-plata-it-monitor-pilot.service'])['out']=='inactive','backend_not_stopped'
 assert n['run'](['systemctl','is-active','la-plata-it-monitor-pilot-guard.timer'])['out']=='inactive','guard_timer_not_stopped'
 row=json.loads(Path('/run/la-plata-it-monitor-pilot/status.json').read_bytes());assert row['ok'] is False
 result={'expiredPolicyRejected':True,'backendStoppedByGuard':True,'guardTimerStopped':True,'noControlsDisabled':True}
finally:
 tmp=f.with_name(f.name+'.restore-6521');n['write'](tmp,before,0o640,gid=988);os.replace(tmp,f);restored=True
try:
 n['ok'](['systemctl','start','la-plata-it-monitor-pilot.service'],'recovery_start',timeout=90)
 for attempt in range(10):
  probe=n['run'](['/usr/bin/node',str(R/'tools/production-6518/health.cjs')],timeout=8)
  if probe['code']==0:break
  time.sleep(.5)
 assert probe['code']==0,'recovery_readiness_deadline'
 h=json.loads(probe['out'])
 assert h['ready'] and h['scheduler_status']=='disabled'
 result.update(policyRestored=restored,recovered=True,health=h,permanentAutostart=False)
 n['write'](W/'guard-recovery.json',result);n['event']('guard_recovery_verified');print(json.dumps(result))
except:
 n['run'](['systemctl','stop','la-plata-it-monitor-pilot.service','la-plata-it-monitor-pilot-guard.timer'],timeout=70)
 raise

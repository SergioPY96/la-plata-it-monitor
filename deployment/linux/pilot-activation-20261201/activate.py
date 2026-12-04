"""Coordinate the tested CLI with existing due dates; no direct interval SQL writes."""
import pathlib,subprocess,json,os,time,datetime,math
P=pathlib.Path;W=P('/var/lib/la-plata-it-monitor-pilot/pilot-activation-20261201');C=P('/etc/la-plata-it-monitor-pilot/observer-0103');D=P('/var/lib/la-plata-it-monitor-pilot/observer-0103');O='/opt/la-plata-it-monitor-pilot/observer-0103';UNIT='la-plata-monitor-pilot-0103-observer'
def now():return datetime.datetime.now(datetime.timezone.utc).isoformat()
def save(n,v):
 p=W/n;t=p.with_suffix('.next');t.write_text(json.dumps(v,indent=2));os.chmod(t,0o600);os.replace(t,p)
def run(a,t=45):
 r=subprocess.run(a,capture_output=True,text=True,timeout=t);assert r.returncode==0,'dependency_failed:'+P(a[0]).name;return r.stdout.strip()
def sql(q):
 r=subprocess.run(['/usr/bin/psql','-XqAt','-w','-v','ON_ERROR_STOP=1'],input=q,capture_output=True,text=True,timeout=20,env={'PATH':'/usr/bin:/bin','LANG':'C.UTF-8','PGSERVICEFILE':'/etc/la-plata-it-monitor-pilot/admin/pg_service.conf','PGSERVICE':'lp_monitor_pilot_backup'});assert r.returncode==0,'readonly_query_failed';return json.loads(r.stdout)
def prepared():
 assert json.loads((D/'STATE.json').read_text())['phase']=='prepared' and not (C/'ACTIVATED.json').exists()
 assert json.loads((C/'APPROVAL.json').read_text())['approved'] is False
def due():
 return sql("BEGIN READ ONLY;SET LOCAL statement_timeout='5s';SELECT json_agg(json_build_object('id',device_id::text,'interval',interval_seconds,'method',check_method,'due',extract(epoch FROM next_due_at))) FROM device_monitoring WHERE device_id IN(5,11);ROLLBACK;")
assert os.getuid()==0 and json.loads((W/'SANDBOX-VERIFIED.json').read_text())['passed']
assert not (W/'ACTIVATION-RESULT.json').exists();prepared()
plan=json.loads((C/'PLAN.json').read_text());before=json.loads((W/'PREFLIGHT.json').read_text())
save('AUTHORIZATION.json',{'at':now(),'reference':'USER_AUTHORIZED_PILOT_0103_24H_20261201','targets':['5','11'],'durationSeconds':86400,'scope':'general diagnosis intervals only','responsible':'usuario solicitante; conflictos en journal/OPERATOR-REQUIRED.json','source':'explicit user authorization in this session'})
deadline=time.monotonic()+1800
while True:
 prepared();assert time.monotonic()<deadline,'safe_common_due_window_not_available'
 rows=due();assert len(rows)==2 and all(x['interval']==900 and x['method']=='isapi' for x in rows)
 stamp=time.time();candidate=math.ceil((stamp+12)/60)*60
 offsets=[float(x['due'])-candidate for x in rows]
 if all(30<=x<=280 for x in offsets):
  save('SCHEDULED.json',{'at':now(),'candidateUtc':datetime.datetime.fromtimestamp(candidate,datetime.timezone.utc).isoformat(),'offsetsSeconds':offsets,'reason':'preserve existing next_due_at; align first observer sample with minute timer','due':rows})
  while time.time()<candidate-8:
   prepared();time.sleep(min(5,max(.05,candidate-8-time.time())))
  prepared()
  check=json.loads(run(['/usr/bin/node',O+'/runner.cjs','--check']));assert check['checked'] and check['writeRequests']==0
  q=run(['/usr/bin/node','-e','process.stdout.write(require(process.argv[1]).query(Date.now()-300000,Date.now()))',O+'/ops.cjs'])
  raw=sql(q);canonical=lambda r:sorted([{k:x.get(k) for k in ['id','number','device_type','enabled','branch_enabled','lifecycle_status','interval_seconds','check_method','recording_enabled','recording_interval','clock']} for x in r],key=lambda x:int(x['id']))
  assert canonical(raw['configuration'])==canonical(before['configuration']),'foreign_configuration_change'
  t=plan['thresholds'];assert raw['schedulerP95Ms']<=t['maxSchedulerP95Ms'] and raw['schedulerMaxMs']<=t['maxSchedulerMs'] and raw['pending']<=t['maxPending'] and raw['connections']<=t['maxConnections'] and raw['duplicateResults']==raw['unrecoveredExpiredLeases']==0 and raw['clockGapMaxSeconds']<=450
  while time.time()<candidate:time.sleep(min(.1,candidate-time.time()))
  if time.time()>candidate+3:continue
  prepared();rows=due()
  if not all(25<=float(x['due'])-time.time()<=285 for x in rows):continue
  break
 else:
  save('WAITING.json',{'at':now(),'targets':rows,'reason':'waiting_for_safe_existing_due_dates; intervals unchanged'});time.sleep(5)
assert json.loads(P('/opt/la-plata-it-monitor-pilot/deployment.json').read_text())['id']==plan['expectedRelease']
approval={'approved':True,'release':plan['expectedRelease'],'durationSeconds':86400,'targets':['5','11'],'reference':'USER_AUTHORIZED_PILOT_0103_24H_20261201','validUntil':datetime.datetime.fromtimestamp(time.time()+600,datetime.timezone.utc).isoformat(),'responsible':'usuario solicitante; seguimiento local de conflictos','authorizedAt':now()}
save('APPROVAL-BEFORE.json',json.loads((C/'APPROVAL.json').read_text()));temp=C/'APPROVAL.activation-next';fd=os.open(temp,os.O_CREAT|os.O_EXCL|os.O_WRONLY,0o600)
with os.fdopen(fd,'w') as f:json.dump(approval,f);f.flush();os.fsync(f.fileno())
os.replace(temp,C/'APPROVAL.json');save('APPROVAL-APPLIED.json',approval)
with (W/'ACTIVATE.log').open('xb') as log:
 os.chmod(W/'ACTIVATE.log',0o600);r=subprocess.run(['/usr/bin/node',O+'/runner.cjs','--activate','--confirm=ACTIVATE_PILOT_0103_24H'],stdout=log,stderr=subprocess.STDOUT,timeout=90)
state=json.loads((D/'STATE.json').read_text())
timer=dict(x.split('=',1) for x in run(['systemctl','show',UNIT+'.timer','-p','ActiveState,UnitFileState,NextElapseUSecRealtime,LastTriggerUSec']).splitlines())
value={'at':now(),'exitCode':r.returncode,'state':state,'timer':timer,'activationLog':str(W/'ACTIVATE.log'),'nextDueWasNotModifiedByCoordinator':True,'originalCliEnablesTimerBeforeFirstPatch':True}
save('ACTIVATION-RESULT.json',value)
assert r.returncode==0 and state['phase'] in ['observing','activating'] and timer['ActiveState']=='active' and timer['UnitFileState']=='enabled','activation_not_confirmed_review_safe_state'

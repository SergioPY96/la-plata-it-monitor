"""Read-only pilot state, execution metadata and preserved configuration scope."""
import pathlib,json,subprocess,datetime,os
P=pathlib.Path;W=P('/var/lib/la-plata-it-monitor-pilot/pilot-activation-20261201');D=P('/var/lib/la-plata-it-monitor-pilot/observer-0103');C=P('/etc/la-plata-it-monitor-pilot/observer-0103');O='/opt/la-plata-it-monitor-pilot/observer-0103'
out={'at':datetime.datetime.now(datetime.timezone.utc).isoformat(),'files':{}}
for n in ['PREFLIGHT.json','SANDBOX-VERIFIED.json','SCHEDULED.json','WAITING.json','AUTHORIZATION.json','APPROVAL-APPLIED.json','ACTIVATION-RESULT.json']:
 p=W/n
 if p.exists():out['files'][n]=json.loads(p.read_text())
out['state']=json.loads((D/'STATE.json').read_text());out['markerPresent']=(C/'ACTIVATED.json').exists()
log=D/'metrics.jsonl';out['samples']=[]
if log.exists():
 with log.open('rb') as f:f.seek(max(0,log.stat().st_size-160000));text=f.read(160000).decode(errors='replace')
 for l in text.splitlines():
  try:out['samples'].append(json.loads(l))
  except ValueError:pass
notice=D/'OPERATOR-REQUIRED.json'
if notice.exists():out['operatorRequired']=json.loads(notice.read_text())
out['log']=(W/'ACTIVATE.log').read_text()[-2000:] if (W/'ACTIVATE.log').exists() else ''
out['guard']=json.loads(P('/run/la-plata-it-monitor-pilot/status.json').read_text())
units=['laplata-pilot-0103-activation-20261201.service','la-plata-monitor-pilot-0103-observer.timer','la-plata-monitor-pilot-0103-observer.service','la-plata-it-monitor-pilot.service']
r=subprocess.run(['systemctl','show',*units,'-p','Id,ActiveState,SubState,MainPID,Result,ExecMainStatus,UnitFileState,NextElapseUSecRealtime,LastTriggerUSec,ConditionResult'],capture_output=True,text=True,timeout=20);out['units']=r.stdout
q="""BEGIN READ ONLY;SET LOCAL statement_timeout='10s';SELECT json_build_object('targets',(SELECT json_agg(json_build_object('id',device_id::text,'interval',interval_seconds,'due',next_due_at,'lastAttempt',last_attempt_at,'outcome',last_outcome)) FROM device_monitoring WHERE device_id IN(5,11)));ROLLBACK;"""
env={'PATH':'/usr/bin:/bin','LANG':'C.UTF-8','PGSERVICEFILE':'/etc/la-plata-it-monitor-pilot/admin/pg_service.conf','PGSERVICE':'lp_monitor_pilot_backup'}
r=subprocess.run(['/usr/bin/psql','-XqAt','-w','-v','ON_ERROR_STOP=1'],input=q,capture_output=True,text=True,timeout=20,env=env)
if r.returncode==0:out['targets']=json.loads(r.stdout)['targets']
else:out['targetReadFailed']=True
if out['state'].get('start'):
 start=datetime.datetime.fromtimestamp(out['state']['start']/1000,datetime.timezone.utc).isoformat()
 query="""BEGIN READ ONLY;SET LOCAL statement_timeout='10s';SELECT json_agg(x) FROM(SELECT device_id::text id,claim_token::text token,scheduled_at,claimed_at,started_at,finished_at,scheduler_delay_ms,duration_ms,outcome,reason,real_device_query FROM monitoring_executions WHERE device_id IN(5,11) AND kind='diagnostic' AND claimed_at>='%s' ORDER BY claimed_at)x;ROLLBACK;"""%start
 r=subprocess.run(['/usr/bin/psql','-XqAt','-w','-v','ON_ERROR_STOP=1'],input=query,capture_output=True,text=True,timeout=20,env=env)
 out['pilotExecutions']=json.loads(r.stdout.strip() or '[]') if r.returncode==0 else []
 query=subprocess.run(['/usr/bin/node','-e','process.stdout.write(require(process.argv[1]).query(Number(process.argv[2]),Date.now()))',O+'/ops.cjs',str(out['state']['start'])],capture_output=True,text=True,timeout=15)
 if query.returncode==0:
  r=subprocess.run(['/usr/bin/psql','-XqAt','-w','-v','ON_ERROR_STOP=1'],input=query.stdout,capture_output=True,text=True,timeout=20,env=env)
  if r.returncode==0:
   raw=json.loads(r.stdout);out['metrics']={k:v for k,v in raw.items() if k not in ['configuration','devices']};out['deviceMetrics']=raw['devices']
   before=out['files']['PREFLIGHT.json']['configuration'];canonical=lambda r:sorted([{k:x.get(k) for k in ['id','number','device_type','enabled','branch_enabled','lifecycle_status','check_method','recording_enabled','recording_interval','clock']}|({'interval_seconds':x['interval_seconds']} if str(x['id']) not in ['5','11'] else {}) for x in r],key=lambda x:int(x['id']))
   out['otherConfigurationUnchanged']=canonical(raw['configuration'])==canonical(before)
print(json.dumps(out))

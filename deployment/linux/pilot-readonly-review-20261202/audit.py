"""Read-only observation of stored records. Never invoke the pilot runner or action executor."""
import pathlib,json,subprocess,datetime,collections,os
P=pathlib.Path;D=P('/var/lib/la-plata-it-monitor-pilot/observer-0103');C=P('/etc/la-plata-it-monitor-pilot/observer-0103')
s=json.loads((D/'STATE.json').read_text());plan=json.loads((C/'PLAN.json').read_text())
out={'at':datetime.datetime.now(datetime.timezone.utc).isoformat(),'read_only':True,'state':s,'plan':plan}
out['guardian']=json.loads(P('/run/la-plata-it-monitor-pilot/status.json').read_text())
notice=D/'OPERATOR-REQUIRED.json'
if notice.exists():out['operatorNotice']=json.loads(notice.read_text())
log=D/'metrics.jsonl';out['observerLogBytes']=log.stat().st_size;out['observerSamples']=[];counts=collections.Counter();invalid=0
with log.open() as f:
 for line in f:
  try:r=json.loads(line)
  except ValueError:invalid+=1;continue
  if r.get('at',0)>=s['start']:
   counts[r.get('action',r.get('error','unknown'))]+=1
   if 'metrics' in r or 'error' in r or r.get('action')=='pilot_restore_conflict':out['observerSamples'].append(r)
out['observerActions']=dict(counts);out['malformedLogLines']=invalid
units=['la-plata-it-monitor-pilot.service','la-plata-it-monitor-pilot-guard.timer','la-plata-monitor-pilot-0103-observer.timer','la-plata-monitor-pilot-0103-observer.service','postgresql.service']
r=subprocess.run(['systemctl','show',*units,'-p','Id,ActiveState,SubState,MainPID,Result,ExecMainStatus,UnitFileState,ActiveEnterTimestamp,NRestarts,NextElapseUSecRealtime,LastTriggerUSec'],capture_output=True,text=True,timeout=20);out['units']=r.stdout
cg=subprocess.run(['systemctl','show','la-plata-it-monitor-pilot.service','-p','ControlGroup','--value'],capture_output=True,text=True,timeout=10).stdout.strip()
if cg.startswith('/') and '..' not in cg:
 base=P('/sys/fs/cgroup'+cg)
 out['currentResources']={n:(base/n).read_text().strip() for n in ['memory.current','memory.events','cpu.stat','pids.current'] if (base/n).exists()}
start=s['start']/1000;stop=(s.get('closedAt') or s['end'])/1000
b="WITH b AS(SELECT to_timestamp(%s) a,LEAST(to_timestamp(%s),now()) z,now() cutoff), windows AS(SELECT 'baseline' phase,a-interval '24 hours' lo,a hi FROM b UNION ALL SELECT 'pilot',a,z FROM b UNION ALL SELECT 'post_rollback',z,cutoff FROM b) "%(start,stop)
queries=[]
queries.append("SELECT json_build_object('section','identity','data',json_build_object('at',now(),'database',current_database(),'role',current_user,'readonly',current_setting('transaction_read_only'),'superuser',(SELECT rolsuper FROM pg_roles WHERE rolname=current_user)));")
queries.append(b+"""SELECT json_build_object('section','executions','data',(SELECT json_agg(t) FROM(SELECT w.phase,e.device_id::text id,e.kind,count(*) total,count(*) FILTER(WHERE e.outcome='completed') completed,count(*) FILTER(WHERE e.real_device_query IS TRUE) real_queries,count(*) FILTER(WHERE e.real_device_query IS FALSE) omitted,count(*) FILTER(WHERE e.real_device_query IS NULL) query_unknown,count(*) FILTER(WHERE e.finished_at IS NULL) unfinished,min(e.claimed_at) first_claim,max(e.claimed_at) last_claim,avg(e.duration_ms) duration_avg_ms,percentile_cont(.5) WITHIN GROUP(ORDER BY e.duration_ms) duration_p50_ms,percentile_cont(.95) WITHIN GROUP(ORDER BY e.duration_ms) duration_p95_ms,percentile_cont(.99) WITHIN GROUP(ORDER BY e.duration_ms) duration_p99_ms,percentile_cont(.95) WITHIN GROUP(ORDER BY e.scheduler_delay_ms) scheduler_p95_ms,max(e.scheduler_delay_ms) scheduler_max_ms FROM windows w JOIN monitoring_executions e ON e.claimed_at>=w.lo AND e.claimed_at<w.hi WHERE e.device_id IN(5,11) GROUP BY w.phase,e.device_id,e.kind ORDER BY w.phase,e.device_id,e.kind)t));""")
queries.append(b+""", gaps AS(SELECT w.phase,e.device_id,e.claimed_at,extract(epoch FROM(e.claimed_at-lag(e.claimed_at) OVER(PARTITION BY w.phase,e.device_id ORDER BY e.claimed_at))) seconds FROM windows w JOIN monitoring_executions e ON e.claimed_at>=w.lo AND e.claimed_at<w.hi WHERE e.device_id IN(5,11) AND e.kind='diagnostic') SELECT json_build_object('section','cadence','data',(SELECT json_agg(t) FROM(SELECT phase,device_id::text id,count(seconds) measured_gaps,min(seconds) min_seconds,avg(seconds) mean_seconds,percentile_cont(.5) WITHIN GROUP(ORDER BY seconds) p50_seconds,percentile_cont(.95) WITHIN GROUP(ORDER BY seconds) p95_seconds,max(seconds) max_seconds,count(*) FILTER(WHERE seconds>330) over_330_seconds,count(*) FILTER(WHERE seconds>450) over_450_seconds FROM gaps GROUP BY phase,device_id ORDER BY phase,device_id)t));""")
queries.append(b+"""SELECT json_build_object('section','outcomes','data',(SELECT json_agg(t) FROM(SELECT w.phase,e.device_id::text id,e.kind,e.outcome,e.reason,c.details->>'category' category,c.details->>'state' clock_state,c.details->'device'->>'state' communication,c.details->'device'->>'authenticated' authenticated,c.details->'storage'->>'state' hdd,count(*) n FROM windows w JOIN monitoring_executions e ON e.claimed_at>=w.lo AND e.claimed_at<w.hi LEFT JOIN checks c ON c.id=e.check_id WHERE e.device_id IN(5,11) GROUP BY w.phase,e.device_id,e.kind,e.outcome,e.reason,c.details->>'category',c.details->>'state',c.details->'device'->>'state',c.details->'device'->>'authenticated',c.details->'storage'->>'state' ORDER BY w.phase,e.device_id,e.kind)t));""")
queries.append(b+"""SELECT json_build_object('section','diagnostic_checks','data',(SELECT json_agg(t) FROM(SELECT w.phase,c.device_id::text id,count(*) n,count(*) FILTER(WHERE c.details->>'real_device_query'='true') real_queries,count(*) FILTER(WHERE c.details->>'category'='timeout') timeouts,avg(c.latency_ms) latency_avg_ms,percentile_cont(.5) WITHIN GROUP(ORDER BY c.latency_ms) latency_p50_ms,percentile_cont(.95) WITHIN GROUP(ORDER BY c.latency_ms) latency_p95_ms,percentile_cont(.99) WITHIN GROUP(ORDER BY c.latency_ms) latency_p99_ms FROM windows w JOIN checks c ON c.started_at>=w.lo AND c.started_at<w.hi WHERE c.device_id IN(5,11) AND c.check_type='automatic_isapi' AND c.finished_at IS NOT NULL GROUP BY w.phase,c.device_id ORDER BY w.phase,c.device_id)t));""")
queries.append(b+"""SELECT json_build_object('section','incidents','data',(SELECT json_agg(t) FROM(SELECT i.id::text,i.device_id::text device_id,i.problem_type,i.status,i.origin,i.severity,i.title,c.channel_number,i.first_detected_at,i.last_detected_at,i.opened_at,i.resolved_at,i.opened_at<b.a AS existed_before_pilot,CASE WHEN i.opened_at<b.z THEN 'pilot' ELSE 'post_rollback' END opened_phase,CASE WHEN i.resolved_at IS NULL THEN NULL WHEN i.resolved_at<b.a THEN 'before' WHEN i.resolved_at<b.z THEN 'pilot' ELSE 'post_rollback' END resolved_phase,(SELECT count(*) FROM incident_events e WHERE e.incident_id=i.id AND e.event_type='recovered' AND e.created_at>=b.a AND e.created_at<b.cutoff) recovery_events_since_start FROM incidents i CROSS JOIN b LEFT JOIN dvr_channels c ON c.id=i.channel_id WHERE i.device_id IN(5,11) AND i.opened_at<b.cutoff AND (i.resolved_at IS NULL OR i.resolved_at>=b.a) ORDER BY i.device_id,i.opened_at)t));""")
queries.append(b+"""SELECT json_build_object('section','incident_events','data',(SELECT json_agg(t) FROM(SELECT CASE WHEN e.created_at<b.z THEN 'pilot' ELSE 'post_rollback' END phase,i.device_id::text id,i.problem_type,e.event_type,e.actor,count(*) n,min(e.created_at) first_at,max(e.created_at) last_at FROM incident_events e JOIN incidents i ON i.id=e.incident_id CROSS JOIN b WHERE i.device_id IN(5,11) AND e.created_at>=b.a AND e.created_at<b.cutoff GROUP BY CASE WHEN e.created_at<b.z THEN 'pilot' ELSE 'post_rollback' END,i.device_id,i.problem_type,e.event_type,e.actor ORDER BY i.device_id,e.event_type)t));""")
queries.append(b+"""SELECT json_build_object('section','latest_diagnostics','data',(SELECT json_agg(t) FROM(SELECT DISTINCT ON(c.device_id) c.device_id::text id,c.id::text check_id,c.started_at,c.finished_at,c.latency_ms,c.status,c.details->>'category' category,c.details->'device'->>'state' communication,c.details->'device'->>'authenticated' authenticated,c.details->'storage'->>'state' hdd,(SELECT json_agg(json_build_object('number',ch->'number','state',ch->'state')) FROM jsonb_array_elements(COALESCE(c.details->'channels','[]'::jsonb))ch) channels FROM checks c CROSS JOIN b WHERE c.device_id IN(5,11) AND c.check_type='automatic_isapi' AND c.finished_at IS NOT NULL AND c.finished_at<b.cutoff ORDER BY c.device_id,c.finished_at DESC)t));""")
queries.append("""SELECT json_build_object('section','configuration','data',(SELECT json_agg(t) FROM(SELECT d.id::text,b.number branch,d.enabled,b.enabled branch_enabled,d.lifecycle_status,m.enabled monitoring_enabled,m.interval_seconds,m.next_due_at,m.last_attempt_at,m.last_outcome,c.next_due_at clock_next_due,r.enabled recording_enabled,r.interval_seconds recording_interval FROM devices d JOIN branches b ON b.id=d.branch_id LEFT JOIN device_monitoring m ON m.device_id=d.id LEFT JOIN device_clock_monitoring c ON c.device_id=d.id LEFT JOIN device_recording_monitoring r ON r.device_id=d.id WHERE d.id IN(5,11))t));""")
# device_monitoring does not have a separate enabled flag; device.enabled is authoritative.
queries[-1]=queries[-1].replace('m.enabled monitoring_enabled,','')
queries.append(b+"""SELECT json_build_object('section','anomalies','data',json_build_object('duplicate_parent_results',(SELECT count(*) FROM(SELECT c.details->>'monitoring_claim_token' token,count(*) n FROM checks c CROSS JOIN b WHERE c.started_at>=b.a AND c.started_at<b.cutoff AND c.check_type IN('automatic_isapi','automatic_clock','automatic_recordings','automatic_tcp','automatic_icmp') AND c.details ? 'monitoring_claim_token' GROUP BY 1 HAVING count(*)>1)x),'current_expired_leases',(SELECT count(*) FROM device_monitoring WHERE claim_token IS NOT NULL AND lease_until<now()-interval '60 seconds'),'connections_current',(SELECT count(*) FROM pg_stat_activity WHERE datname=current_database())));""")
sql="BEGIN ISOLATION LEVEL REPEATABLE READ READ ONLY;SET LOCAL statement_timeout='20s';SET LOCAL lock_timeout='1s';\n"+'\n'.join(queries)+"\nROLLBACK;"
env={'PATH':'/usr/bin:/bin','LANG':'C.UTF-8','PGSERVICEFILE':'/etc/la-plata-it-monitor-pilot/admin/pg_service.conf','PGSERVICE':'lp_monitor_pilot_backup'}
r=subprocess.run(['/usr/bin/psql','-XqAt','-w','-v','ON_ERROR_STOP=1'],input=sql,capture_output=True,text=True,timeout=90,env=env)
out['sqlExitCode']=r.returncode;out['database']={}
remaining=r.stdout.lstrip();decoder=json.JSONDecoder()
while remaining:
 try:
  v,n=decoder.raw_decode(remaining);out['database'][v['section']]=v['data'];remaining=remaining[n:].lstrip()
 except (ValueError,KeyError):
  out['sqlParseFailed']=True;break
if r.returncode:out['sqlError']=r.stderr[-2000:]
since=datetime.datetime.fromtimestamp(start,datetime.timezone.utc).isoformat()
log=subprocess.run(['journalctl','-u','la-plata-monitor-pilot-0103-observer.service','--since',since,'--no-pager','-o','json','--output-fields=__REALTIME_TIMESTAMP,PRIORITY,MESSAGE'],capture_output=True,text=True,timeout=25)
messages=[]
for line in log.stdout.splitlines():
 try:
  v=json.loads(line);msg=v.get('MESSAGE','')
  if any(x in msg.lower() for x in ['failed','error','conflict','blocked','rollback','restored']):messages.append({k:v.get(k) for k in ['__REALTIME_TIMESTAMP','PRIORITY','MESSAGE']})
 except ValueError:pass
out['observerJournalRelevant']=messages
print(json.dumps(out))

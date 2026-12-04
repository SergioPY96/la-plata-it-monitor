import subprocess,json,datetime as dt,base64,gzip,hashlib
S=dt.datetime.fromisoformat('2026-11-26T21:06:59+00:00');E=dt.datetime.fromisoformat('2026-11-27T10:52:58.941067+00:00')
def sql(q):
 r=subprocess.run(['/usr/sbin/runuser','-u','postgres','--','/usr/bin/psql','-XqAt','-v','ON_ERROR_STOP=1','-d','laplata_monitor_pilot'],input="BEGIN READ ONLY; SET LOCAL statement_timeout='15s'; SET LOCAL lock_timeout='1s'; SET LOCAL max_parallel_workers_per_gather=0;\n"+q+'\nROLLBACK;',text=True,capture_output=True,timeout=30)
 if r.returncode:raise RuntimeError('readonly_supplement_query_failed')
 return json.loads(r.stdout.strip())
def arr(q):return sql("SELECT coalesce(jsonb_agg(x),'[]') FROM ("+q+")x;")
out={'start':S.isoformat(),'cutoff':E.isoformat(),'readOnly':True,'dvrRequests':0,'durations':{},'clockStates':None}
for label,a,b in [('before',S-dt.timedelta(days=2),E-dt.timedelta(days=2)),('after',S,E)]:
 w="c.started_at>='%s' AND c.started_at<'%s'"%(a.isoformat(),b.isoformat())
 out['durations'][label]=arr("SELECT c.check_type,count(*) n,avg(c.latency_ms) avg_ms,percentile_cont(.5) WITHIN GROUP(ORDER BY c.latency_ms) p50_ms,percentile_cont(.95) WITHIN GROUP(ORDER BY c.latency_ms) p95_ms,percentile_cont(.99) WITHIN GROUP(ORDER BY c.latency_ms) p99_ms FROM checks c WHERE "+w+" AND c.check_type IN('automatic_clock','automatic_isapi','automatic_recordings','automatic_tcp') GROUP BY c.check_type")
 out['recordings_'+label]=arr("SELECT b.number branch,count(*) n,count(*) FILTER(WHERE c.status='error') errors,avg(c.latency_ms) avg_ms,percentile_cont(.95) WITHIN GROUP(ORDER BY c.latency_ms) p95_ms,c.details->>'category' category,min(c.started_at) first_at,max(c.started_at) last_at FROM checks c JOIN devices d ON d.id=c.device_id JOIN branches b ON b.id=d.branch_id WHERE "+w+" AND c.check_type='automatic_recordings' GROUP BY b.number,c.details->>'category' ORDER BY b.number,category")
w="e.claimed_at>='%s' AND e.claimed_at<'%s'"%(S.isoformat(),E.isoformat())
out['clockStates']=arr("SELECT b.number branch,c.details->>'state' state,c.details->>'category' category,count(*) n FROM monitoring_executions e JOIN devices d ON d.id=e.device_id JOIN branches b ON b.id=d.branch_id JOIN checks c ON c.id=e.check_id WHERE "+w+" AND e.kind='clock' AND c.details->>'state' IS DISTINCT FROM 'verified' GROUP BY b.number,c.details->>'state',c.details->>'category'")
out['slowest']=arr("SELECT b.number branch,e.kind,e.scheduled_at,e.claimed_at,e.started_at,e.finished_at,e.scheduler_delay_ms,e.duration_ms,e.outcome,e.reason FROM monitoring_executions e JOIN devices d ON d.id=e.device_id JOIN branches b ON b.id=d.branch_id WHERE "+w+" ORDER BY e.scheduler_delay_ms DESC LIMIT 8")
out['unfinished']=arr("SELECT e.kind,e.outcome,e.reason,e.scheduled_at,e.claimed_at,e.started_at FROM monitoring_executions e WHERE "+w+" AND e.finished_at IS NULL ORDER BY e.claimed_at LIMIT 20")
raw=gzip.compress(json.dumps(out).encode(),mtime=0);v=base64.b64encode(raw).decode();print('SUP_BEGIN')
for i in range(0,len(v),50):print('SUP_DATA='+v[i:i+50])
print('SUP_SHA256='+hashlib.sha256(raw).hexdigest());print('SUP_END',flush=True)

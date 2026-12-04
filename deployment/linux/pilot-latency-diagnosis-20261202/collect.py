"""Stored timing metadata only. No device contact or monitoring actions."""
import json,subprocess,datetime
env={'PATH':'/usr/bin:/bin','LANG':'C.UTF-8','PGSERVICEFILE':'/etc/la-plata-it-monitor-pilot/admin/pg_service.conf','PGSERVICE':'lp_monitor_pilot_backup'}
sql="""BEGIN ISOLATION LEVEL REPEATABLE READ READ ONLY; SET LOCAL statement_timeout='20s'; SET LOCAL lock_timeout='1s';
SELECT json_build_object('identity',json_build_object('at',now(),'role',current_user,'readonly',current_setting('transaction_read_only'),'superuser',(SELECT rolsuper FROM pg_roles WHERE rolname=current_user)), 'checks',(SELECT json_agg(x) FROM(
 SELECT c.id::text,c.device_id::text device_id,c.started_at,c.finished_at,c.latency_ms,c.status,c.details->>'category' category,
 CASE WHEN c.started_at<'2026-12-01T11:44:49.238517Z' THEN 'baseline' WHEN c.started_at<'2026-12-01T12:30:00.767Z' THEN 'pre_pilot_gap' WHEN c.started_at<'2026-12-01T22:57:02.115Z' THEN 'pilot' ELSE 'post_rollback' END phase,
 c.details->'cache_metrics' cache_metrics,c.details->'request_count' request_count,c.details->'logical_request_count' logical_request_count,c.details->'real_device_query' real_device_query,
 e.scheduler_delay_ms,e.duration_ms,e.request_count trace_request_count,
 (SELECT json_agg(json_build_object('path',a->>'path','started_at',a->>'started_at','finished_at',a->>'finished_at','duration_ms',a->'duration_ms','category',a->>'category')) FROM jsonb_array_elements(COALESCE(c.details->'attempts','[]'::jsonb))a) attempts
 FROM checks c LEFT JOIN monitoring_executions e ON e.check_id=c.id
 WHERE c.device_id IN(5,11) AND c.check_type='automatic_isapi' AND c.finished_at IS NOT NULL
 AND c.started_at>='2026-11-30T11:44:49.238517Z' AND c.started_at<'2026-12-02T11:57:57.254564Z'
 ORDER BY c.device_id,c.started_at
 )x));
ROLLBACK;
"""
r=subprocess.run(['/usr/bin/psql','-XqAt','-w','-v','ON_ERROR_STOP=1'],input=sql,capture_output=True,text=True,timeout=75,env=env)
out={'at':datetime.datetime.now(datetime.timezone.utc).isoformat(),'sqlExitCode':r.returncode}
if r.returncode==0:out['data']=json.loads(r.stdout)
else:out['error']=r.stderr[-1200:]
print(json.dumps(out))

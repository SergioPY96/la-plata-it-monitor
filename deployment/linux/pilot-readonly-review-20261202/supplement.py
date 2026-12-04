"""Additional stored-data reads, same historical cutoff as the main snapshot."""
import json,subprocess
env={'PATH':'/usr/bin:/bin','LANG':'C.UTF-8','PGSERVICEFILE':'/etc/la-plata-it-monitor-pilot/admin/pg_service.conf','PGSERVICE':'lp_monitor_pilot_backup'}
sql="""BEGIN ISOLATION LEVEL REPEATABLE READ READ ONLY; SET LOCAL statement_timeout='15s'; SET LOCAL lock_timeout='1s';
WITH b AS(SELECT '2026-12-01T12:30:00.767Z'::timestamptz a,'2026-12-01T22:57:02.115Z'::timestamptz z)
SELECT json_build_object('section','channel_states','data',(SELECT json_agg(t) FROM(SELECT c.device_id::text id,(ch->>'number')::int channel,ch->>'state' state,count(*) observations FROM checks c CROSS JOIN b CROSS JOIN LATERAL jsonb_array_elements(COALESCE(c.details->'channels','[]'::jsonb))ch WHERE c.device_id IN(5,11) AND c.check_type='automatic_isapi' AND c.started_at>=b.a AND c.started_at<b.z GROUP BY c.device_id,ch->>'number',ch->>'state' ORDER BY c.device_id,(ch->>'number')::int)t));
SELECT json_build_object('section','last_rolling_window','data',(SELECT json_agg(t) FROM(SELECT c.id::text,c.started_at,c.finished_at,c.latency_ms,c.details->>'category' category,e.scheduler_delay_ms,e.duration_ms FROM checks c LEFT JOIN monitoring_executions e ON e.check_id=c.id WHERE c.device_id=11 AND c.check_type='automatic_isapi' AND c.started_at>='2026-12-01T20:57:02.115Z' AND c.started_at<'2026-12-01T22:57:02.115Z' ORDER BY c.started_at)t));
SELECT json_build_object('section','last_window_percentiles','data',(SELECT json_build_object('n',count(*),'latency_p95_ms',percentile_cont(.95) WITHIN GROUP(ORDER BY latency_ms),'min_ms',min(latency_ms),'max_ms',max(latency_ms)) FROM checks WHERE device_id=11 AND check_type='automatic_isapi' AND started_at>='2026-12-01T20:57:02.115Z' AND started_at<'2026-12-01T22:57:02.115Z'));
SELECT json_build_object('section','postgres_started_at','data',pg_postmaster_start_time());
SELECT json_build_object('section','new_or_recovered_incidents_counts','data',(SELECT json_agg(t) FROM(SELECT d.id::text id,(SELECT count(*) FROM incidents i WHERE i.device_id=d.id AND i.opened_at>='2026-12-01T12:30:00.767Z' AND i.opened_at<'2026-12-02T11:57:57.254564Z') opened_since_start,(SELECT count(*) FROM incidents i WHERE i.device_id=d.id AND i.status<>'resolved') active_at_supplement,(SELECT count(*) FROM incident_events e JOIN incidents i ON i.id=e.incident_id WHERE i.device_id=d.id AND e.event_type='recovered' AND e.created_at>='2026-12-01T12:30:00.767Z' AND e.created_at<'2026-12-02T11:57:57.254564Z') recovered_since_start FROM devices d WHERE d.id IN(5,11))t));
ROLLBACK;
"""
r=subprocess.run(['/usr/bin/psql','-XqAt','-w','-v','ON_ERROR_STOP=1'],input=sql,capture_output=True,text=True,timeout=70,env=env)
out={'sqlExitCode':r.returncode,'database':{}};remaining=r.stdout.lstrip();decoder=json.JSONDecoder()
while remaining:
 v,n=decoder.raw_decode(remaining);out['database'][v['section']]=v['data'];remaining=remaining[n:].lstrip()
if r.returncode:out['sqlError']=r.stderr[-2000:]
print(json.dumps(out))

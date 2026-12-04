-- Template only. Not executed against any server during preparation.
-- psql variables: pilot_start and cutoff, trusted UTC ISO timestamps.
-- Use the existing lp_monitor_pilot_backup profile, never a production writer.
BEGIN ISOLATION LEVEL REPEATABLE READ READ ONLY;
SET LOCAL statement_timeout='5s';
SET LOCAL lock_timeout='1s';
SET LOCAL max_parallel_workers_per_gather=0;
WITH bounds AS (
 SELECT :'pilot_start'::timestamptz a,
 least(:'cutoff'::timestamptz,:'pilot_start'::timestamptz+interval '24h') z
), per_device AS (
 SELECT d.id,b.number branch,count(c.id) n,max(c.id)::text latest_check_id,
 percentile_cont(.95) WITHIN GROUP(ORDER BY c.latency_ms) p95_ms,
 count(c.id) FILTER(WHERE c.details->>'category'='timeout') timeouts,
 count(c.id) FILTER(WHERE c.status='error') errors,
 max(c.finished_at) latest_finished_at
 FROM devices d JOIN branches b ON b.id=d.branch_id CROSS JOIN bounds w
 LEFT JOIN checks c ON c.device_id=d.id AND c.check_type='automatic_isapi'
 AND c.started_at>=greatest(w.a,w.z-interval '2 hours') AND c.started_at<w.z
 AND c.finished_at<=w.z
 WHERE d.id IN(5,11) GROUP BY d.id,b.number
), jobs AS (
 SELECT kind,count(*) n,
 percentile_cont(.95) WITHIN GROUP(ORDER BY scheduler_delay_ms) scheduler_p95_ms,
 max(scheduler_delay_ms) scheduler_max_ms,
 percentile_cont(.95) WITHIN GROUP(ORDER BY duration_ms) execution_p95_ms,
 count(*) FILTER(WHERE outcome='abandoned') abandoned
 FROM monitoring_executions CROSS JOIN bounds w
 WHERE claimed_at>=greatest(w.a,w.z-interval '15 minutes') AND claimed_at<w.z
 GROUP BY kind
)
SELECT jsonb_build_object('captured_at',clock_timestamp(),
 'identity',jsonb_build_object('role',current_user,'database',current_database(),
 'read_only',current_setting('transaction_read_only'),
 'superuser',(SELECT rolsuper FROM pg_roles WHERE rolname=current_user)),
 'devices',(SELECT coalesce(jsonb_agg(x),'[]') FROM per_device x),
 'jobs',(SELECT coalesce(jsonb_agg(x),'[]') FROM jobs x),
 'connections',(SELECT count(*) FROM pg_stat_activity WHERE datname=current_database()),
 'expired_leases',(SELECT count(*) FROM device_monitoring WHERE claim_token IS NOT NULL AND lease_until<now()),
 'configuration',(SELECT coalesce(jsonb_agg(x),'[]') FROM (
 SELECT b.number branch,d.id,d.enabled,b.enabled branch_enabled,d.lifecycle_status,
 m.interval_seconds,m.check_method,r.enabled recordings_enabled,r.interval_seconds recording_interval
 FROM devices d JOIN branches b ON b.id=d.branch_id
 LEFT JOIN device_monitoring m ON m.device_id=d.id
 LEFT JOIN device_recording_monitoring r ON r.device_id=d.id
 WHERE d.device_type='dvr' ORDER BY b.number,d.id)x));
ROLLBACK;

BEGIN TRANSACTION ISOLATION LEVEL REPEATABLE READ READ ONLY;
SET LOCAL statement_timeout='15s';
WITH bounds AS(SELECT :'deployed'::timestamptz d,:'cutoff'::timestamptz z),
periods AS(SELECT 'before_equal' period,d-(z-d) a,d z FROM bounds UNION ALL SELECT 'after',d,z FROM bounds),
warm_devices AS(SELECT DISTINCT device_id FROM checks,bounds WHERE check_type='automatic_isapi' AND started_at>=d AND started_at<z AND details->'cache_metrics'->>'identity_hit'='true'),
samples AS(SELECT p.period,c.* FROM periods p JOIN checks c ON c.started_at>=p.a AND c.started_at<p.z
 JOIN warm_devices w ON w.device_id=c.device_id WHERE c.check_type='automatic_isapi'
 AND(p.period='before_equal' OR c.details->'cache_metrics'->>'identity_hit'='true'))
SELECT json_build_object('kind','warm_matched','period',period,'n',count(*),'devices',count(DISTINCT device_id),
 'attempts',sum(jsonb_array_length(details->'attempts')),'avg_ms',round(avg(latency_ms),2),
 'p95_ms',percentile_cont(.95)WITHIN GROUP(ORDER BY latency_ms),'errors',count(*)FILTER(WHERE status='error'))
 FROM samples GROUP BY period;
SELECT json_build_object('kind','warm_evidence','branch',b.number,'at',c.started_at,'finished_at',c.finished_at,
 'authenticated',c.details->'device'->'authenticated','state',c.details->'device'->>'state',
 'status',c.status,'identity_at',c.details->'device'->>'identity_observed_at',
 'event_state',c.details->'storage'->'hdd_events'->>'state',
 'events_last_attempt',c.details->'storage'->'hdd_events'->>'last_attempt_at',
 'attempts',c.details->'attempts',
 'channels',(SELECT json_agg(json_build_object('number',a->>'number','state',a->>'state')) FROM jsonb_array_elements(c.details->'channels')a))
 FROM checks c JOIN devices d ON d.id=c.device_id JOIN branches b ON b.id=d.branch_id
 WHERE c.check_type='automatic_isapi' AND c.started_at>=:'deployed' AND c.started_at<:'cutoff'
 AND c.details->'cache_metrics'->>'identity_hit'='true' ORDER BY c.started_at;
SELECT json_build_object('kind','active_incident_evidence','branch',b.number,'type',i.problem_type,
 'channel',ch.channel_number,'incident_id',i.id,'status',i.status,'opened_at',i.opened_at,
 'failure_streak',r.failure_streak,'success_streak',r.success_streak,'last_detected_at',i.last_detected_at)
 FROM incidents i JOIN devices d ON d.id=i.device_id JOIN branches b ON b.id=d.branch_id
 LEFT JOIN dvr_channels ch ON ch.id=i.channel_id LEFT JOIN incident_rules_state r
 ON r.device_id=i.device_id AND r.problem_type=i.problem_type AND r.channel_key=COALESCE(i.channel_id,0)
 WHERE i.origin='automatic' AND i.status<>'resolved' ORDER BY b.number,i.problem_type,ch.channel_number;
SELECT json_build_object('kind','recoveries_24h','type',i.problem_type,'n',count(*)) FROM incident_events e
 JOIN incidents i ON i.id=e.incident_id WHERE e.event_type='recovered' AND e.created_at>=:'cutoff'::timestamptz-interval '24 hours'
 AND e.created_at<:'cutoff' GROUP BY i.problem_type;
SELECT json_build_object('kind','schema','migrations',count(*)) FROM schema_migrations;
COMMIT;

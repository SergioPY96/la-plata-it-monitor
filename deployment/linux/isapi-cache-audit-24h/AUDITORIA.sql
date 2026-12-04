-- PostgreSQL 16 / psql. Read-only. Timestamps come from protected APPLIED.json.
-- Required psql variable: deployed=2026-11-13T18:19:04.665Z
\set ON_ERROR_STOP on
BEGIN TRANSACTION ISOLATION LEVEL REPEATABLE READ READ ONLY;
SET LOCAL statement_timeout='15s';
SELECT now() >= :'deployed'::timestamptz + interval '24 hours' AS window_ready \gset
\if :window_ready

-- Fixed, equal windows; running later does not mix subsequent days into the audit.
WITH windows AS (
 SELECT 'antes' period, :'deployed'::timestamptz-interval '24 hours' a, :'deployed'::timestamptz z
 UNION ALL SELECT 'despues', :'deployed'::timestamptz, :'deployed'::timestamptz+interval '24 hours'
)
SELECT json_build_object('kind','per_device_phase','period',w.period,'branch',b.number,'device_id',c.device_id,
 'identity_phase',CASE WHEN w.period='antes' THEN 'sin_cache'
 WHEN c.details->'cache_metrics'->>'identity_hit'='true' THEN 'caliente' ELSE 'fria' END,
 'preferred_channel_route',c.details->'cache_metrics'->'preferred_channels',
 'events_skipped',c.details->'cache_metrics'->'events_skipped',
 'n',count(*),'finished',count(c.finished_at),'errors',count(*)FILTER(WHERE c.status='error'),
 'unknown',count(*)FILTER(WHERE c.status='unknown'),
 'attempts',sum(jsonb_array_length(COALESCE(c.details->'attempts','[]'::jsonb))),
 'avg_ms',round(avg(c.latency_ms),2),'p95_ms',percentile_cont(.95)WITHIN GROUP(ORDER BY c.latency_ms))
 FROM windows w JOIN checks c ON c.started_at>=w.a AND c.started_at<w.z
 JOIN devices d ON d.id=c.device_id JOIN branches b ON b.id=d.branch_id
 WHERE c.check_type='automatic_isapi'
 GROUP BY w.period,b.number,c.device_id,
 CASE WHEN w.period='antes' THEN 'sin_cache' WHEN c.details->'cache_metrics'->>'identity_hit'='true' THEN 'caliente' ELSE 'fria' END,
 c.details->'cache_metrics'->'preferred_channels',c.details->'cache_metrics'->'events_skipped'
 ORDER BY b.number,c.device_id,w.period;

-- Preserve individual evidence, not just inferred counts of elapsed periods.
WITH samples AS (
 SELECT c.id,c.device_id,c.started_at,c.finished_at,c.details,
 lag(c.details)OVER(PARTITION BY c.device_id ORDER BY c.id) AS prev
 FROM checks c WHERE c.check_type='automatic_isapi'
 AND c.started_at>=:'deployed'::timestamptz
 AND c.started_at<:'deployed'::timestamptz+interval '24 hours'
)
SELECT json_build_object('kind','identity_refresh','device_id',device_id,'check_id',id,'at',started_at,
 'previous_identity_at',prev->'device'->>'identity_observed_at',
 'new_identity_at',details->'device'->>'identity_observed_at',
 'age_previous_seconds',EXTRACT(EPOCH FROM started_at-(prev->'device'->>'identity_observed_at')::timestamptz),
 'same_target',(details->>'target_signature')IS NOT DISTINCT FROM(prev->>'target_signature'),
 'same_identity',(details->'device'->'identity')IS NOT DISTINCT FROM(prev->'device'->'identity'),
 'identity_request_succeeded',EXISTS(SELECT 1 FROM jsonb_array_elements(details->'attempts')a
 WHERE a->>'path'='/ISAPI/System/deviceInfo' AND a->>'category'='normal'))
 FROM samples WHERE details->'device'->>'identity_cached'='false'
 AND prev->'device'->>'identity_observed_at' IS NOT NULL
 AND details->'device'->>'identity_observed_at' IS DISTINCT FROM prev->'device'->>'identity_observed_at';

WITH attempts AS (
 SELECT c.device_id,c.id,c.started_at,c.details->>'target_signature' AS target,
 a->>'path' AS path,a->>'category' AS category,
 lag(c.started_at)OVER(PARTITION BY c.device_id,a->>'path' ORDER BY c.id) AS previous_attempt,
 lag(c.details->>'target_signature')OVER(PARTITION BY c.device_id,a->>'path' ORDER BY c.id) AS previous_target
 FROM checks c CROSS JOIN LATERAL jsonb_array_elements(c.details->'attempts')a
 WHERE c.check_type='automatic_isapi' AND c.started_at>=:'deployed'::timestamptz
 AND c.started_at<:'deployed'::timestamptz+interval '24 hours'
 AND a->>'path' IN ('/ISAPI/System/workingstatus/chanStatus?format=json','/ISAPI/ContentMgmt/logSearch')
)
SELECT json_build_object('kind','compatibility_probe','device_id',device_id,'check_id',id,'path',path,
 'at',started_at,'previous_attempt',previous_attempt,'seconds_between',EXTRACT(EPOCH FROM started_at-previous_attempt),
 'category',category,'same_target',target IS NOT DISTINCT FROM previous_target)
 FROM attempts ORDER BY device_id,path,id;

SELECT json_build_object('kind','incident_transition','branch',b.number,'incident_id',i.id,
 'device_id',i.device_id,'channel_id',i.channel_id,'problem',i.problem_type,'event',e.event_type,
 'at',e.created_at,'actor',e.actor,'source_check_id',e.source_check_id)
 FROM incident_events e JOIN incidents i ON i.id=e.incident_id JOIN devices d ON d.id=i.device_id
 JOIN branches b ON b.id=d.branch_id WHERE e.created_at>=:'deployed'::timestamptz
 AND e.created_at<:'deployed'::timestamptz+interval '24 hours'
 AND e.event_type IN ('opened','recovery_pending','recovered','status_changed') ORDER BY e.id;

SELECT json_build_object('kind','configuration_during_window','action',action,'device',device_id,
 'branch',branch_id,'enabled',enabled,'seconds',interval_seconds,'at',created_at)
 FROM monitoring_audit WHERE created_at>=:'deployed'::timestamptz
 AND created_at<:'deployed'::timestamptz+interval '24 hours'
 AND action NOT LIKE 'runtime_%' ORDER BY id;

COMMIT;
\else
\echo PENDIENTE: no se completaron las primeras 24 horas. No se consultaron metricas.
ROLLBACK;
\quit 3
\endif

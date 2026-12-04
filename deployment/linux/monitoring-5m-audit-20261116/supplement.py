"""Bounded read-only follow-up for cache expiry, incident evidence and CPU delta."""
import base64,gzip,json,pathlib,subprocess,time
QUERY="""
BEGIN ISOLATION LEVEL REPEATABLE READ READ ONLY;
SET LOCAL statement_timeout='15s'; SET LOCAL lock_timeout='2s'; SET LOCAL max_parallel_workers_per_gather=0;
SELECT json_build_object('kind','cache_group','warm',coalesce(details->'cache_metrics'->>'identity_hit','false'),'n',count(*),
 'attempts',sum(jsonb_array_length(details->'attempts')),'avg_ms',avg(latency_ms),'p95_ms',percentile_cont(.95)WITHIN GROUP(ORDER BY latency_ms),
 'errors',count(*)FILTER(WHERE status='error'),'timeouts',count(*)FILTER(WHERE details->>'category'='timeout'),
 'successful_authenticated',count(*)FILTER(WHERE details->'device'->>'authenticated'='true'),
 'successful_invalid_identity_age',count(*)FILTER(WHERE details->'device'->>'authenticated'='true' AND details->'cache_metrics'->>'identity_hit'='true' AND
 (details->'device'->>'identity_observed_at' IS NULL OR started_at-(details->'device'->>'identity_observed_at')::timestamptz>interval '1 hour')))
 FROM checks WHERE check_type='automatic_isapi' AND started_at>='__A__' AND started_at<'__Z__' GROUP BY 1=1,coalesce(details->'cache_metrics'->>'identity_hit','false');
WITH seq AS(SELECT c.*,lag(details)OVER(PARTITION BY device_id ORDER BY started_at,id) prev FROM checks c WHERE check_type='automatic_isapi' AND started_at>='__A__' AND started_at<'__Z__')
SELECT json_build_object('kind','identity_unchanged_invalidation','n',count(*),
 'same_identity',count(*)FILTER(WHERE details->'device'->'identity'=prev->'device'->'identity'),
 'lost_preferred_route',count(*)FILTER(WHERE details->'device'->'identity'=prev->'device'->'identity' AND prev->'cache_metrics'->>'preferred_channels'='true' AND details->'cache_metrics'->>'preferred_channels'='false'),
 'lost_event_cache',count(*)FILTER(WHERE details->'device'->'identity'=prev->'device'->'identity' AND prev->'cache_metrics'->>'events_skipped'='true' AND details->'cache_metrics'->>'events_skipped'='false'))
 FROM seq WHERE details->'cache_metrics'->>'identity_hit'='false' AND prev->'cache_metrics'->>'identity_hit'='true' AND details->'device'->>'authenticated'='true';
WITH probes AS(SELECT c.device_id,c.started_at,lag(c.started_at)OVER(PARTITION BY c.device_id ORDER BY c.started_at,c.id) prior
 FROM checks c WHERE check_type='automatic_isapi' AND started_at>='__A__' AND started_at<'__Z__'
 AND EXISTS(SELECT 1 FROM jsonb_array_elements(details->'attempts') a WHERE a->>'path'='/ISAPI/System/workingstatus/chanStatus?format=json')),
 gaps AS(SELECT device_id,EXTRACT(EPOCH FROM started_at-prior)::float age FROM probes WHERE prior IS NOT NULL)
SELECT json_build_object('kind','route_reprobe','n',count(*),'devices',count(DISTINCT device_id),'min_s',min(age),'median_s',percentile_cont(.5)WITHIN GROUP(ORDER BY age),'max_s',max(age),
 'near_1h',count(*)FILTER(WHERE age BETWEEN 3599 AND 3900),'near_6h',count(*)FILTER(WHERE age BETWEEN 21599 AND 22500)) FROM gaps;
WITH probes AS(SELECT c.device_id,c.started_at,lag(c.started_at)OVER(PARTITION BY c.device_id ORDER BY c.started_at,c.id) prior
 FROM checks c WHERE check_type='automatic_isapi' AND started_at>='__A__' AND started_at<'__Z__'
 AND EXISTS(SELECT 1 FROM jsonb_array_elements(details->'attempts') a WHERE a->>'path'='/ISAPI/ContentMgmt/logSearch')),
 gaps AS(SELECT device_id,EXTRACT(EPOCH FROM started_at-prior)::float age FROM probes WHERE prior IS NOT NULL)
SELECT json_build_object('kind','event_reprobe','n',count(*),'devices',count(DISTINCT device_id),'min_s',min(age),'median_s',percentile_cont(.5)WITHIN GROUP(ORDER BY age),'max_s',max(age),
 'near_1h',count(*)FILTER(WHERE age BETWEEN 3599 AND 3900),'near_6h',count(*)FILTER(WHERE age BETWEEN 21599 AND 22500)) FROM gaps;
SELECT json_build_object('kind','incident_evidence','incident',i.id,'branch',b.number,'problem',i.problem_type,'event',e.event_type,'at',e.created_at,'channel',ch.channel_number,
 'checks',(SELECT json_agg(v) FROM(SELECT k.id,k.started_at,k.finished_at,k.check_type,k.status,
 k.details->'cache_metrics'->>'identity_hit' AS identity_hit,k.details->'device'->>'authenticated' AS authenticated,k.details->>'category' AS category,
 CASE WHEN i.problem_type='signal' THEN(SELECT a->>'state' FROM jsonb_array_elements(k.details->'channels')a WHERE a->>'number'=ch.channel_number::text)
 WHEN i.problem_type='clock' THEN k.details->>'observed_level' ELSE k.details->'device'->>'state' END AS observed
 FROM checks k WHERE k.device_id=i.device_id AND k.check_type=c.check_type AND k.id<=e.source_check_id ORDER BY k.id DESC LIMIT 2)v))
 FROM incident_events e JOIN incidents i ON i.id=e.incident_id JOIN devices d ON d.id=i.device_id JOIN branches b ON b.id=d.branch_id
 LEFT JOIN dvr_channels ch ON ch.id=i.channel_id LEFT JOIN checks c ON c.id=e.source_check_id
 WHERE e.created_at>='__A__' AND e.created_at<'__Z__' AND e.event_type IN('opened','recovered') ORDER BY e.id LIMIT 40;
SELECT json_build_object('kind','query_min_sample','type',check_type,'n',count(*),'attempts',sum(jsonb_array_length(coalesce(details->'attempts','[]'::jsonb)))) FROM checks
 WHERE started_at>='__A__' AND started_at<'__Z__' AND check_type LIKE 'manual_%' GROUP BY check_type;
SELECT json_build_object('kind','fictitious_jsonb_order','value',jsonb_build_object('model','FICTITIOUS','manufacturer','Hikvision','serial_number',NULL,'firmware_version','V1','firmware_release_date',NULL,'device_name',NULL)::text);
SELECT json_build_object('kind','storage_per_check','type',check_type,'avg_row_bytes',avg(pg_column_size(c)),'avg_details_bytes',avg(pg_column_size(details))) FROM checks c
 WHERE started_at>='__A__' AND started_at<'__Z__' AND check_type LIKE 'automatic_%' GROUP BY check_type;
WITH samples AS(SELECT b.number,c.started_at,EXTRACT(EPOCH FROM c.started_at-lag(c.started_at)OVER(PARTITION BY c.device_id ORDER BY c.started_at,c.id)) gap
 FROM checks c JOIN devices d ON d.id=c.device_id JOIN branches b ON b.id=d.branch_id WHERE b.number BETWEEN 1 AND 5 AND c.check_type='automatic_isapi')
SELECT json_build_object('kind','pilot_all_history','branch',number,'first',min(started_at),'last',max(started_at),'n',count(*),'gaps_5m',count(*)FILTER(WHERE gap BETWEEN 270 AND 360),'minimum_gap_s',min(gap)) FROM samples GROUP BY number;
SELECT json_build_object('kind','pilot_config_300s','branch',b.number,'n',count(*)) FROM monitoring_audit a JOIN devices d ON d.id=a.device_id JOIN branches b ON b.id=d.branch_id
 WHERE b.number BETWEEN 1 AND 5 AND a.action='device_config' AND a.interval_seconds=300 AND a.details->>'kind' IS DISTINCT FROM 'recordings' GROUP BY b.number;
ROLLBACK;
"""
def run(args,**kw):return subprocess.run(args,capture_output=True,text=True,check=True,timeout=120,**kw).stdout
raw=run(['/usr/sbin/runuser','-u','postgres','--','/usr/bin/psql','-XqAt','--set=ON_ERROR_STOP=1','-d','laplata_monitor_pilot'],input=QUERY)
rows=[]; decoder=json.JSONDecoder(); remaining=raw.strip()
while remaining:
    value,end=decoder.raw_decode(remaining);rows.append(value);remaining=remaining[end:].lstrip()
def sample():
 text=run(['/usr/bin/systemctl','show','la-plata-it-monitor-pilot.service','-p','CPUUsageNSec,MemoryCurrent,TasksCurrent,ActiveState,NRestarts'])
 return {'monotonic':time.monotonic(),**dict(line.split('=',1) for line in text.splitlines())}
a=sample();time.sleep(10);z=sample()
report={'rows':rows,'cpu_sample_start':a,'cpu_sample_end':z,'cpu_one_core_fraction':(int(z['CPUUsageNSec'])-int(a['CPUUsageNSec']))/1e9/(z['monotonic']-a['monotonic']),
 'readOnly':True,'remoteFilesCreated':0,'dvrRequests':0}
encoded=base64.b64encode(gzip.compress(json.dumps(report).encode())).decode()
for i in range(0,len(encoded),64):print('SUP_DATA='+encoded[i:i+64])
print('SUP_END')

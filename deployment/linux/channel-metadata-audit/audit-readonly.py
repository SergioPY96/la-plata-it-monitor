import subprocess,json,pathlib,gzip,base64,datetime,hashlib
sql=r"""
BEGIN ISOLATION LEVEL REPEATABLE READ READ ONLY;
SET LOCAL statement_timeout='20s';
WITH latest AS (
 SELECT b.number branch,d.id device,d.model,d.firmware_version,d.enabled,b.enabled branch_enabled,m.interval_seconds,
 c.id check_id,c.started_at,c.finished_at,c.status,c.details,
 d.capabilities->'isapi_cache'->'channels' compatibility_channels
 FROM devices d JOIN branches b ON b.id=d.branch_id LEFT JOIN device_monitoring m ON m.device_id=d.id
 LEFT JOIN LATERAL (SELECT id,started_at,finished_at,status,details FROM checks
 WHERE device_id=d.id AND check_type IN ('automatic_isapi','manual_isapi') ORDER BY started_at DESC,id DESC LIMIT 1)c ON true
 WHERE d.device_type IN ('dvr','nvr') AND d.lifecycle_status='active'
)
SELECT jsonb_build_object(
 'at',now(),'readOnly',current_setting('transaction_read_only'),
 'rows',(SELECT jsonb_agg(jsonb_build_object(
 'branch',l.branch,'device',l.device,'model',l.model,'firmware',l.firmware_version,'enabled',l.enabled,'branch_enabled',l.branch_enabled,'interval',l.interval_seconds,
 'check_id',l.check_id,'started_at',l.started_at,'finished_at',l.finished_at,'status',l.status,
 'source',l.details->>'source','category',l.details->>'category','communication',l.details->'device'->>'state','authenticated',l.details->'device'->'authenticated',
 'method',l.details->>'channels_method','channels_category',l.details->>'channels_category',
 'storage_state',l.details->'storage'->>'state','cache_metrics',l.details->'cache_metrics',
 'attempts',(SELECT jsonb_agg(jsonb_build_object('path',a->>'path','category',a->>'category','duration_ms',a->'duration_ms')) FROM jsonb_array_elements(coalesce(l.details->'attempts','[]'))a),
 'channels',(SELECT jsonb_agg(jsonb_build_object('number',dc.channel_number,'inventory_id',dc.id,'camera_associated',dc.camera_device_id IS NOT NULL,
 'state',coalesce(ch->>'state','unverified'),'online',ch->'online','record',ch->'record','signal',ch->'signal','enabled',ch->'enabled','legacy_metadata',ch->'legacy_metadata',
 'rule_failure_streak',rs.failure_streak,'rule_success_streak',rs.success_streak,'rule_check_id',rs.last_check_id,
 'active_incident_id',i.id,'incident_status',i.status,'last_detected_at',i.last_detected_at,'incident_opened_at',i.opened_at,
 'last_event',(SELECT jsonb_build_object('event',e.event_type,'at',e.created_at,'check_id',e.source_check_id) FROM incident_events e WHERE e.incident_id=i.id ORDER BY e.id DESC LIMIT 1)
 ) ORDER BY dc.channel_number) FROM dvr_channels dc
 LEFT JOIN LATERAL (SELECT x ch FROM jsonb_array_elements(coalesce(l.details->'channels','[]'))x WHERE (x->>'number')::integer=dc.channel_number LIMIT 1)ch ON true
 LEFT JOIN incident_rules_state rs ON rs.device_id=l.device AND rs.channel_id=dc.id AND rs.problem_type='signal'
 LEFT JOIN incidents i ON i.device_id=l.device AND i.channel_id=dc.id AND i.origin='automatic' AND i.problem_type='signal' AND i.status<>'resolved'
 WHERE dc.device_id=l.device)
 ) ORDER BY l.branch) FROM latest l),
 'active_incidents',(SELECT jsonb_agg(jsonb_build_object('id',i.id,'branch',b.number,'device',i.device_id,'channel',dc.channel_number,'problem',i.problem_type,'status',i.status,'opened_at',i.opened_at,'last_detected_at',i.last_detected_at) ORDER BY b.number,i.id) FROM incidents i JOIN devices d ON d.id=i.device_id JOIN branches b ON b.id=d.branch_id LEFT JOIN dvr_channels dc ON dc.id=i.channel_id WHERE i.origin='automatic' AND i.status<>'resolved'),
 'signal_incident_totals',(SELECT jsonb_build_object('all',count(*),'active',count(*) FILTER(WHERE status<>'resolved'),'resolved',count(*) FILTER(WHERE status='resolved')) FROM incidents WHERE origin='automatic' AND problem_type='signal'),
 'duplicate_active_signal_keys',(SELECT count(*) FROM(SELECT device_id,channel_id FROM incidents WHERE origin='automatic' AND problem_type='signal' AND status<>'resolved' GROUP BY device_id,channel_id HAVING count(*)>1)x),
 'routesSinceDeploy',(SELECT jsonb_agg(to_jsonb(x) ORDER BY x.branch,x.path,x.category) FROM (
 SELECT l.branch,a->>'path' path,a->>'category' category,count(*) attempts,round(avg((a->>'duration_ms')::numeric),2) avg_ms
 FROM latest l JOIN checks c ON c.device_id=l.device AND c.check_type IN ('automatic_isapi','manual_isapi')
 AND c.finished_at>='2026-11-18T16:44:29.130Z'::timestamptz
 CROSS JOIN LATERAL jsonb_array_elements(coalesce(c.details->'attempts','[]'))a
 WHERE a->>'path' IN ('/ISAPI/System/workingstatus/chanStatus?format=json','/ISAPI/System/Video/inputs/channels')
 GROUP BY l.branch,a->>'path',a->>'category')x)
);
ROLLBACK;
"""
p=subprocess.run(['runuser','-u','postgres','--','psql','-X','-qAt','--set=ON_ERROR_STOP=1','-d','laplata_monitor_pilot','-c',sql],text=True,capture_output=True,timeout=30)
if p.returncode: raise RuntimeError('Read-only SQL failed: '+p.stderr[:600])
data=json.loads(next(line for line in p.stdout.splitlines() if line.startswith('{')))
deployment=json.loads(pathlib.Path('/opt/la-plata-it-monitor-pilot/deployment.json').read_text())
data['deployment']={k:deployment[k] for k in ['id','stage','revision']}
data['backendActive']=subprocess.run(['systemctl','is-active','--quiet','la-plata-it-monitor-pilot.service']).returncode==0
b=gzip.compress(json.dumps(data,separators=(',',':')).encode());s=base64.b64encode(b).decode()
print('CHANNEL_AUDIT_BEGIN',flush=True)
for i in range(0,len(s),64):print('DATA:'+s[i:i+64],flush=True)
print('CHANNEL_AUDIT_SHA256='+hashlib.sha256(b).hexdigest(),flush=True);print('CHANNEL_AUDIT_END',flush=True)

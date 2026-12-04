"""Inventory/capacity review. Read-only SQL and protected source/units metadata."""
import base64
import datetime
import gzip
import hashlib
import json
import pathlib
import re
import subprocess

root = pathlib.Path('/opt/la-plata-it-monitor-pilot')
sql = r"""
BEGIN TRANSACTION ISOLATION LEVEL REPEATABLE READ READ ONLY;
SET LOCAL statement_timeout='15s';
SELECT json_build_object('kind','branch','number',b.number,'name',b.name,'enabled',b.enabled,
 'proposed_ip',host(b.default_dvr_ip),'registered',count(d.id),
 'active',count(d.id)FILTER(WHERE d.lifecycle_status='active'),
 'configured_enabled',count(d.id)FILTER(WHERE d.lifecycle_status='active' AND d.enabled AND b.enabled AND m.device_id IS NOT NULL))
 FROM branches b LEFT JOIN devices d ON d.branch_id=b.id AND d.device_type='dvr'
 LEFT JOIN device_monitoring m ON m.device_id=d.id GROUP BY b.id ORDER BY b.number;
SELECT json_build_object('kind','device','branch',b.number,'id',d.id,'name',d.name,
 'manufacturer',d.manufacturer,'model',d.model,'firmware',d.firmware_version,
 'ip',host(d.ip_address),'port',d.port,'protocol',d.protocol,'capacity',d.channel_capacity,
 'lifecycle',d.lifecycle_status,'device_enabled',d.enabled,'branch_enabled',b.enabled,
 'general_seconds',m.interval_seconds,'method',m.check_method,
 'recordings_enabled',COALESCE(r.enabled,false),'recording_seconds',r.interval_seconds,
 'recording_period',r.period,'recording_mode',r.mode,
 'configured_credentials',EXISTS(SELECT 1 FROM device_credentials cr WHERE cr.device_id=d.id),
 'manual_permission',EXISTS(SELECT 1 FROM device_manual_isapi_targets t WHERE t.device_id=d.id
 AND t.revoked_at IS NULL AND t.branch_id=d.branch_id AND t.ip_address=d.ip_address AND t.port=d.port AND t.protocol=d.protocol),
 'target_state',t.state,'protection',t.protection,'target_error',t.last_error_code,
 'onboarding_status',o.status,'onboarding_error',o.last_error_code,
 'next_due_at',m.next_due_at,'last_attempt_at',m.last_attempt_at,'job_outcome',m.last_outcome,'job_error',m.last_error_category,
 'last_check_at',c.finished_at,'last_check_status',c.status,'last_category',c.details->>'category',
 'observed_device_state',c.details->'device'->>'state','authenticated_in_last_check',c.details->'device'->'authenticated',
 'cache_present',d.capabilities?'isapi_cache','identity_at',d.capabilities->'isapi_cache'->'identity'->>'at',
 'channel_cache',d.capabilities->'isapi_cache'->'channels'->>'method',
 'events_cache',d.capabilities->'isapi_cache'->'events'->>'reason')
 FROM devices d JOIN branches b ON b.id=d.branch_id LEFT JOIN device_monitoring m ON m.device_id=d.id
 LEFT JOIN device_recording_monitoring r ON r.device_id=d.id LEFT JOIN device_onboarding o ON o.device_id=d.id
 LEFT JOIN device_target_status t ON t.branch_number=b.number AND t.ip_address=host(d.ip_address) AND t.port=d.port AND t.protocol=d.protocol
 LEFT JOIN checks c ON c.id=m.last_check_id WHERE d.device_type='dvr' ORDER BY b.number,d.id;
SELECT json_build_object('kind','other_inventory','type',d.device_type,'n',count(*),
 'enabled',count(*)FILTER(WHERE d.enabled AND b.enabled AND d.lifecycle_status='active'))
 FROM devices d JOIN branches b ON b.id=d.branch_id WHERE d.device_type<>'dvr' GROUP BY d.device_type;
SELECT json_build_object('kind','load_24h','type',check_type,'n',count(*),'devices',count(DISTINCT device_id),
 'avg_ms',round(avg(latency_ms),2),'p95_ms',percentile_cont(.95)WITHIN GROUP(ORDER BY latency_ms),
 'max_ms',max(latency_ms),'errors',count(*)FILTER(WHERE status='error'),
 'unknown',count(*)FILTER(WHERE status='unknown'),'seconds',sum(latency_ms)/1000.0,
 'attempts',sum(jsonb_array_length(COALESCE(details->'attempts','[]'::jsonb))))
 FROM checks WHERE started_at>=now()-interval '24 hours' AND finished_at IS NOT NULL
 AND check_type IN ('automatic_isapi','automatic_clock','automatic_recordings','automatic_tcp','automatic_icmp') GROUP BY check_type;
SELECT json_build_object('kind','cache_load','branch',b.number,
 'hit',c.details->'cache_metrics'->'identity_hit','n',count(*),
 'attempts',sum(jsonb_array_length(c.details->'attempts')),'avg_ms',round(avg(c.latency_ms),2),
 'p95_ms',percentile_cont(.95)WITHIN GROUP(ORDER BY c.latency_ms),'errors',count(*)FILTER(WHERE c.status='error'))
 FROM checks c JOIN devices d ON d.id=c.device_id JOIN branches b ON b.id=d.branch_id
 WHERE c.check_type='automatic_isapi' AND c.started_at>=now()-interval '24 hours'
 AND c.details?'cache_metrics' GROUP BY b.number,c.details->'cache_metrics'->'identity_hit' ORDER BY b.number;
SELECT json_build_object('kind','queue','leases',count(*)FILTER(WHERE m.lease_until>now()),
 'expired_leases',count(*)FILTER(WHERE m.claim_token IS NOT NULL AND m.lease_until<=now()),
 'general_due',count(*)FILTER(WHERE m.next_due_at<=now()),
 'clock_due',count(*)FILTER(WHERE c.next_due_at<=now()),
 'recordings_due',count(*)FILTER(WHERE r.enabled AND r.next_due_at<=now()),
 'oldest_seconds',GREATEST(0,EXTRACT(EPOCH FROM now()-min(LEAST(m.next_due_at,c.next_due_at,CASE WHEN r.enabled THEN r.next_due_at ELSE 'infinity'::timestamptz END)))))
 FROM device_monitoring m JOIN devices d ON d.id=m.device_id JOIN branches b ON b.id=d.branch_id
 LEFT JOIN device_clock_monitoring c ON c.device_id=d.id LEFT JOIN device_recording_monitoring r ON r.device_id=d.id
 WHERE d.enabled AND b.enabled AND d.lifecycle_status='active';
SELECT json_build_object('kind','other_scheduling','type',d.device_type,'method',m.check_method,
 'seconds',m.interval_seconds,'n',count(*)) FROM devices d JOIN branches b ON b.id=d.branch_id
 JOIN device_monitoring m ON m.device_id=d.id WHERE d.enabled AND b.enabled AND d.lifecycle_status='active' AND d.device_type<>'dvr'
 GROUP BY d.device_type,m.check_method,m.interval_seconds;
SELECT json_build_object('kind','managed_target','branch',branch_number,'ip',ip_address,'port',port,'protocol',protocol,
 'state',state,'protection',protection,'last_error',last_error_code) FROM device_target_status ORDER BY branch_number,ip_address,port;
SELECT json_build_object('kind','pending_target_requests','status',status,'n',count(*))
 FROM device_target_requests WHERE status='pending' GROUP BY status;
SELECT json_build_object('kind','onboarding','status',status,'error',last_error_code,'n',count(*))
 FROM device_onboarding GROUP BY status,last_error_code;
SELECT json_build_object('kind','control','enabled',enabled,'revision',revision) FROM monitoring_control;
SELECT json_build_object('kind','schema','n',count(*)) FROM schema_migrations;
COMMIT;
"""

def run(args, **kwargs):
    return subprocess.run(args, check=True, text=True, capture_output=True, timeout=120, **kwargs).stdout

raw = run(['/usr/bin/sudo','-n','-u','postgres','/usr/bin/psql','-X','-qAt','-v','ON_ERROR_STOP=1',
           '-d','laplata_monitor_pilot'], input=sql)
rows = [json.loads(line) for line in raw.splitlines() if line.startswith('{')]
units = {}
for unit in ['la-plata-it-monitor-pilot.service','la-plata-it-monitor-pilot-guard.timer','la-plata-it-monitor-pilot-guard.service']:
    out = run(['/usr/bin/systemctl','show',unit,'-p','ActiveState,SubState,UnitFileState,NRestarts,MemoryCurrent,CPUUsageNSec,TasksCurrent,CPUQuotaPerSecUSec,MemoryMax,TasksMax,Result,ExecMainStatus'])
    units[unit] = dict(line.split('=',1) for line in out.splitlines())
names = ['backend/src/adapters/recorders/hikvision/index.js','backend/src/diagnostics/service.js',
         'backend/src/diagnostics/overview.js','backend/src/monitoring/service.js','backend/src/inventory/onboarding.js',
         'backend/src/inventory/discovery.js']
sources = {name:(root/'current'/name).read_text() for name in names}
expected = json.loads(pathlib.Path('/var/lib/la-plata-it-monitor-pilot/isapi-cache-validation/NATIVE.json').read_text())['patchHashes']
hashes = {name:hashlib.sha256((root/'current'/name).read_bytes()).hexdigest() for name in names}
code = {
 'tested_cache_files_match':all(hashes[name]==value for name,value in expected.items()),
 'global_interval_module_installed':(root/'current/backend/src/monitoring/global-interval.js').is_file(),
 'cache_binding_in_service':'cacheBinding' in sources[names[1]] and 'cache:d.capabilities?.isapi_cache' in sources[names[1]],
 'adapter_ttl_1h_6h':'3600000' in sources[names[0]] and '21600000' in sources[names[0]],
 'onboarding_initial_900s':'interval_seconds:900' in sources[names[4]],
 'explicit_auto_monitor_request':'body.auto_monitor===true' in sources[names[5]],
 'concurrency_2':'GLOBAL_DIAGNOSTIC_CONCURRENCY = 2' in sources[names[3]],
 'dispatch_spacing_1000ms':'dispatchSpacingMs=1000' in sources[names[3]],
 'recording_single_lease':"busy.claimed_kind='recordings' AND busy.lease_until>now()" in sources[names[3]],
 'hashes':hashes}
report = {'captured_at':datetime.datetime.now(datetime.timezone.utc).isoformat(),
 'deployment':json.loads((root/'deployment.json').read_text()),'rows':rows,'units':units,'code':code,
 'host':{'load_average':pathlib.Path('/proc/loadavg').read_text().split()[:3],
         'meminfo':{line.split(':')[0]:line.split(':',1)[1].strip() for line in pathlib.Path('/proc/meminfo').read_text().splitlines()
                    if line.startswith(('MemTotal:','MemAvailable:','SwapFree:'))}}}
print('INVENTORY='+base64.b64encode(gzip.compress(json.dumps(report).encode())).decode())

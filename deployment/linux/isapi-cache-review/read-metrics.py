"""Read-only, non-secret deployment evidence. Run on Ubuntu through sudo python3."""
import base64
import gzip
import hashlib
import json
import pathlib
import subprocess

ROOT = pathlib.Path('/opt/la-plata-it-monitor-pilot')
WORK = pathlib.Path('/var/lib/la-plata-it-monitor-pilot/isapi-cache-validation')
applied = json.loads((WORK / 'APPLIED.json').read_text())
at = applied['at']
# Timestamp originates exclusively in the protected deployment receipt.
assert len(at) == 24 and all(c in '0123456789-T:.Z' for c in at)
sql = """
BEGIN READ ONLY;
SET LOCAL statement_timeout='15s';
SELECT json_build_object('kind','after','at',now(),'type',check_type,
 'identity_hit',COALESCE(details->'cache_metrics'->>'identity_hit','false'),
 'n',count(*),'avg_ms',round(avg(latency_ms)),
 'p95_ms',percentile_cont(.95)WITHIN GROUP(ORDER BY latency_ms),
 'attempts',sum(jsonb_array_length(COALESCE(details->'attempts','[]'::jsonb))),
 'errors',count(*)FILTER(WHERE status='error'),
 'events_skipped',count(*)FILTER(WHERE details->'cache_metrics'->>'events_skipped'='true'))
 FROM checks WHERE started_at>='%s' AND check_type IN
 ('automatic_isapi','automatic_clock','automatic_recordings','automatic_tcp','automatic_icmp')
 GROUP BY check_type,COALESCE(details->'cache_metrics'->>'identity_hit','false');
SELECT json_build_object('kind','warm_sample','branch',b.number,'started_at',c.started_at,
 'status',c.status,'latency_ms',c.latency_ms,'metrics',c.details->'cache_metrics',
 'identity_observed_at',c.details->'device'->>'identity_observed_at',
 'identity_cached',c.details->'device'->'identity_cached')
 FROM checks c JOIN devices d ON d.id=c.device_id JOIN branches b ON b.id=d.branch_id
 WHERE c.check_type='automatic_isapi' AND c.started_at>='%s'
 AND c.details->'cache_metrics'->>'identity_hit'='true' ORDER BY c.started_at DESC LIMIT 6;
SELECT json_build_object('kind','intervals','type',d.device_type,'method',m.check_method,
 'seconds',m.interval_seconds,'n',count(*)) FROM devices d
 JOIN device_monitoring m ON m.device_id=d.id JOIN branches b ON b.id=d.branch_id
 WHERE d.enabled AND b.enabled AND d.lifecycle_status='active'
 GROUP BY d.device_type,m.check_method,m.interval_seconds;
SELECT json_build_object('kind','recordings','enabled',enabled,'seconds',interval_seconds,
 'n',count(*)) FROM device_recording_monitoring GROUP BY enabled,interval_seconds;
SELECT json_build_object('kind','queue','leases',count(*)FILTER(WHERE m.lease_until>now()),
 'diagnostic_due',count(*)FILTER(WHERE m.next_due_at<=now()),
 'oldest_due_seconds',GREATEST(0,EXTRACT(EPOCH FROM now()-min(m.next_due_at))))
 FROM device_monitoring m JOIN devices d ON d.id=m.device_id JOIN branches b ON b.id=d.branch_id
 WHERE d.enabled AND b.enabled AND d.lifecycle_status='active';
SELECT json_build_object('kind','clock_queue','due',count(*)FILTER(WHERE m.next_due_at<=now()),
 'oldest_due_seconds',GREATEST(0,EXTRACT(EPOCH FROM now()-min(m.next_due_at))))
 FROM device_clock_monitoring m JOIN devices d ON d.id=m.device_id JOIN branches b ON b.id=d.branch_id
 WHERE d.enabled AND b.enabled AND d.lifecycle_status='active';
SELECT json_build_object('kind','control','enabled',enabled,'revision',revision) FROM monitoring_control;
COMMIT;
""" % (at, at)
raw = subprocess.run(['/usr/bin/sudo', '-n', '-u', 'postgres', '/usr/bin/psql', '-X', '-qAt',
                      '-v', 'ON_ERROR_STOP=1', '-d', 'laplata_monitor_pilot'],
                     input=sql, text=True, check=True, capture_output=True).stdout
rows = [json.loads(line) for line in raw.splitlines() if line.startswith('{')]
service = subprocess.run(['/usr/bin/systemctl', 'show', 'la-plata-it-monitor-pilot.service',
 '-p', 'ActiveState,SubState,UnitFileState,MainPID,NRestarts,MemoryCurrent,CPUUsageNSec,TasksCurrent,CPUQuotaPerSecUSec,MemoryMax,TasksMax'],
 text=True, check=True, capture_output=True).stdout
timers = subprocess.run(['/usr/bin/systemctl', 'is-active', 'la-plata-it-monitor-pilot-guard.timer',
 'la-plata-it-monitor-pilot-backup.timer'], text=True, check=True, capture_output=True).stdout
manifest = json.loads((WORK / 'NATIVE.json').read_text())
hashes = {name: hashlib.sha256((ROOT / 'current' / name).read_bytes()).hexdigest()
          for name in manifest['patchHashes']}
assert hashes == manifest['patchHashes'], 'Installed code differs from tested payload'
report = {'metrics': rows, 'service': dict(line.split('=', 1) for line in service.splitlines()),
          'timers': timers.splitlines(), 'testedHashesMatch': True, 'hashes': hashes}
print('METRICS=' + base64.b64encode(gzip.compress(json.dumps(report).encode())).decode())

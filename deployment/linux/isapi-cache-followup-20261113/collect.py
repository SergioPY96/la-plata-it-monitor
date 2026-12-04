"""Read-only follow-up. No writes, service control, secrets, or DVR traffic."""
import base64
import datetime
import gzip
import hashlib
import json
import pathlib
import subprocess

ROOT = pathlib.Path('/opt/la-plata-it-monitor-pilot')
WORK = pathlib.Path('/var/lib/la-plata-it-monitor-pilot/isapi-cache-validation')
applied = json.loads((WORK / 'APPLIED.json').read_text())
deployed = datetime.datetime.fromisoformat(applied['at'].replace('Z', '+00:00'))
captured = datetime.datetime.now(datetime.timezone.utc)
end = min(captured, deployed + datetime.timedelta(hours=24))
start_before = deployed - (end - deployed)
at, until, before = [d.isoformat() for d in (deployed, end, start_before)]
for value in (at, until, before):
    assert all(c in '0123456789-T:.+' for c in value)
periods = "(VALUES ('before_equal','%s'::timestamptz,'%s'::timestamptz),('after','%s'::timestamptz,'%s'::timestamptz)) AS p(period,a,z)" % (before, at, at, until)
sql = """
BEGIN TRANSACTION ISOLATION LEVEL REPEATABLE READ READ ONLY;
SET LOCAL statement_timeout='15s';
SELECT json_build_object('kind','summary','period',p.period,'type',c.check_type,
 'n',count(*),'devices',count(DISTINCT c.device_id),
 'finished',count(c.finished_at),'avg_ms',round(avg(c.latency_ms),2),
 'p95_ms',percentile_cont(.95)WITHIN GROUP(ORDER BY c.latency_ms),
 'slot_seconds',round(sum(c.latency_ms)/1000.0,3),
 'attempts',sum(jsonb_array_length(COALESCE(c.details->'attempts','[]'::jsonb))),
 'errors',count(*)FILTER(WHERE c.status='error'),'unknown',count(*)FILTER(WHERE c.status='unknown'),
 'critical',count(*)FILTER(WHERE c.status='critical'))
 FROM %(periods)s JOIN checks c ON c.started_at>=p.a AND c.started_at<p.z
 WHERE c.check_type IN ('automatic_isapi','automatic_clock','automatic_recordings','automatic_tcp','automatic_icmp')
 GROUP BY p.period,c.check_type;
SELECT json_build_object('kind','cache_group','hit',COALESCE(details->'cache_metrics'->>'identity_hit','false'),
 'n',count(*),'avg_ms',round(avg(latency_ms),2),'p95_ms',percentile_cont(.95)WITHIN GROUP(ORDER BY latency_ms),
 'attempts',sum(jsonb_array_length(COALESCE(details->'attempts','[]'::jsonb))),
 'events_skipped',count(*)FILTER(WHERE details->'cache_metrics'->>'events_skipped'='true'),
 'preferred_channels',count(*)FILTER(WHERE details->'cache_metrics'->>'preferred_channels'='true'),
 'errors',count(*)FILTER(WHERE status='error')) FROM checks
 WHERE check_type='automatic_isapi' AND started_at>='%(at)s' AND started_at<'%(until)s'
 GROUP BY COALESCE(details->'cache_metrics'->>'identity_hit','false');
SELECT json_build_object('kind','cohort','period',p.period,'branch',b.number,'device_id',d.id,
 'n',count(*),'avg_ms',round(avg(c.latency_ms),2),'p95_ms',percentile_cont(.95)WITHIN GROUP(ORDER BY c.latency_ms),
 'attempts',sum(jsonb_array_length(COALESCE(c.details->'attempts','[]'::jsonb))),
 'errors',count(*)FILTER(WHERE c.status='error'))
 FROM %(periods)s JOIN checks c ON c.started_at>=p.a AND c.started_at<p.z
 JOIN devices d ON d.id=c.device_id JOIN branches b ON b.id=d.branch_id
 WHERE c.check_type='automatic_isapi' GROUP BY p.period,b.number,d.id ORDER BY b.number,p.period;
SELECT json_build_object('kind','error','period',p.period,'branch',b.number,'type',c.check_type,
 'category',c.details->>'category','reason',c.details->>'reason','n',count(*))
 FROM %(periods)s JOIN checks c ON c.started_at>=p.a AND c.started_at<p.z
 JOIN devices d ON d.id=c.device_id JOIN branches b ON b.id=d.branch_id
 WHERE c.check_type IN ('automatic_isapi','automatic_clock','automatic_recordings','automatic_tcp','automatic_icmp')
 AND c.status IN ('error','unknown') GROUP BY p.period,b.number,c.check_type,c.details->>'category',c.details->>'reason';
SELECT json_build_object('kind','pilot','branch',b.number,'id',d.id,'lifecycle',d.lifecycle_status,
 'branch_enabled',b.enabled,'device_enabled',d.enabled,'seconds',m.interval_seconds,'method',m.check_method,
 'next_due_at',m.next_due_at,'last_attempt_at',m.last_attempt_at,'last_outcome',m.last_outcome,
 'last_error',m.last_error_category) FROM branches b LEFT JOIN devices d ON d.branch_id=b.id
 LEFT JOIN device_monitoring m ON m.device_id=d.id WHERE b.number BETWEEN 1 AND 5 ORDER BY b.number,d.id;
WITH intervals AS (SELECT d.id,b.number,c.started_at,
 EXTRACT(EPOCH FROM c.started_at-lag(c.started_at)OVER(PARTITION BY d.id ORDER BY c.started_at)) AS gap
 FROM checks c JOIN devices d ON d.id=c.device_id JOIN branches b ON b.id=d.branch_id
 WHERE c.check_type='automatic_isapi' AND c.started_at>=now()-interval '24 hours' AND b.number BETWEEN 1 AND 5)
SELECT json_build_object('kind','pilot_cadence','branch',number,'id',id,'checks',count(*),
 'avg_gap_s',round(avg(gap),2),'p95_gap_s',percentile_cont(.95)WITHIN GROUP(ORDER BY gap),
 'min_gap_s',min(gap),'max_gap_s',max(gap)) FROM intervals GROUP BY number,id ORDER BY number;
SELECT json_build_object('kind','intervals','type',d.device_type,'method',m.check_method,'seconds',m.interval_seconds,'n',count(*))
 FROM device_monitoring m JOIN devices d ON d.id=m.device_id JOIN branches b ON b.id=d.branch_id
 WHERE d.enabled AND b.enabled AND d.lifecycle_status='active' GROUP BY d.device_type,m.check_method,m.interval_seconds;
SELECT json_build_object('kind','queue','leases',count(*)FILTER(WHERE m.lease_until>now()),
 'expired_leases',count(*)FILTER(WHERE m.claim_token IS NOT NULL AND m.lease_until<=now()),
 'general_due',count(*)FILTER(WHERE m.next_due_at<=now()),
 'oldest_due_s',GREATEST(0,EXTRACT(EPOCH FROM now()-min(m.next_due_at))))
 FROM device_monitoring m JOIN devices d ON d.id=m.device_id JOIN branches b ON b.id=d.branch_id
 WHERE d.enabled AND b.enabled AND d.lifecycle_status='active';
SELECT json_build_object('kind','clock_queue','due',count(*)FILTER(WHERE m.next_due_at<=now()),
 'oldest_due_s',GREATEST(0,EXTRACT(EPOCH FROM now()-min(m.next_due_at))))
 FROM device_clock_monitoring m JOIN devices d ON d.id=m.device_id JOIN branches b ON b.id=d.branch_id
 WHERE d.enabled AND b.enabled AND d.lifecycle_status='active';
SELECT json_build_object('kind','recording_queue','enabled',m.enabled,'seconds',m.interval_seconds,
 'n',count(*),'due',count(*)FILTER(WHERE m.enabled AND m.next_due_at<=now()))
 FROM device_recording_monitoring m JOIN devices d ON d.id=m.device_id JOIN branches b ON b.id=d.branch_id
 WHERE d.enabled AND b.enabled AND d.lifecycle_status='active' GROUP BY m.enabled,m.interval_seconds;
SELECT json_build_object('kind','outcomes','outcome',last_outcome,'error',last_error_category,'n',count(*))
 FROM device_monitoring GROUP BY last_outcome,last_error_category;
SELECT json_build_object('kind','cache_safety','automatic',count(*),
 'cached_identity',count(*)FILTER(WHERE details->'device'->>'identity_cached'='true'),
 'bad_identity_timestamp',count(*)FILTER(WHERE details->'device'->>'identity_cached'='true' AND
 (NOT(details->'device'?'identity_observed_at') OR (details->'device'->>'identity_observed_at')::timestamptz>finished_at
 OR finished_at-(details->'device'->>'identity_observed_at')::timestamptz>interval '1 hour 20 seconds')),
 'endpoint_rows',sum(jsonb_array_length(COALESCE(details->'attempts','[]'::jsonb))),
 'events_cached',count(*)FILTER(WHERE details->'storage'->'hdd_events'->>'reason'='cached_unsupported'),
 'cached_events_claimed_complete',count(*)FILTER(WHERE details->'storage'->'hdd_events'->>'reason'='cached_unsupported'
 AND details->'storage'->'hdd_events'->>'complete'='true')) FROM checks
 WHERE check_type='automatic_isapi' AND started_at>='%(at)s' AND started_at<'%(until)s';
SELECT json_build_object('kind','cache_age','device_id',d.id,'branch',b.number,
 'identity_at',d.capabilities->'isapi_cache'->'identity'->>'at',
 'channels_at',d.capabilities->'isapi_cache'->'channels'->>'at',
 'channel_method',d.capabilities->'isapi_cache'->'channels'->>'method',
 'events_at',d.capabilities->'isapi_cache'->'events'->>'at')
 FROM devices d JOIN branches b ON b.id=d.branch_id WHERE d.capabilities?'isapi_cache' ORDER BY b.number;
SELECT json_build_object('kind','incident_event','period',p.period,'type',i.problem_type,'event',e.event_type,'n',count(*))
 FROM %(periods)s JOIN incident_events e ON e.created_at>=p.a AND e.created_at<p.z
 JOIN incidents i ON i.id=e.incident_id GROUP BY p.period,i.problem_type,e.event_type;
SELECT json_build_object('kind','active_incidents','type',problem_type,'status',status,'n',count(*))
 FROM incidents WHERE origin='automatic' AND status<>'resolved' GROUP BY problem_type,status;
SELECT json_build_object('kind','duplicate_incidents','n',count(*)) FROM
 (SELECT device_id,problem_type,COALESCE(channel_id,0) FROM incidents WHERE origin='automatic' AND status<>'resolved'
 GROUP BY device_id,problem_type,COALESCE(channel_id,0) HAVING count(*)>1)q;
SELECT json_build_object('kind','transition','event_id',e.id,'incident_id',i.id,'branch',b.number,
 'type',i.problem_type,'channel',ch.channel_number,'event',e.event_type,'at',e.created_at,
 'actor',e.actor,'source_check',e.source_check_id,
 'source_type',c.check_type,'source_status',c.status,'cached_identity',c.details->'device'->'identity_cached',
 'streak_state',CASE WHEN i.problem_type IN ('clock','timezone') THEN cm.rule_state ELSE NULL END,
 'evidence',(SELECT json_agg(v) FROM(SELECT k.id,k.started_at,k.finished_at,k.status,
 CASE WHEN i.problem_type='signal' THEN (SELECT a->>'state' FROM jsonb_array_elements(k.details->'channels')a WHERE a->>'number'=ch.channel_number::text)
 WHEN i.problem_type='hdd' THEN k.details->'storage'->>'state'
 WHEN i.problem_type IN ('clock','timezone') THEN k.details->>'state'
 ELSE k.details->'device'->>'state' END AS observed_state,
 k.details->>'category' AS category,
 k.details->'device'->>'authenticated' AS authenticated,
 k.details->>'target_signature' AS target_signature
 FROM checks k WHERE k.device_id=i.device_id AND k.check_type=c.check_type AND k.id<=e.source_check_id
 ORDER BY k.id DESC LIMIT 2)v))
 FROM incident_events e JOIN incidents i ON i.id=e.incident_id JOIN devices d ON d.id=i.device_id
 JOIN branches b ON b.id=d.branch_id LEFT JOIN dvr_channels ch ON ch.id=i.channel_id
 LEFT JOIN checks c ON c.id=e.source_check_id LEFT JOIN device_clock_monitoring cm ON cm.device_id=d.id
 WHERE e.created_at>='%(at)s' AND e.created_at<'%(until)s' AND e.event_type IN ('opened','recovered') ORDER BY e.id LIMIT 40;
SELECT json_build_object('kind','scheduler_audit','action',action,'n',count(*),'last',max(created_at))
 FROM monitoring_audit WHERE created_at>='%(at)s' AND action LIKE 'runtime_%%' GROUP BY action;
SELECT json_build_object('kind','config_audit','action',action,'branch',branch_id,'device',device_id,'enabled',enabled,
 'seconds',interval_seconds,'at',created_at) FROM monitoring_audit WHERE created_at>='%(at)s'
 AND action NOT LIKE 'runtime_%%' ORDER BY id LIMIT 30;
SELECT json_build_object('kind','control','enabled',enabled,'revision',revision) FROM monitoring_control;
COMMIT;
""" % {'periods': periods, 'at': at, 'until': until}

def run(args, **kw):
    return subprocess.run(args, check=True, text=True, capture_output=True, timeout=120, **kw).stdout

raw = run(['/usr/bin/sudo','-n','-u','postgres','/usr/bin/psql','-X','-qAt','-v','ON_ERROR_STOP=1',
           '-d','laplata_monitor_pilot'], input=sql)
rows = [json.loads(line) for line in raw.splitlines() if line.startswith('{')]
units = {}
for name in ['la-plata-it-monitor-pilot.service','la-plata-it-monitor-pilot-guard.timer',
             'la-plata-it-monitor-pilot-guard.service','la-plata-it-monitor-pilot-backup.timer']:
    value = run(['/usr/bin/systemctl','show',name,'-p',
        'ActiveState,SubState,UnitFileState,ActiveEnterTimestamp,NRestarts,MainPID,CPUUsageNSec,MemoryCurrent,TasksCurrent,Result,ExecMainStatus,ExecMainStartTimestamp,LastTriggerUSec'])
    units[name] = dict(line.split('=',1) for line in value.splitlines())
# Journal messages are not exported; retain only lifecycle counts and times.
journal = run(['/usr/bin/journalctl','-u','la-plata-it-monitor-pilot.service','-u',
    'la-plata-it-monitor-pilot-guard.service','--since',deployed.isoformat(),
    '--until',end.isoformat(),'--no-pager','-o','json'])
events = []
for line in journal.splitlines():
    try:
        record = json.loads(line)
        message = record.get('MESSAGE','')
        if isinstance(message,str):
            low = message.lower()
            category = ('failed' if 'failed' in low or 'failure' in low else
                        'started' if low.startswith('started ') else
                        'stopped' if low.startswith('stopped ') else
                        'deactivated' if 'deactivated successfully' in low else None)
            if category:
                events.append({'unit':record.get('UNIT') or record.get('_SYSTEMD_UNIT'),
                               'at_us':record.get('__REALTIME_TIMESTAMP'),'category':category})
    except (ValueError,TypeError):
        pass
expected = json.loads((WORK/'NATIVE.json').read_text())['patchHashes']
hashes = {name:hashlib.sha256((ROOT/'current'/name).read_bytes()).hexdigest() for name in expected}
report = {'captured_at':captured.isoformat(),'deployed_at':deployed.isoformat(),
 'first_24h_end':(deployed+datetime.timedelta(hours=24)).isoformat(),
 'window_end':end.isoformat(),'baseline_start':start_before.isoformat(),
 'elapsed_seconds':(end-deployed).total_seconds(),'complete_24h':captured>=deployed+datetime.timedelta(hours=24),
 'deployment':json.loads((ROOT/'deployment.json').read_text()),'metrics':rows,'units':units,
 'journal_lifecycle':events,'hashes_match_tested':hashes==expected,
 'host':{'uptime_seconds':float(pathlib.Path('/proc/uptime').read_text().split()[0]),
         'load_average':pathlib.Path('/proc/loadavg').read_text().split()[:3]}}
print('FOLLOWUP='+base64.b64encode(gzip.compress(json.dumps(report).encode())).decode())

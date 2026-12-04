"""Read-only audit, executed over SSH stdin. No remote files or network probes."""
import base64, collections, datetime as dt, gzip, hashlib, json, math, pathlib, statistics, subprocess

ROOT = pathlib.Path('/opt/la-plata-it-monitor-pilot')
DEPLOYED = json.loads(pathlib.Path('/var/lib/la-plata-it-monitor-pilot/isapi-cache-validation/APPLIED.json').read_text())
start = dt.datetime.fromisoformat(DEPLOYED['at'].replace('Z', '+00:00'))
cutoff = dt.datetime.now(dt.timezone.utc)
assert cutoff - start >= dt.timedelta(hours=24)
bounds = [('before24', start-dt.timedelta(hours=24), start), ('first24', start, start+dt.timedelta(hours=24)), ('latest24', cutoff-dt.timedelta(hours=24), cutoff)]
def run(args, **kwargs):
    return subprocess.run(args, check=True, capture_output=True, text=True, timeout=120, **kwargs).stdout
def sql(body):
    query = "BEGIN ISOLATION LEVEL REPEATABLE READ READ ONLY; SET LOCAL statement_timeout='20s'; SET LOCAL lock_timeout='2s'; SET LOCAL max_parallel_workers_per_gather=0;\n"+body+"\nROLLBACK;"
    out = run(['/usr/sbin/runuser','-u','postgres','--','/usr/bin/psql','-XqAt','--set=ON_ERROR_STOP=1','-d','laplata_monitor_pilot'], input=query)
    return [json.loads(line) for line in out.splitlines() if line.startswith(('{','['))]
def stamp(value):
    return dt.datetime.fromisoformat(value.replace('Z', '+00:00')).timestamp() if value else None
def quantile(values, p):
    if not values: return None
    a=sorted(values); x=(len(a)-1)*p; lo=math.floor(x); hi=math.ceil(x)
    return a[lo]+(a[hi]-a[lo])*(x-lo)
def stats(rows):
    durations=[r['ms'] for r in rows if r['ms'] is not None]
    counts=collections.Counter(r['status'] for r in rows)
    return {'n':len(rows),'devices':len(set(r['device'] for r in rows)), 'avg_ms':statistics.mean(durations) if durations else None,
        'p95_ms':quantile(durations,.95),'p99_ms':quantile(durations,.99),'max_ms':max(durations,default=None),
        'slot_seconds':sum(durations)/1000,'attempts':sum(len(r['attempts']) for r in rows),
        'attempt_categories':dict(collections.Counter(a[1] for r in rows for a in r['attempts'])),
        'status':dict(counts),'timeouts':sum(r['category']=='timeout' or r['reason']=='timeout' or any(a[1]=='timeout' for a in r['attempts']) for r in rows),
        'search_queries':sum(int(r['search_queries'] or 0) for r in rows),'max_search_queries':max((int(r['search_queries'] or 0) for r in rows),default=0),
        'unfinished':sum(r['end'] is None for r in rows),'clock_unverifiable':sum(r['state']=='unverifiable' for r in rows)}

windows={}; latest=[]
for name,a,z in bounds:
    # Only allow timestamp literals generated above; no configurable database target.
    times=[v.isoformat() for v in (a,z)]
    assert all(all(c in '0123456789-T:.+' for c in t) for t in times)
    query="""SELECT json_build_object('id',c.id,'device',c.device_id,'branch',b.number,'type',c.check_type,
      'start',c.started_at,'end',c.finished_at,'ms',c.latency_ms,'status',c.status,'category',c.details->>'category',
      'reason',c.details->>'reason','state',c.details->>'state','cache',c.details->'cache_metrics',
      'identity_at',c.details->'device'->>'identity_observed_at','authenticated',c.details->'device'->>'authenticated',
      'event_reason',c.details->'storage'->'hdd_events'->>'reason','event_complete',c.details->'storage'->'hdd_events'->>'complete',
      'event_last',c.details->'storage'->'hdd_events'->>'last_attempt_at','search_queries',c.details->>'search_queries',
      'attempts',(SELECT coalesce(json_agg(json_build_array(v->>'path',v->>'category',v->>'duration_ms',v->>'started_at',v->>'finished_at')),'[]'::json) FROM jsonb_array_elements(coalesce(c.details->'attempts','[]'::jsonb)) v))
      FROM checks c JOIN devices d ON d.id=c.device_id JOIN branches b ON b.id=d.branch_id
      WHERE c.started_at>='%s' AND c.started_at<'%s' AND c.check_type LIKE 'automatic_%%' ORDER BY c.started_at,c.id;""" % tuple(times)
    rows=sql(query)
    general=[r for r in rows if r['type']=='automatic_isapi']
    groups={kind:stats([r for r in rows if r['type']==kind]) for kind in sorted(set(r['type'] for r in rows))}
    cohort=[]
    for device in sorted(set(r['device'] for r in general)):
        own=[r for r in general if r['device']==device]
        for label,subset in [('all',own),('warm',[r for r in own if (r['cache'] or {}).get('identity_hit') is True]),('cold',[r for r in own if (r['cache'] or {}).get('identity_hit') is not True])]:
            if subset:cohort.append({'device':device,'branch':own[0]['branch'],'cache':label,**stats(subset)})
    # Observed renewals: compare preserved original metadata timestamps; do not call every miss a TTL expiry.
    identity_renewals=[]; route_reprobes=[]; event_renewals=[]; safety=collections.Counter()
    for device in sorted(set(r['device'] for r in general)):
        own=[r for r in general if r['device']==device]; previous=None; previous_probe=None; previous_event=None
        for r in own:
            met=r['cache'] or {}; current=stamp(r['start'])
            if met.get('identity_hit'):
                safety['identity_hits']+=1
                if not r['identity_at'] or not -1<=current-stamp(r['identity_at'])<=3600.5:safety['invalid_identity_age']+=1
                if r['authenticated']!='true':safety['identity_hit_without_fresh_auth']+=1
            if r['event_reason']=='cached_unsupported':
                safety['events_skipped']+=1
                if r['event_complete']=='true':safety['cached_events_claimed_complete']+=1
                if not r['event_last'] or not -1<=current-stamp(r['event_last'])<=21600.5:safety['invalid_event_cache_age']+=1
            if previous and previous['identity_at'] and r['identity_at'] and r['identity_at']!=previous['identity_at'] and not met.get('identity_hit'):
                age=current-stamp(previous['identity_at'])
                if age>=3599:identity_renewals.append({'branch':r['branch'],'device':device,'at':r['start'],'previous_identity_at':previous['identity_at'],'age_s':age})
            probe=any('/workingstatus/chanStatus' in a[0] for a in r['attempts'])
            if probe:
                if previous_probe and 21599<=current-stamp(previous_probe['start'])<=24000 and previous and (previous['cache'] or {}).get('preferred_channels'):
                    route_reprobes.append({'branch':r['branch'],'device':device,'at':r['start'],'previous_probe':previous_probe['start'],'age_s':current-stamp(previous_probe['start'])})
                previous_probe=r
            if any('/logSearch' in a[0] for a in r['attempts']):
                if previous_event and previous and previous['event_reason']=='cached_unsupported' and 21599<=current-stamp(previous_event['start'])<=24000:
                    event_renewals.append({'branch':r['branch'],'device':device,'at':r['start'],'previous_attempt':previous_event['start'],'age_s':current-stamp(previous_event['start'])})
                previous_event=r
            previous=r
    # Check attempt freshness for successes only; timestamps aren't evidence of the cached state being re-measured.
    for r in general:
        for path,category,ms,begin,end in r['attempts']:
            if begin and end and (stamp(begin)<stamp(r['start'])-.1 or r['end'] and stamp(end)>stamp(r['end'])+.1):safety['attempt_outside_check']+=1
    gaps=[]
    for device in sorted(set(r['device'] for r in rows)):
        for kind in sorted(set(r['type'] for r in rows)):
            own=[r for r in rows if r['device']==device and r['type']==kind]
            if len(own)>1:
                seq=[stamp(y['start'])-stamp(x['start']) for x,y in zip(own,own[1:])]
                gaps.append({'device':device,'branch':own[0]['branch'],'type':kind,'n':len(own),'min_s':min(seq),'avg_s':statistics.mean(seq),'p95_s':quantile(seq,.95),'max_s':max(seq),'over450':sum(g>450 for g in seq),'under360':sum(g<360 for g in seq),'over960':sum(g>960 for g in seq)})
    # Global observed running-check intervals, not CPU or full SQL/credential overhead.
    events=[]
    for r in rows:
        if r['end']:
            events.extend([(stamp(r['start']),1),(stamp(r['end']),-1)])
    active=peak=0; time_over2=0; last=None
    for instant,delta in sorted(events,key=lambda x:(x[0],x[1])):
        if last is not None and active>2:time_over2+=instant-last
        active+=delta;peak=max(peak,active);last=instant
    windows[name]={'a':a.isoformat(),'z':z.isoformat(),'seconds':(z-a).total_seconds(),'summary':groups,'cohorts':cohort,'cadences':gaps,
        'renewals':{'identity_count':len(identity_renewals),'identity_devices':len(set(x['device'] for x in identity_renewals)),'identity_examples':identity_renewals[:8],
        'route_count':len(route_reprobes),'route_devices':len(set(x['device'] for x in route_reprobes)),'route_examples':route_reprobes[:8],
        'event_count':len(event_renewals),'event_devices':len(set(x['device'] for x in event_renewals)),'event_examples':event_renewals[:8]},
        'safety':dict(safety),'observed_running_checks_peak':peak,'observed_check_seconds_over2':time_over2,
        'errors':[{'branch':key[0],'type':key[1],'category':key[2],'reason':key[3],'n':n} for key,n in collections.Counter((r['branch'],r['type'],r['category'],r['reason']) for r in rows if r['status'] in ('error','unknown')).items()]}
    if name=='latest24':latest=rows

snapshot=sql("""
SELECT json_build_object('kind','inventory','device',d.id,'branch',b.number,'type',d.device_type,'lifecycle',d.lifecycle_status,'device_enabled',d.enabled,'branch_enabled',b.enabled,
 'method',m.check_method,'interval',m.interval_seconds,'general_due',m.next_due_at,'last_attempt',m.last_attempt_at,'last_outcome',m.last_outcome,'last_error',m.last_error_category,
 'lease_until',m.lease_until,'claimed_kind',m.claimed_kind,'clock_due',c.next_due_at,'clock_outcome',c.last_outcome,
 'recording_enabled',r.enabled,'recording_interval',r.interval_seconds,'recording_due',r.next_due_at)
 FROM devices d JOIN branches b ON b.id=d.branch_id LEFT JOIN device_monitoring m ON m.device_id=d.id
 LEFT JOIN device_clock_monitoring c ON c.device_id=d.id LEFT JOIN device_recording_monitoring r ON r.device_id=d.id ORDER BY b.number,d.id;
SELECT json_build_object('kind','audit','action',action,'at',created_at,'device',device_id,'branch_id',branch_id,'enabled',enabled,'interval',interval_seconds,
 'recording_kind',details->>'kind','runtime_status',details->>'status','runtime_reason',details->>'reason')
 FROM monitoring_audit WHERE created_at>=now()-interval '4 days' ORDER BY id;
SELECT json_build_object('kind','control','enabled',enabled,'revision',revision) FROM monitoring_control;
SELECT json_build_object('kind','incident_events','type',i.problem_type,'event',e.event_type,'n',count(*))
 FROM incident_events e JOIN incidents i ON i.id=e.incident_id WHERE e.created_at>=now()-interval '24 hours' GROUP BY i.problem_type,e.event_type;
SELECT json_build_object('kind','duplicates','n',count(*)) FROM(SELECT device_id,problem_type,coalesce(channel_id,0) FROM incidents WHERE origin='automatic' AND status<>'resolved' GROUP BY 1,2,3 HAVING count(*)>1)x;
SELECT json_build_object('kind','active_incidents','type',problem_type,'n',count(*)) FROM incidents WHERE origin='automatic' AND status<>'resolved' GROUP BY problem_type;
SELECT json_build_object('kind','database','size_bytes',pg_database_size(current_database()),'backends',numbackends,'deadlocks',deadlocks,'temp_bytes',temp_bytes,'stats_reset',stats_reset) FROM pg_stat_database WHERE datname=current_database();
SELECT json_build_object('kind','migrations','n',count(*),'last',max(name)) FROM schema_migrations;
""")

units={}
for suffix in ['.service','-guard.service','-guard.timer','-backup.timer']:
    text=run(['/usr/bin/systemctl','show','la-plata-it-monitor-pilot'+suffix,'-p','ActiveState,SubState,UnitFileState,ActiveEnterTimestamp,NRestarts,MainPID,CPUUsageNSec,MemoryCurrent,MemoryPeak,TasksCurrent,Result,ExecMainStatus,LastTriggerUSec,CPUQuotaPerSecUSec,MemoryMax,TasksMax,IOReadBandwidthMax,IOWriteBandwidthMax'])
    units[suffix]=dict(line.split('=',1) for line in text.splitlines())
manifest=json.loads((ROOT/'deployment.json').read_text())
expected=json.loads(pathlib.Path('/var/lib/la-plata-it-monitor-pilot/isapi-cache-validation/NATIVE.json').read_text())['patchHashes']
hashes={name:hashlib.sha256((ROOT/'current'/name).read_bytes()).hexdigest() for name in expected}
sources=['backend/src/monitoring/service.js','backend/src/monitoring/global-interval.js','backend/src/diagnostics/service.js','backend/src/adapters/recorders/hikvision/recordings.js']
code_hashes={name:hashlib.sha256((ROOT/'current'/name).read_bytes()).hexdigest() if (ROOT/'current'/name).is_file() else None for name in sources}
service_env=(ROOT/'current/backend/src/monitoring/service.js').read_text()
assert 'GLOBAL_DIAGNOSTIC_CONCURRENCY = 2' in service_env and 'dispatchSpacingMs=1000' in service_env
samples={}
for kind in sorted(set(r['type'] for r in latest)):
    values=sorted(r['ms']/1000 for r in latest if r['type']==kind and r['ms'] is not None)
    samples[kind]=[quantile(values,i/511) for i in range(512)] if values else []
journal_counts=collections.Counter()
for unit in ['la-plata-it-monitor-pilot.service','la-plata-it-monitor-pilot-guard.service']:
    text=run(['/usr/bin/journalctl','-u',unit,'--since',(cutoff-dt.timedelta(hours=24)).isoformat(),'--until',cutoff.isoformat(),'--no-pager','-o','json'])
    for line in text.splitlines():
        try:
            msg=json.loads(line).get('MESSAGE','');msg=msg.lower() if isinstance(msg,str) else ''
            for key in ['failed','started ','stopped ','deactivated successfully']:
                if key in msg:journal_counts[unit+':'+key]+=1
        except (ValueError,TypeError):pass
mem={k:v.strip() for k,v in (line.split(':',1) for line in pathlib.Path('/proc/meminfo').read_text().splitlines()) if k in ['MemTotal','MemAvailable','SwapTotal','SwapFree']}
disk=__import__('os').statvfs('/')
report={'captured_at':cutoff.isoformat(),'cache_deployed_at':start.isoformat(),'full_24h':True,'deployment':manifest,
 'windows':windows,'snapshot':snapshot,'units':units,'cache_hashes_match':hashes==expected,'cache_hashes':hashes,'code_hashes':code_hashes,
 'journal_counts':dict(journal_counts),'host':{'load_average':pathlib.Path('/proc/loadavg').read_text().split()[:3],'memory':mem,'disk_free_bytes':disk.f_bavail*disk.f_frsize,'cpus':__import__('os').cpu_count()},
 'simulation_quantile_samples_seconds':samples,'method':{'read_only_sql':True,'statement_timeout_seconds':20,'target_database':'laplata_monitor_pilot','remote_files_created':0,'dvr_requests':0,'attempts_are_logical_not_http_digest_exchanges':True}}
encoded=base64.b64encode(gzip.compress(json.dumps(report,separators=(',',':')).encode())).decode()
for i in range(0,len(encoded),64):print('AUDIT_DATA='+encoded[i:i+64])
print('AUDIT_END=READ_ONLY_5M')

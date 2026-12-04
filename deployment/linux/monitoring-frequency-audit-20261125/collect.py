"""Read-only production audit. In-memory execution; no DVR or application API calls."""
import base64,collections,datetime as dt,gzip,hashlib,json,os,pathlib,statistics,subprocess,time
ROOT=pathlib.Path('/opt/la-plata-it-monitor-pilot');END=dt.datetime.now(dt.timezone.utc);START=END-dt.timedelta(hours=24)
errors=[]
def run(args,timeout=35,**kw):
 p=subprocess.run(args,text=True,capture_output=True,timeout=timeout,**kw)
 if p.returncode:raise RuntimeError('read_command_failed:'+args[0])
 return p.stdout
def sql(body):
 query="BEGIN ISOLATION LEVEL REPEATABLE READ READ ONLY; SET LOCAL statement_timeout='15s'; SET LOCAL lock_timeout='1s'; SET LOCAL max_parallel_workers_per_gather=0;\n"+body+"\nROLLBACK;"
 return [json.loads(l)for l in run(['/usr/sbin/runuser','-u','postgres','--','/usr/bin/psql','-XqAt','--set=ON_ERROR_STOP=1','-d','laplata_monitor_pilot'],input=query).splitlines()if l.startswith(('{','['))]
def collect(name,body):
 try:return sql(body)
 except Exception as e:errors.append({'section':name,'error':str(e)});return []
def stamp(s):return dt.datetime.fromisoformat(s.replace('Z','+00:00')).timestamp()if s else None
def stats(values):
 a=sorted(v for v in values if v is not None)
 if not a:return {'n':0}
 return {'n':len(a),'min':a[0],'avg':statistics.mean(a),'p95':a[min(len(a)-1,int((len(a)-1)*.95))],'max':a[-1]}
W="c.started_at>='%s' AND c.started_at<'%s'"%(START.isoformat(),END.isoformat())
checks=collect('checks',"""SELECT json_build_object('id',c.id,'device',c.device_id,'branch',b.number,'type',c.check_type,'start',c.started_at,'end',c.finished_at,'ms',c.latency_ms,'status',c.status,
 'category',c.details->>'category','reason',c.details->>'reason','authenticated',c.details->'device'->'authenticated','device_state',c.details->'device'->>'state','storage_state',c.details->'storage'->>'state','state',c.details->>'state',
 'cache',c.details->'cache_metrics','queries',c.details->>'search_queries','channels_method',c.details->>'channels_method','channels_category',c.details->>'channels_category',
 'attempts',(SELECT coalesce(json_agg(json_build_array(a->>'path',a->>'category',a->>'duration_ms')),'[]'::json) FROM jsonb_array_elements(coalesce(c.details->'attempts','[]'::jsonb))a),
 'channels',(SELECT coalesce(json_agg(json_build_object('number',a->'number','state',a->>'state','category',a->>'category','search_complete',a->'search_complete','latest_verified',a->'latest_verified','last_recording_end_at',a->>'last_recording_end_at','health',a->'recording_health')),'[]'::json) FROM jsonb_array_elements(coalesce(c.details->'channels','[]'::jsonb))a))
 FROM checks c JOIN devices d ON d.id=c.device_id JOIN branches b ON b.id=d.branch_id WHERE """+W+" AND c.check_type LIKE 'automatic_%' ORDER BY c.started_at,c.id;")
inventory=collect('inventory',"""SELECT json_build_object('device',d.id,'branch',b.number,'type',d.device_type,'model',d.model,'firmware',d.firmware_version,'lifecycle',d.lifecycle_status,'device_enabled',d.enabled,'branch_enabled',b.enabled,
 'method',m.check_method,'interval',m.interval_seconds,'general_due',m.next_due_at,'last_outcome',m.last_outcome,'last_error',m.last_error_category,'lease_until',m.lease_until,'claimed_kind',m.claimed_kind,
 'clock_due',k.next_due_at,'clock_outcome',k.last_outcome,'recording_enabled',r.enabled,'recording_interval',r.interval_seconds,'recording_period',r.period,'recording_mode',r.mode,'recording_gap_minutes',r.gap_minutes,'recording_time_basis',r.time_basis,'recording_due',r.next_due_at,'recording_outcome',r.last_outcome,
 'channels',(SELECT json_agg(json_build_object('number',dc.channel_number,'mode',coalesce(x.mode,r.mode),'gap_minutes',coalesce(x.gap_minutes,r.gap_minutes))) FROM dvr_channels dc LEFT JOIN channel_recording_expectations x ON x.channel_id=dc.id WHERE dc.device_id=d.id))
 FROM devices d JOIN branches b ON b.id=d.branch_id LEFT JOIN device_monitoring m ON m.device_id=d.id LEFT JOIN device_clock_monitoring k ON k.device_id=d.id LEFT JOIN device_recording_monitoring r ON r.device_id=d.id ORDER BY b.number,d.id;
 SELECT json_build_object('kind','control','enabled',enabled,'revision',revision,'activated_at',activated_at,'paused_at',paused_at) FROM monitoring_control;""")
events=collect('events',"""SELECT json_build_object('id',e.id,'incident',i.id,'device',i.device_id,'branch',b.number,'problem',i.problem_type,'channel',dc.channel_number,'event',e.event_type,'at',e.created_at,'check',e.source_check_id,'first_detected',i.first_detected_at,'opened',i.opened_at,'resolved',i.resolved_at,'notification_at',n.created_at)
 FROM incident_events e JOIN incidents i ON i.id=e.incident_id JOIN devices d ON d.id=i.device_id JOIN branches b ON b.id=d.branch_id LEFT JOIN dvr_channels dc ON dc.id=i.channel_id LEFT JOIN notifications n ON n.event_id=e.id
 WHERE e.created_at>='%s' AND e.created_at<'%s' ORDER BY e.created_at,e.id;"""%(START.isoformat(),END.isoformat()))
audit=collect('admin_audit',"""SELECT json_build_object('at',created_at,'action',action,'device',device_id,'enabled',enabled,'interval',interval_seconds,'kind',details->>'kind','status',details->>'status','reason',details->>'reason') FROM monitoring_audit WHERE created_at>now()-interval '14 days' ORDER BY id DESC LIMIT 1500;
SELECT json_build_object('kind','schema','name',table_name,'columns',json_agg(column_name ORDER BY ordinal_position)) FROM information_schema.columns WHERE table_schema='public' AND table_name IN('checks','device_monitoring','device_clock_monitoring','device_recording_monitoring','monitoring_audit','incident_events','notifications','monitoring_interval_batches','monitoring_interval_changes') GROUP BY table_name;
SELECT json_build_object('kind','database','bytes',pg_database_size(current_database()),'backends',numbackends,'deadlocks',deadlocks,'temp_bytes',temp_bytes,'stats_reset',stats_reset) FROM pg_stat_database WHERE datname=current_database();""")
cadences=[];groups={}
for kind in sorted(set(c['type']for c in checks)):
 own=[c for c in checks if c['type']==kind];attempts=[a for c in own for a in c['attempts']]
 groups[kind]={'checks':len(own),'devices':len(set(c['device']for c in own)),'duration_ms':stats([c['ms']for c in own]),'statuses':dict(collections.Counter(c['status']for c in own)),'categories':dict(collections.Counter(c['category']for c in own)),'attempts':len(attempts),'attempt_categories':dict(collections.Counter(a[1]for a in attempts)),'search_queries':sum(int(c['queries']or 0)for c in own),'unfinished':sum(c['end']is None for c in own)}
 for device in sorted(set(c['device']for c in own)):
  seq=[c for c in own if c['device']==device];gaps=[stamp(b['start'])-stamp(a['start'])for a,b in zip(seq,seq[1:])];cadences.append({'device':device,'branch':seq[0]['branch'],'type':kind,'checks':len(seq),'gaps_seconds':stats(gaps),'duration_ms':stats([c['ms']for c in seq]),'errors':sum(c['status']in('error','unknown')for c in seq),'timeouts':sum(c['category']=='timeout'or any(a[1]=='timeout'for a in c['attempts'])for c in seq),'first':seq[0]['start'],'last':seq[-1]['start']})
queue=collect('queue',"""SELECT json_build_object('at',now(),'leases',(SELECT count(*) FROM device_monitoring WHERE lease_until>now()),'expired',(SELECT count(*) FROM device_monitoring WHERE claim_token IS NOT NULL AND lease_until<=now()),'due',(SELECT json_agg(q) FROM(SELECT b.number branch,d.id device,m.claimed_kind,m.lease_until,extract(epoch FROM now()-m.next_due_at)general_late_s,extract(epoch FROM now()-c.next_due_at)clock_late_s,CASE WHEN r.enabled THEN extract(epoch FROM now()-r.next_due_at)END recording_late_s FROM device_monitoring m JOIN devices d ON d.id=m.device_id JOIN branches b ON b.id=d.branch_id LEFT JOIN device_clock_monitoring c ON c.device_id=d.id LEFT JOIN device_recording_monitoring r ON r.device_id=d.id WHERE d.enabled AND b.enabled AND d.lifecycle_status='active')q));""")
units={}
for suffix in ['.service','-guard.service','-guard.timer','-backup.timer']:
 try:units[suffix]=dict(l.split('=',1)for l in run(['systemctl','show','la-plata-it-monitor-pilot'+suffix,'-p','ActiveState,SubState,UnitFileState,NRestarts,ActiveEnterTimestamp,CPUUsageNSec,MemoryCurrent,MemoryPeak,TasksCurrent,CPUQuotaPerSecUSec,MemoryMax,TasksMax,ControlGroup']).splitlines()if'='in l)
 except Exception as e:errors.append({'section':'unit'+suffix,'error':str(e)})
def sample():
 return {'at':time.monotonic(),'host_cpu':[int(x)for x in pathlib.Path('/proc/stat').read_text().splitlines()[0].split()[1:]],'backend_cpu_ns':int(dict(l.split('=',1)for l in run(['systemctl','show','la-plata-it-monitor-pilot.service','-p','CPUUsageNSec']).splitlines()).get('CPUUsageNSec',0))}
cpu_a=sample();time.sleep(3);cpu_b=sample();cpu_total=sum(cpu_b['host_cpu'])-sum(cpu_a['host_cpu']);idle=cpu_b['host_cpu'][3]-cpu_a['host_cpu'][3];resources={'sample_seconds':cpu_b['at']-cpu_a['at'],'backend_cpu_cores':(cpu_b['backend_cpu_ns']-cpu_a['backend_cpu_ns'])/1e9/(cpu_b['at']-cpu_a['at']),'host_cpu_percent':100*(1-idle/cpu_total)if cpu_total else None,'cpus':os.cpu_count(),'load':pathlib.Path('/proc/loadavg').read_text().split()[:3],'memory':{k:v.strip()for k,v in(l.split(':',1)for l in pathlib.Path('/proc/meminfo').read_text().splitlines())if k in['MemTotal','MemAvailable','SwapTotal','SwapFree']}}
sources=['backend/src/monitoring/service.js','backend/src/monitoring/recording-service.js','backend/src/monitoring/global-interval.js','backend/src/diagnostics/service.js','backend/src/diagnostics/clock.js','backend/src/diagnostics/clock-store.js','backend/src/diagnostics/recording-health.js','backend/src/incidents/evaluate.js','backend/src/incidents/service.js','backend/src/adapters/recorders/hikvision/index.js','backend/src/adapters/recorders/hikvision/recordings.js','backend/src/server.js','backend/src/routes/monitoring.js']
hashes={f:hashlib.sha256((ROOT/'current'/f).read_bytes()).hexdigest()if(ROOT/'current'/f).is_file()else None for f in sources}
deployment=json.loads((ROOT/'deployment.json').read_text());deployment={k:deployment.get(k)for k in ['id','stage','revision','schemaHash','toolingHash']}
pilot={}
for name in ['WATCH-STATUS.json','PILOT-APPLIED.json']:
 p=pathlib.Path('/var/lib/la-plata-it-monitor-pilot/cache-jsonb-validation')/name
 if p.is_file():
  obj=json.loads(p.read_text());pilot[name]={k:obj.get(k)for k in ['status','at','deadline','strikes','revert_required','errors','automatic_expansion']}
p=pathlib.Path('/var/lib/la-plata-it-monitor-pilot/cache-jsonb-validation/WATCH.jsonl')
if p.is_file():
 tail=p.read_bytes()[-1024*1024:].decode(errors='ignore').splitlines();records=[]
 for l in tail:
  try:records.append(json.loads(l))
  except ValueError:pass
 pilot['last_observations']=records[-5:]
journals={}
for unit in ['la-plata-it-monitor-pilot.service','la-plata-it-monitor-pilot-guard.service']:
 try:
  output=run(['journalctl','-u',unit,'--since',START.isoformat(),'--until',END.isoformat(),'--no-pager','-o','json','-n','5000']);counts=collections.Counter();dates=[]
  for line in output.splitlines():
   try:
    item=json.loads(line);msg=item.get('MESSAGE','');msg=msg.lower()if isinstance(msg,str)else''
    for term in ['failed','started ','stopped ','deactivated successfully','timeout','blocked']:
     if term in msg:counts[term]+=1
    dates.append(item.get('__REALTIME_TIMESTAMP'))
   except ValueError:pass
  journals[unit]={'counts':dict(counts),'lines':len(dates),'capped_at':5000}
 except Exception as e:errors.append({'section':'journal','error':str(e)})
concurrency=[]
for c in checks:
 if c['end']:concurrency.extend([(stamp(c['start']),1),(stamp(c['end']),-1)])
active=peak=0
for _,delta in sorted(concurrency,key=lambda x:(x[0],x[1])):active+=delta;peak=max(peak,active)
report={'captured_at':END.isoformat(),'window_start':START.isoformat(),'window_end':END.isoformat(),'read_only':True,'remote_files_created':0,'dvr_requests':0,'deployment':deployment,'source_hashes':hashes,'groups':groups,'cadences':cadences,'checks':checks,'inventory':inventory,'events':events,'audit':audit,'queue':queue,'units':units,'resources':resources,'pilot':pilot,'journals':journals,'observed_check_peak':peak,'errors':errors,'limits':{'statement_timeout_seconds':15,'journal_lines_per_unit':5000,'cpu_sample_seconds':3,'same_window_for_checks_and_events':True,'historical_cpu_unavailable_without_telemetry':True}}
packed=gzip.compress(json.dumps(report,separators=(',',':')).encode());encoded=base64.b64encode(packed).decode();print('AUDIT_BEGIN=FREQUENCY_20261125',flush=True)
for i in range(0,len(encoded),100):print('AUDIT_DATA='+encoded[i:i+100],flush=True)
print('AUDIT_SHA256='+hashlib.sha256(packed).hexdigest(),flush=True);print('AUDIT_END=FREQUENCY_20261125',flush=True)

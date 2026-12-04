"""Read-only fixed-window supplement, stdin/in-memory execution only."""
import pathlib,json,subprocess,datetime as dt,hashlib,gzip,base64,time,os
P=pathlib.Path;END=dt.datetime.fromisoformat('2026-11-28T11:56:02.893082+00:00');START=END-dt.timedelta(hours=24);errors=[]
def run(a,**kw):
 r=subprocess.run(a,capture_output=True,text=True,timeout=35,**kw)
 if r.returncode:raise RuntimeError('read_failed:'+P(a[0]).name)
 return r.stdout
def sql(q):
 try:return json.loads(run(['/usr/sbin/runuser','-u','postgres','--','/usr/bin/psql','-XqAt','-v','ON_ERROR_STOP=1','-d','laplata_monitor_pilot'],input="BEGIN READ ONLY; SET LOCAL statement_timeout='15s'; SET LOCAL lock_timeout='1s'; SET LOCAL max_parallel_workers_per_gather=0;\n"+q+'\nROLLBACK;').strip())
 except Exception as e:errors.append(str(e));return None
def arr(q):return sql("SELECT coalesce(jsonb_agg(x),'[]') FROM ("+q+")x;")
def props():return dict(l.split('=',1) for l in run(['/usr/bin/systemctl','show','la-plata-it-monitor-pilot.service','-p','MainPID,CPUUsageNSec,MemoryCurrent,MemoryPeak,TasksCurrent,CPUQuotaPerSecUSec,MemoryMax,TasksMax,ActiveEnterTimestamp']).strip().splitlines() if '=' in l)
t0=time.monotonic();first=props();root=P('/opt/la-plata-it-monitor-pilot/current');w="c.started_at>='%s' AND c.started_at<'%s'"%(START.isoformat(),END.isoformat());we="e.claimed_at>='%s' AND e.claimed_at<'%s'"%(START.isoformat(),END.isoformat())
inventory=arr("SELECT b.number branch,d.id device,d.enabled device_enabled,b.enabled branch_enabled,d.lifecycle_status,m.interval_seconds,m.check_method,m.next_due_at,m.last_attempt_at,m.last_error_category,c.device_id IS NOT NULL clock_configured,r.enabled recordings_enabled,r.interval_seconds recording_interval,r.mode recording_mode FROM devices d JOIN branches b ON b.id=d.branch_id LEFT JOIN device_monitoring m ON m.device_id=d.id LEFT JOIN device_clock_monitoring c ON c.device_id=d.id LEFT JOIN device_recording_monitoring r ON r.device_id=d.id WHERE d.device_type='dvr' ORDER BY b.number,d.id")
control=arr("SELECT enabled,revision,next_dispatch_at FROM monitoring_control WHERE id=1")
by_type=arr("SELECT c.check_type,count(*) n,avg(c.latency_ms) avg_ms,percentile_cont(.95) WITHIN GROUP(ORDER BY c.latency_ms) p95_ms,percentile_cont(.99) WITHIN GROUP(ORDER BY c.latency_ms) p99_ms,max(c.latency_ms) max_ms,count(*) FILTER(WHERE c.status='error') errors,count(*) FILTER(WHERE c.details->>'category'='timeout') timeouts,avg(CASE WHEN jsonb_typeof(c.details->'attempts')='array' THEN jsonb_array_length(c.details->'attempts') END) logical_attempts_avg FROM checks c WHERE "+w+" AND c.check_type IN('automatic_isapi','automatic_clock','automatic_recordings','automatic_tcp','automatic_icmp') GROUP BY c.check_type")
requests=arr("SELECT e.kind,sum(e.request_count) http_requests,avg(e.request_count) http_avg,max(e.request_count) http_max,count(*) FILTER(WHERE e.real_device_query IS FALSE) skipped FROM monitoring_executions e WHERE "+we+" GROUP BY e.kind")
queue=sql("SELECT jsonb_build_object('pending_now',(SELECT count(*) FROM device_monitoring m JOIN devices d ON d.id=m.device_id JOIN branches b ON b.id=d.branch_id LEFT JOIN device_clock_monitoring c ON c.device_id=d.id LEFT JOIN device_recording_monitoring r ON r.device_id=d.id WHERE d.enabled AND b.enabled AND d.lifecycle_status='active' AND (m.lease_until IS NULL OR m.lease_until<=now()) AND least(m.next_due_at,c.next_due_at,CASE WHEN r.enabled THEN r.next_due_at END)<=now()),'in_flight_now',(SELECT count(*) FROM device_monitoring WHERE lease_until>now()),'expired_now',(SELECT count(*) FROM device_monitoring WHERE claim_token IS NOT NULL AND lease_until<now()))")
concurrency=sql("WITH events AS (SELECT started_at at,1 delta FROM monitoring_executions e WHERE "+we+" AND started_at IS NOT NULL UNION ALL SELECT finished_at at,-1 delta FROM monitoring_executions e WHERE "+we+" AND finished_at IS NOT NULL), grouped AS(SELECT at,sum(delta) d FROM events GROUP BY at), running AS(SELECT sum(d) OVER(ORDER BY at) n FROM grouped) SELECT jsonb_build_object('maximum_execution_overlap',max(n)) FROM running")
audit=arr("SELECT b.number branch,a.created_at,a.interval_seconds,a.enabled,a.details->>'kind' kind FROM monitoring_audit a JOIN branches b ON b.id=a.branch_id WHERE b.number BETWEEN 1 AND 5 AND a.action='device_config' AND a.created_at>='2026-11-16T00:00:00Z' ORDER BY a.created_at DESC LIMIT 30")
observer=P('/var/lib/la-plata-it-monitor-pilot/cache-jsonb-validation');watch={}
safe=['at','status','deadline','samples_general','strikes','revert_required','reason','reverted_at','pending','expired','lateness','clock_gap','checks','timeouts','general_metrics','recording_metrics']
for name in ['WATCH-STATUS.json','WATCH.jsonl']:
 p=observer/name
 if p.exists() and p.stat().st_size<=4*1024*1024:
  try:
   data=[json.loads(l) for l in p.read_text().splitlines() if l.strip()] if name.endswith('jsonl') else [json.loads(p.read_text())]
   watch[name]=[{k:v for k,v in row.items() if k in safe} for row in data[-3:]]
  except Exception:errors.append('watch_read_failed')
proof={'environmentConfigured':False,'validated':False};pid=first.get('MainPID','0')
try:
 env=dict(part.split(b'=',1) for part in P('/proc/'+pid+'/environ').read_bytes().split(b'\0') if b'=' in part);file=env.get(b'GLOBAL_INTERVAL_CAPACITY_FILE',b'').decode();proof['environmentConfigured']=bool(file)
 if file:
  p=P(file);stat=p.lstat();raw=p.read_bytes() if stat.st_size<=16384 else b'';v=json.loads(raw);age=(dt.datetime.now(dt.timezone.utc)-dt.datetime.fromisoformat(v['validated_at'].replace('Z','+00:00'))).total_seconds();safe_path=p.is_absolute() and all(not a.is_symlink() and a.stat().st_uid==0 and not(a.stat().st_mode&0o022) for a in [p,*p.parents]);code_ok=all(v.get('code_sha256',{}).get(f)==hashlib.sha256((root/'backend/src/monitoring'/f).read_bytes()).hexdigest() for f in ['service.js','global-interval.js']);host_ok=v.get('host_sha256')==hashlib.sha256(P('/etc/machine-id').read_bytes()).hexdigest();proof.update({'ageSeconds':age,'rootProtectedPath':safe_path,'codeMatches':code_ok,'hostMatches':host_ok,'passed':v.get('passed'),'intervals':v.get('intervals'),'dvrs':v.get('dvrs'),'durationSeconds':v.get('duration_seconds')});proof['validated']=safe_path and code_ok and host_ok and 0<=age<=86400 and v.get('version')==1 and v.get('passed') is True and v.get('node_major')==24 and v.get('postgres_major')==16 and v.get('dvrs',0)>=65 and 300 in v.get('intervals',[]) and v.get('max_concurrency')==2 and v.get('network_isolated') is True and v.get('max_pending',float('inf'))<=10 and v.get('p95_lateness_seconds',float('inf'))<=30 and v.get('max_lateness_seconds',float('inf'))<=60 and v.get('ending_pending')==0 and v.get('duration_seconds',0)>=3600
except Exception:proof['readError']='receipt_unavailable_or_invalid'
last=props();elapsed=time.monotonic()-t0
out={'readOnly':True,'remoteFilesCreated':0,'dvrRequests':0,'capturedAt':dt.datetime.now(dt.timezone.utc).isoformat(),'windowStart':START.isoformat(),'windowEnd':END.isoformat(),'inventory':inventory,'control':control,'checksByType':by_type,'requestCounts':requests,'queue':queue,'concurrency':concurrency,'pilotAudit':audit,'oldPilotWatch':watch,'nativeCapacityReceipt':proof,'resources':{'first':first,'last':last,'elapsedSeconds':elapsed,'samePID':first.get('MainPID')==last.get('MainPID')},'errors':errors}
raw=gzip.compress(json.dumps(out,separators=(',',':')).encode(),mtime=0);s=base64.b64encode(raw).decode();print('OBS_BEGIN')
for i in range(0,len(s),50):print('OBS_DATA='+s[i:i+50])
print('OBS_SHA256='+hashlib.sha256(raw).hexdigest());print('OBS_END',flush=True)

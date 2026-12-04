"""Read-only audit, executed in RAM. No API/DVR calls or remote files created."""
import pathlib,json,subprocess,datetime as dt,hashlib,base64,gzip,collections,time
P=pathlib.Path; END=dt.datetime.now(dt.timezone.utc); START=END-dt.timedelta(hours=24)
NOW=dt.datetime.now(dt.timezone.utc); CUT=min(NOW,END); errors=[]
def run(a,**kw):
 r=subprocess.run(a,capture_output=True,text=True,timeout=40,**kw)
 if r.returncode:raise RuntimeError('read_failed:'+P(a[0]).name)
 return r.stdout
def sql(q):
 try:
  text=run(['/usr/sbin/runuser','-u','postgres','--','/usr/bin/psql','-XqAt','-v','ON_ERROR_STOP=1','-d','laplata_monitor_pilot'],input="BEGIN READ ONLY; SET LOCAL statement_timeout='15s'; SET LOCAL lock_timeout='1s'; SET LOCAL max_parallel_workers_per_gather=0;\n"+q+'\nROLLBACK;')
  return json.loads(text.strip())
 except Exception as e:errors.append(str(e));return None
def arr(q):return sql("SELECT coalesce(jsonb_agg(x),'[]') FROM ("+q+")x;")
W="e.claimed_at >= '%s' AND e.claimed_at < '%s'"%(START.isoformat(),CUT.isoformat())
jobs=arr("SELECT e.kind,count(*) total,count(*) FILTER(WHERE e.finished_at IS NULL) pending,count(*) FILTER(WHERE e.outcome='abandoned') abandoned,count(*) FILTER(WHERE e.reason='lease_expired') recovered_leases,count(*) FILTER(WHERE e.outcome='error') errors,count(*) FILTER(WHERE e.real_device_query IS TRUE) real_queries,count(*) FILTER(WHERE e.real_device_query IS FALSE) omitted,count(*) FILTER(WHERE e.real_device_query IS NULL) query_unknown,min(e.claimed_at) first_claim,max(e.claimed_at) last_claim,avg(e.scheduler_delay_ms) delay_avg_ms,percentile_cont(.5) WITHIN GROUP(ORDER BY e.scheduler_delay_ms) delay_p50_ms,percentile_cont(.95) WITHIN GROUP(ORDER BY e.scheduler_delay_ms) delay_p95_ms,percentile_cont(.99) WITHIN GROUP(ORDER BY e.scheduler_delay_ms) delay_p99_ms,max(e.scheduler_delay_ms) delay_max_ms,avg(e.duration_ms) execution_avg_ms,percentile_cont(.95) WITHIN GROUP(ORDER BY e.duration_ms) execution_p95_ms,max(e.duration_ms) execution_max_ms,avg(extract(epoch FROM(e.started_at-e.claimed_at))*1000) claim_to_start_avg_ms FROM monitoring_executions e WHERE "+W+" GROUP BY e.kind")
reasons=arr("SELECT e.kind,e.outcome,e.reason,count(*) n FROM monitoring_executions e WHERE "+W+" GROUP BY e.kind,e.outcome,e.reason ORDER BY e.kind,e.outcome,e.reason")
recovery=arr("SELECT e.kind,e.outcome,e.reason,e.check_id IS NOT NULL has_committed_check,count(*) n FROM monitoring_executions e WHERE "+W+" AND (e.reason IN('lease_expired','interrupted','database_unavailable') OR e.outcome IN('abandoned','not_started')) GROUP BY e.kind,e.outcome,e.reason,e.check_id IS NOT NULL")
branch28=arr("SELECT e.claimed_at,e.started_at,e.finished_at,e.outcome,e.reason,e.real_device_query,e.request_count,c.details->>'state' state,c.details->>'authenticated_response' authenticated_response,c.details->>'category' category FROM monitoring_executions e JOIN devices d ON d.id=e.device_id JOIN branches b ON b.id=d.branch_id LEFT JOIN checks c ON c.id=e.check_id AND c.device_id=e.device_id WHERE "+W+" AND b.number=28 AND e.kind='clock' ORDER BY e.claimed_at")
intervals=arr("SELECT b.number branch,d.id device,d.enabled,m.interval_seconds,m.check_method FROM devices d JOIN branches b ON b.id=d.branch_id JOIN device_monitoring m ON m.device_id=d.id WHERE d.device_type='dvr' AND d.lifecycle_status='active' ORDER BY b.number,d.id")
comparisons={}
for label,start,end in [('before',START-dt.timedelta(days=2),CUT-dt.timedelta(days=2)),('after',START,CUT)]:
 cond="c.started_at >= '%s' AND c.started_at < '%s'"%(start.isoformat(),end.isoformat())
 comparisons[label]=arr("SELECT b.number branch,c.device_id,c.check_type,count(*) n,min(c.started_at) first_at,max(c.started_at) last_at,avg(c.latency_ms) latency_avg_ms,percentile_cont(.95) WITHIN GROUP(ORDER BY c.latency_ms) latency_p95_ms,avg(extract(epoch FROM(c.finished_at-c.started_at))*1000) wall_avg_ms,count(*) FILTER(WHERE c.status='error') errors,count(*) FILTER(WHERE c.details->>'category'='timeout') timeouts,count(*) FILTER(WHERE c.details->>'reason'='authentication_cooldown') cooldown,count(*) FILTER(WHERE c.details->>'state'='verified') verified FROM checks c JOIN devices d ON d.id=c.device_id JOIN branches b ON b.id=d.branch_id WHERE "+cond+" AND c.check_type IN('automatic_clock','automatic_isapi','automatic_recordings','automatic_tcp','automatic_icmp') GROUP BY b.number,c.device_id,c.check_type ORDER BY b.number,c.check_type")
cadences=arr("WITH a AS (SELECT c.device_id,c.check_type,c.started_at,extract(epoch FROM(c.started_at-lag(c.started_at) OVER(PARTITION BY c.device_id,c.check_type ORDER BY c.started_at))) gap FROM checks c WHERE c.started_at>='%s' AND c.started_at<'%s' AND c.check_type IN('automatic_clock','automatic_isapi','automatic_recordings','automatic_tcp','automatic_icmp')) SELECT device_id,check_type,count(*) n,avg(gap) gap_avg_s,percentile_cont(.95) WITHIN GROUP(ORDER BY gap) gap_p95_s,max(gap) gap_max_s FROM a GROUP BY device_id,check_type"%(START.isoformat(),CUT.isoformat()))
duplicates=sql("SELECT jsonb_build_object('execution_token_duplicates',(SELECT count(*) FROM (SELECT claim_token FROM monitoring_executions e WHERE "+W+" GROUP BY claim_token HAVING count(*)>1)q),'duplicate_parent_results',(SELECT count(*) FROM (SELECT details->>'monitoring_claim_token' FROM checks WHERE started_at>='%s' AND started_at<'%s' AND details ? 'monitoring_claim_token' AND check_type IN('automatic_clock','automatic_isapi','automatic_recordings','automatic_tcp','automatic_icmp') GROUP BY details->>'monitoring_claim_token' HAVING count(*)>1)q),'expired_now',(SELECT count(*) FROM device_monitoring WHERE claim_token IS NOT NULL AND lease_until<now()),'connections_now',(SELECT count(*) FROM pg_stat_activity WHERE datname=current_database()),'idle_in_transaction_now',(SELECT count(*) FROM pg_stat_activity WHERE datname=current_database() AND state='idle in transaction'),'max_connections',current_setting('max_connections')::int);"%(START.isoformat(),CUT.isoformat()))
root=P('/var/lib/la-plata-it-monitor-pilot');obs=root/'observations/phase1-20261126T210659Z'
samples=[json.loads(l) for l in (obs/'metrics.jsonl').read_text().splitlines() if l.strip()] if (obs/'metrics.jsonl').exists() else []
state=json.loads((obs/'STATE.json').read_text()) if (obs/'STATE.json').exists() else None
units={}
for n in ['la-plata-it-monitor-pilot.service','la-plata-it-monitor-pilot-guard.timer','la-plata-it-monitor-pilot-backup.timer','laplata-phase1-observe-20261126.timer','laplata-phase1-observe-20261126.service']:
 units[n]=dict(l.split('=',1) for l in run(['/usr/bin/systemctl','show',n,'-p','ActiveState,SubState,UnitFileState,Result,NRestarts,MainPID,MemoryCurrent,MemoryPeak,CPUUsageNSec,MemoryMax,TasksCurrent,TasksMax,CPUQuotaPerSecUSec,NextElapseUSecRealtime']).strip().splitlines() if '=' in l)
journals={}
for unit in ['la-plata-it-monitor-pilot.service','la-plata-it-monitor-pilot-guard.service','laplata-phase1-observe-20261126.service','postgresql@16-main.service']:
 text=run(['/usr/bin/journalctl','-u',unit,'--since',START.isoformat(),'--until',CUT.isoformat(),'-o','json','--no-pager'])
 counters=collections.Counter();timestamps=[]
 for l in text.splitlines():
  try:v=json.loads(l)
  except Exception:continue
  msg=v.get('MESSAGE','').lower();counters['entries']+=1
  for k in ['failed','too many','timeout','out of memory','deadlock','connection refused','started','finished']:
   if k in msg:counters[k]+=1
  timestamps.append(int(v['__REALTIME_TIMESTAMP'])/1e6)
 journals[unit]={'counts':dict(counters),'first':min(timestamps) if timestamps else None,'last':max(timestamps) if timestamps else None,'raw_messages_exported':False}
# PostgreSQL writes file logs, not necessarily journal. Export only counters and coverage.
pglogs={}; patterns=['too many clients','remaining connection slots','statement timeout','deadlock detected','could not connect','FATAL:','PANIC:']
for p in P('/var/log/postgresql').glob('postgresql-16-main.log*'):
 if p.suffix=='.gz':continue
 if p.stat().st_size>64*1024**2:errors.append('postgres_log_size_limit:'+p.name);continue
 count=collections.Counter();covered=[]
 for l in p.open(errors='replace'):
  try:t=dt.datetime.strptime(l[:23],'%Y-%m-%d %H:%M:%S.%f').replace(tzinfo=dt.timezone.utc)
  except Exception:continue
  # Cluster log prefix must explicitly say UTC; never assume another timezone.
  if l[24:27]!='UTC':continue
  if START<=t<CUT:
   covered.append(t.isoformat())
   for key in patterns:
    if key in l:count[key]+=1
 pglogs[p.name]={'counts':dict(count),'first':min(covered) if covered else None,'last':max(covered) if covered else None}
code={}
for f in ['backend/src/monitoring/execution-trace.js','backend/src/monitoring/service.js','backend/src/monitoring/global-interval.js','backend/src/adapters/recorders/hikvision/index.js','backend/src/diagnostics/service.js','backend/src/incidents/evaluate.js']:
 p=P('/opt/la-plata-it-monitor-pilot/current')/f
 if p.exists():code[f]=hashlib.sha256(p.read_bytes()).hexdigest()
result={'capturedAt':NOW.isoformat(),'windowStart':START.isoformat(),'windowEnd':END.isoformat(),'observedUntil':CUT.isoformat(),'completeByTime':NOW>=END,'readOnly':True,'remoteFilesCreated':0,'dvrRequests':0,'deployment':json.loads(P('/opt/la-plata-it-monitor-pilot/deployment.json').read_text()),'jobs':jobs,'reasons':reasons,'recoveries':recovery,'branch28':branch28,'intervals':intervals,'matchedChecks':comparisons,'cadences':cadences,'duplicates':duplicates,'observerState':state,'samples':samples,'units':units,'journals':journals,'postgresLogs':pglogs,'codeHashes':code,'hostSnapshot':{'loadavg':P('/proc/loadavg').read_text().split()[:3],'memory':{l.split(':')[0]:l.split(':')[1].strip() for l in P('/proc/meminfo').read_text().splitlines() if l.startswith(('MemTotal:','MemAvailable:','SwapTotal:','SwapFree:'))}},'errors':errors}
# Appended to the read-only audit before JSON serialization. No token is exported.
import ssl,urllib.request,stat
ready={'admin':{},'backup':{}}
def protected(p):
 for f in [p,*p.parents]:
  s=f.lstat()
  if stat.S_ISLNK(s.st_mode) or s.st_uid!=0 or s.st_mode&0o022:raise RuntimeError('unprotected_admin_path')
try:
 op=P('/etc/la-plata-it-monitor-pilot/admin/operator.json');protected(op)
 ca=P('/etc/la-plata-it-monitor-pilot/private/backend-ca.pem');protected(ca)
 token=json.loads(op.read_text())['token'];context=ssl.create_default_context(cafile=str(ca));context.minimum_version=ssl.TLSVersion.TLSv1_2
 opener=urllib.request.build_opener(urllib.request.ProxyHandler({}),urllib.request.HTTPSHandler(context=context))
 def get(url):
  req=urllib.request.Request('https://10.0.111.140:9443'+url,headers={'Authorization':'Bearer '+token,'Accept':'application/json'},method='GET')
  with opener.open(req,timeout=8) as r:
   data=r.read(262145)
   if len(data)>262144:raise RuntimeError('response_limit')
   return json.loads(data),r.headers.get('ETag')
 v,_=get('/api/inventory/access');ready['admin']={'authenticated':v.get('authenticated') is True,'writeEnabled':v.get('write_enabled') is True,'tlsVerified':True,'tokenExported':False}
 ready['targets']=[]
 for device in ['5','11']:
  data,tag=get('/api/monitoring/devices/'+device);m=data['monitoring'];ready['targets'].append({k:m.get(k) for k in ['device_id','branch_number','interval_seconds','check_method','device_enabled','branch_enabled','lifecycle_status','next_due_at']});ready['targets'][-1]['conditionalETagPresent']=bool(tag)
 token=''
except Exception:ready['admin']['error']='readonly_admin_https_verification_failed'
try:
 folder=P('/var/backups/la-plata-it-monitor-pilot');files=[f for f in folder.glob('*.dump.cms') if f.is_file() and not f.is_symlink()]
 latest=max(files,key=lambda p:p.stat().st_mtime);st=latest.stat();h=hashlib.sha256()
 if st.st_size>1024**3:raise RuntimeError('backup_hash_size_limit')
 with latest.open('rb') as f:
  while True:
   block=f.read(1048576)
   if not block:break
   h.update(block)
 fmt=subprocess.run(['/usr/bin/openssl','cms','-cmsout','-inform','DER','-in',str(latest),'-noout'],capture_output=True,timeout=15)
 ready['backup']={'file':latest.name,'bytes':st.st_size,'sha256':h.hexdigest(),'cmsEnvelopeValid':fmt.returncode==0,'ageHours':(NOW.timestamp()-st.st_mtime)/3600,'rootOwned':st.st_uid==0,'otherAccess':bool(st.st_mode&0o007),'restoredDuringThisAudit':False}
 ready['backupUnit']=dict(l.split('=',1) for l in run(['/usr/bin/systemctl','show','la-plata-it-monitor-pilot-backup.service','-p','Result,ExecMainStatus,ExecMainExitTimestamp']).splitlines() if '=' in l)
except Exception:ready['backup']['error']='backup_readonly_verification_failed'
result['pilotReadiness']=ready

b=gzip.compress(json.dumps(result,separators=(',',':')).encode(),mtime=0);s=base64.b64encode(b).decode()
print('OBS_BEGIN')
for i in range(0,len(s),50):print('OBS_DATA='+s[i:i+50])
print('OBS_SHA256='+hashlib.sha256(b).hexdigest());print('OBS_END',flush=True)

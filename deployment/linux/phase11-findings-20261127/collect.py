"""Existing evidence only. Runs in RAM, no remote files, no DVR calls."""
import json,subprocess,datetime as dt,pathlib,hashlib,base64,gzip,re,collections
P=pathlib.Path;S=dt.datetime.fromisoformat('2026-11-26T21:06:59+00:00');E=dt.datetime.fromisoformat('2026-11-27T10:52:58.941067+00:00')
def run(a,**kw):
 r=subprocess.run(a,text=True,capture_output=True,timeout=40,**kw)
 if r.returncode:raise RuntimeError('readonly_read_failed:'+P(a[0]).name)
 return r.stdout
def sql(q):
 out=run(['/usr/sbin/runuser','-u','postgres','--','/usr/bin/psql','-XqAt','-v','ON_ERROR_STOP=1','-d','laplata_monitor_pilot'],input="BEGIN READ ONLY;SET LOCAL statement_timeout='15s';SET LOCAL lock_timeout='1s';SET LOCAL max_parallel_workers_per_gather=0;\nSELECT coalesce(jsonb_agg(x),'[]') FROM ("+q+")x;\nROLLBACK;")
 return json.loads(out.strip())
recordings={}
for label,a,b in [('before',S-dt.timedelta(days=2),E-dt.timedelta(days=2)),('after',S,E)]:
 recordings[label]=sql("SELECT c.id,c.device_id,b.number branch,c.started_at,c.finished_at,c.latency_ms,c.status,c.details->>'category' category,c.details->>'block_reason' block_reason,c.details->>'search_queries' search_queries,c.details->>'request_count' request_count,c.details->'window' search_window,jsonb_build_object('time_basis',c.details->'recording_policy'->>'time_basis','mode',c.details->'recording_policy'->>'mode','gap_minutes',c.details->'recording_policy'->>'gap_minutes') policy,(SELECT jsonb_agg(jsonb_build_object('path',a->>'path','method',a->>'method','channel_number',a->'channel_number','interval_start',a->'interval_start','interval_end',a->'interval_end','position',a->'position','schema_variant',a->'schema_variant','position_tag',a->'position_tag','xml_namespace',a->'xml_namespace','started_at',a->'started_at','finished_at',a->'finished_at','duration_ms',a->'duration_ms','category',a->'category','technical',(SELECT jsonb_object_agg(k,v) FROM jsonb_each(coalesce(a->'technical','{}'))t(k,v) WHERE k IN('reason','http_status','response_received','format','response_bytes','position','expected_total','received_count','declared_count','status','flag','xml_well_formed','search_id_matches')))) FROM jsonb_array_elements(coalesce(c.details->'attempts','[]'))a) attempts,(SELECT jsonb_agg(jsonb_build_object('number',ch->'number','state',ch->'state','category',ch->'category','search_complete',ch->'search_complete','latest_verified',ch->'latest_verified')) FROM jsonb_array_elements(coalesce(c.details->'channels','[]'))ch) channels FROM checks c JOIN devices d ON d.id=c.device_id JOIN branches b ON b.id=d.branch_id WHERE c.started_at>='%s' AND c.started_at<'%s' AND c.check_type='automatic_recordings' ORDER BY b.number,c.started_at"%(a.isoformat(),b.isoformat()))
 overlaps=sql("SELECT a.id recording_id,b.number branch,o.id other_check,o.check_type,o.started_at,o.finished_at FROM checks a JOIN devices d ON d.id=a.device_id JOIN branches b ON b.id=d.branch_id JOIN checks o ON o.device_id=a.device_id AND o.id<>a.id AND o.check_type IN('automatic_clock','automatic_isapi','automatic_recordings','manual_isapi','manual_recordings') AND o.started_at<a.finished_at AND coalesce(o.finished_at,now())>a.started_at WHERE a.started_at>='%s' AND a.started_at<'%s' AND a.check_type='automatic_recordings' ORDER BY a.id,o.id"%(S.isoformat(),E.isoformat()))
timings=sql("SELECT b.number branch,e.check_id,e.kind,e.scheduled_at,e.claimed_at,e.started_at,e.finished_at,e.scheduler_delay_ms,e.duration_ms,e.outcome,e.reason,e.real_device_query,e.request_count,c.started_at check_start FROM monitoring_executions e JOIN devices d ON d.id=e.device_id JOIN branches b ON b.id=d.branch_id LEFT JOIN checks c ON c.id=e.check_id WHERE e.claimed_at>='%s' AND e.claimed_at<'%s' AND e.kind='recordings' ORDER BY b.number,e.claimed_at"%(S.isoformat(),E.isoformat()))
audit=sql("SELECT action,device_id,interval_seconds,details->>'kind' kind,enabled FROM monitoring_audit WHERE device_id IN(SELECT d.id FROM devices d JOIN branches b ON b.id=d.branch_id WHERE b.number IN(8,65)) AND created_at>='%s' AND action='device_config'"%(S.isoformat()))
journal=[]
text=run(['/usr/bin/journalctl','--since','2026-11-27 09:23:00 UTC','--until','2026-11-27 09:27:00 UTC','-o','json','--no-pager'])
for l in text.splitlines():
 v=json.loads(l);msg=v.get('MESSAGE','');unit=v.get('_SYSTEMD_UNIT','');comm=v.get('_COMM','');
 if not any(x in msg.lower() for x in ['postgres','monitor','cron.daily','run-parts','needrestart','unattended','apt-daily','logrotate','restart']):continue
 # Export only whitelisted systemd lifecycle, scheduler path and audit metadata.
 kind='other';safe=None
 if comm=='systemd' and re.match(r'^(Starting |Started |Stopping |Stopped |.*: (Deactivated successfully|Consumed |Failed))',msg):
  kind='systemd_lifecycle';safe=msg if all(x not in msg.lower() for x in ['password','token','authorization']) else None
 elif 'run-parts' in msg and '/etc/cron.daily' in msg:kind='cron_daily'
 elif 'needrestart' in msg.lower():kind='needrestart'
 elif 'restart' in msg.lower() and ('postgres' in msg.lower() or 'monitor' in msg.lower()):kind='restart_request'
 elif 'logrotate' in msg.lower():kind='logrotate'
 if kind=='other' and unit not in ['cron.service','apt-daily-upgrade.service','unattended-upgrades.service','logrotate.service']:continue
 journal.append({'at':dt.datetime.fromtimestamp(int(v['__REALTIME_TIMESTAMP'])/1e6,dt.timezone.utc).isoformat(),'unit':unit,'comm':comm,'pid':v.get('_PID'),'uid':v.get('_UID'),'kind':kind,'message':safe,'mentionsPostgres':'postgres' in msg.lower(),'mentionsMonitor':'monitor' in msg.lower(),'mentionsRunParts':'run-parts' in msg.lower()})
cron=[]
paths=[P('/etc/crontab'),*P('/etc/cron.d').glob('*'),*P('/etc/cron.daily').glob('*')]
for p in paths:
 if not p.is_file() or p.is_symlink() or p.stat().st_size>131072:continue
 body=p.read_text(errors='replace');matches=[]
 for i,line in enumerate(body.splitlines(),1):
  if line.lstrip().startswith('#'):continue
  if any(x in line for x in ['restart','postgres','monitor','cron.daily','run-parts','needrestart']):matches.append({'line':i,'restart':'restart' in line,'postgres':'postgres' in line,'monitor':'monitor' in line,'needrestart':'needrestart' in line,'run_parts':'run-parts' in line,'daily':'cron.daily' in line,'scheduled0625':bool(re.search(r'^\s*25\s+6\s',line))})
 if matches:cron.append({'file':str(p),'sha256':hashlib.sha256(p.read_bytes()).hexdigest(),'matches':matches})
apt=[]
for p in [P('/var/log/apt/history.log'),P('/var/log/dpkg.log')]:
 if not p.exists() or p.stat().st_size>16*1024**2:continue
 body=p.read_text(errors='replace');count=collections.Counter()
 for line in body.splitlines():
  if '2026-11-27' in line or 'postgresql' in line or 'needrestart' in line:
   for key in ['Start-Date: 2026-11-27','End-Date: 2026-11-27','postgresql','needrestart']:
    if key in line:count[key]+=1
 apt.append({'file':str(p),'countsOnly':dict(count)})
R=P('/opt/la-plata-it-monitor-pilot/current');hashes={}
for f in ['backend/src/adapters/recorders/hikvision/recordings.js','backend/src/adapters/recorders/hikvision/transport.js','backend/src/diagnostics/service.js','backend/src/monitoring/service.js']:
 hashes[f]=hashlib.sha256((R/f).read_bytes()).hexdigest()
obs=P('/var/lib/la-plata-it-monitor-pilot/observations/phase1-20261126T210659Z')
samples=(obs/'metrics.jsonl').read_text().splitlines()
out={'at':dt.datetime.now(dt.timezone.utc).isoformat(),'readOnly':True,'remoteFilesCreated':0,'dvrRequests':0,'start':S.isoformat(),'cutoff':E.isoformat(),'recordings':recordings,'overlapsAfter':overlaps,'recordingTimingsAfter':timings,'configurationAudit':audit,'restartJournal':journal,'cronStructure':cron,'aptSummary':apt,'codeHashes':hashes,'observer':{'state':json.loads((obs/'STATE.json').read_text()),'sampleCount':len(samples),'lastSampleAt':json.loads(samples[-1])['at']}}
b=gzip.compress(json.dumps(out,separators=(',',':')).encode(),mtime=0);v=base64.b64encode(b).decode();print('FIND_BEGIN')
for i in range(0,len(v),50):print('FIND_DATA='+v[i:i+50])
print('FIND_SHA256='+hashlib.sha256(b).hexdigest());print('FIND_END',flush=True)

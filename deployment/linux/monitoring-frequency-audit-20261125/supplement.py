"""Read-only supplement: queue snapshots, deployed scheduler and pilot evidence."""
import base64,datetime,gzip,hashlib,json,pathlib,subprocess,time
root=pathlib.Path('/opt/la-plata-it-monitor-pilot');errors=[]
def sql(body):
 p=subprocess.run(['/usr/sbin/runuser','-u','postgres','--','/usr/bin/psql','-XqAt','--set=ON_ERROR_STOP=1','-d','laplata_monitor_pilot'],input="BEGIN READ ONLY;SET LOCAL statement_timeout='10s';SET LOCAL lock_timeout='1s';\n"+body+'\nROLLBACK;',text=True,capture_output=True,timeout=20)
 if p.returncode:raise RuntimeError('read_only_query_failed')
 # PostgreSQL composite JSON arrays can contain line breaks inside one value.
 out=p.stdout.strip();values=[];decoder=json.JSONDecoder()
 while out:
  value,end=decoder.raw_decode(out);values.append(value);out=out[end:].lstrip()
 return values
snapshots=[]
for n in range(3):
 rows=sql("""WITH q AS(SELECT d.id device,b.number branch,m.claimed_kind,m.lease_until,m.last_outcome,m.last_error_category,
 CASE WHEN m.next_due_at='infinity'::timestamptz THEN NULL ELSE extract(epoch FROM now()-m.next_due_at)END general_late_s,
 CASE WHEN c.next_due_at='infinity'::timestamptz THEN NULL ELSE extract(epoch FROM now()-c.next_due_at)END clock_late_s,
 CASE WHEN r.enabled AND r.next_due_at<>'infinity'::timestamptz THEN extract(epoch FROM now()-r.next_due_at)END recording_late_s
 FROM device_monitoring m JOIN devices d ON d.id=m.device_id JOIN branches b ON b.id=d.branch_id LEFT JOIN device_clock_monitoring c ON c.device_id=d.id LEFT JOIN device_recording_monitoring r ON r.device_id=d.id WHERE d.enabled AND b.enabled AND d.lifecycle_status='active')
 SELECT json_build_object('at',now(),'readOnly',current_setting('transaction_read_only'),'leases',(SELECT count(*) FROM device_monitoring WHERE lease_until>now()),'expired',(SELECT count(*) FROM device_monitoring WHERE claim_token IS NOT NULL AND lease_until<=now()),'pending',(SELECT count(*) FROM q WHERE(lease_until IS NULL OR lease_until<=now())AND greatest(general_late_s,clock_late_s,recording_late_s)>0),'max_lateness_seconds',(SELECT greatest(0,coalesce(max(greatest(general_late_s,clock_late_s,recording_late_s)),0)) FROM q WHERE lease_until IS NULL OR lease_until<=now()),'devices',(SELECT json_agg(q) FROM q));""")
 snapshots.extend(rows)
 if n<2:time.sleep(2)
source_files=['backend/src/monitoring/service.js','backend/src/routes/monitoring.js']
sources={f:(root/'current'/f).read_text()for f in source_files}
watch=pathlib.Path('/var/lib/la-plata-it-monitor-pilot/cache-jsonb-validation')
pilot={}
for name in ['WATCH-STATUS.json','PILOT-APPLIED.json']:
 if(watch/name).is_file():
  obj=json.loads((watch/name).read_text());pilot[name]={k:v for k,v in obj.items()if k in['status','at','deadline','samples_general','strikes','result','devices','before','after','reverted','intervals','previous','confirmation','changed']}
# Service code is not configuration; never collect environment files or credentials.
stats=sql("""SELECT json_build_object('table','checks','estimated_live',n_live_tup,'estimated_dead',n_dead_tup,'last_analyze',last_analyze,'last_autoanalyze',last_autoanalyze,'last_autovacuum',last_autovacuum) FROM pg_stat_user_tables WHERE relname='checks';
 SELECT json_build_object('kind','monitoring_changes','at',created_at,'action',action,'device',device_id,'interval',interval_seconds,'enabled',enabled,'detail_kind',details->>'kind','reason',details->>'reason','status',details->>'status','changed_count',details->'changed_count','interval_seconds',details->'interval_seconds') FROM monitoring_audit WHERE created_at>now()-interval '14 days' AND(action='device_config' OR details->>'reason' IS NOT NULL) ORDER BY id DESC LIMIT 500;
 SELECT json_build_object('kind','duplicates','count',count(*)) FROM(SELECT device_id,problem_type,coalesce(channel_id,0) FROM incidents WHERE origin='automatic' AND status<>'resolved' GROUP BY 1,2,3 HAVING count(*)>1)x;
 SELECT json_build_object('kind','service_reference','database_now',now(),'server_version',current_setting('server_version'),'read_only',current_setting('transaction_read_only'));""")
data={'at':datetime.datetime.now(datetime.timezone.utc).isoformat(),'read_only':True,'remote_files_created':0,'dvr_requests':0,'queue':snapshots,'sources':sources,'pilot':pilot,'stats':stats,'errors':errors}
packed=gzip.compress(json.dumps(data,separators=(',',':')).encode());text=base64.b64encode(packed).decode();print('AUDIT_BEGIN=FREQUENCY_20261125',flush=True)
for i in range(0,len(text),100):print('AUDIT_DATA='+text[i:i+100],flush=True)
print('AUDIT_SHA256='+hashlib.sha256(packed).hexdigest(),flush=True);print('AUDIT_END=FREQUENCY_20261125',flush=True)

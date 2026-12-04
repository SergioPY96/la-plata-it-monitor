#!/usr/bin/python3
"""Bounded 24-hour read-only observer. No device requests or database writes."""
import os, sys, pathlib, json, subprocess, datetime, time, configparser, stat
P=pathlib.Path
def utc():return datetime.datetime.now(datetime.timezone.utc)
def save_state(path,value):
 tmp=path.with_name(path.name+'.next')
 fd=os.open(tmp,os.O_WRONLY|os.O_CREAT|os.O_TRUNC|os.O_NOFOLLOW,0o600)
 with os.fdopen(fd,'w') as f:
  json.dump(value,f,indent=2);f.write('\n');f.flush();os.fsync(f.fileno())
 os.replace(tmp,path)
def collect(start):
 q="""SELECT jsonb_build_object('global_enabled',(SELECT enabled FROM monitoring_control WHERE id=1),
 'readonly_identity',jsonb_build_object('role',current_user,'database',current_database(),
 'transaction_read_only',current_setting('transaction_read_only'),
 'superuser',(SELECT rolsuper FROM pg_roles WHERE rolname=current_user),
 'write_tables',(SELECT count(*) FROM pg_class c JOIN pg_namespace n ON n.oid=c.relnamespace
 WHERE n.nspname='public' AND c.relkind IN ('r','p') AND has_table_privilege(current_user,c.oid,'INSERT,UPDATE,DELETE,TRUNCATE'))),
 'jobs',(SELECT coalesce(jsonb_agg(x),'[]') FROM (
 SELECT kind,count(*) total,count(*) FILTER(WHERE finished_at IS NULL) pending,
 count(*) FILTER(WHERE outcome='abandoned') abandoned,
 count(*) FILTER(WHERE reason='lease_expired') expired_leases,
 count(*) FILTER(WHERE outcome='error') errors,
 count(*) FILTER(WHERE real_device_query IS TRUE) real_queries,
 count(*) FILTER(WHERE real_device_query IS FALSE) not_queried,
 percentile_cont(.5) WITHIN GROUP(ORDER BY scheduler_delay_ms) delay_p50_ms,
 percentile_cont(.95) WITHIN GROUP(ORDER BY scheduler_delay_ms) delay_p95_ms,
 percentile_cont(.99) WITHIN GROUP(ORDER BY scheduler_delay_ms) delay_p99_ms,
 max(scheduler_delay_ms) delay_max_ms,
 percentile_cont(.95) WITHIN GROUP(ORDER BY duration_ms) duration_p95_ms
 FROM monitoring_executions WHERE claimed_at BETWEEN :'start'::timestamptz AND :'end'::timestamptz GROUP BY kind) x),
 'connections',(SELECT jsonb_build_object('total',count(*),
 'active',CASE WHEN count(*) FILTER(WHERE state IS NULL)=0 THEN count(*) FILTER(WHERE state='active') ELSE NULL END,
 'idle_in_transaction',CASE WHEN count(*) FILTER(WHERE state IS NULL)=0 THEN count(*) FILTER(WHERE state='idle in transaction') ELSE NULL END,
 'restricted_states',count(*) FILTER(WHERE state IS NULL)) FROM pg_stat_activity WHERE datname=current_database()),
 'configured_due_agendas',(SELECT coalesce(jsonb_agg(q),'[]') FROM (
 SELECT kind,count(*) FILTER(WHERE next_due_at<now()) due,
 greatest(0,max(extract(epoch FROM now()-next_due_at))) oldest_due_seconds FROM (
 SELECT 'diagnostic' kind,m.next_due_at FROM device_monitoring m JOIN devices d ON d.id=m.device_id JOIN branches b ON b.id=d.branch_id
 WHERE d.enabled AND b.enabled AND d.lifecycle_status='active'
 UNION ALL SELECT 'clock',c.next_due_at FROM device_clock_monitoring c JOIN device_monitoring m ON m.device_id=c.device_id
 JOIN devices d ON d.id=c.device_id JOIN branches b ON b.id=d.branch_id WHERE d.enabled AND b.enabled AND d.lifecycle_status='active' AND m.check_method='isapi'
 UNION ALL SELECT 'recordings',r.next_due_at FROM device_recording_monitoring r JOIN devices d ON d.id=r.device_id
 JOIN branches b ON b.id=d.branch_id WHERE r.enabled AND d.enabled AND b.enabled AND d.lifecycle_status='active') a GROUP BY kind)q),
 'expired_current_leases',(SELECT count(*) FROM device_monitoring WHERE claim_token IS NOT NULL AND lease_until<now()),
 'duplicate_check_tokens',(SELECT count(*) FROM (SELECT details->>'monitoring_claim_token' FROM checks
 WHERE started_at BETWEEN :'start'::timestamptz AND :'end'::timestamptz AND details ? 'monitoring_claim_token'
 GROUP BY details->>'monitoring_claim_token' HAVING count(*)>1) q),
 'clock28',(SELECT coalesce(jsonb_agg(q),'[]') FROM (SELECT d.id device_id,c.last_attempt_at,
 c.last_outcome,c.last_valid_observed_at,c.last_http_attempt_at FROM devices d JOIN branches b ON b.id=d.branch_id
 JOIN device_clock_monitoring c ON c.device_id=d.id WHERE b.number=28 AND d.lifecycle_status='active') q),
 'clock28_jobs',(SELECT coalesce(jsonb_agg(q),'[]') FROM (SELECT e.claimed_at,e.started_at,e.finished_at,e.outcome,e.reason,
 e.real_device_query,e.request_count,e.check_id,c.details->>'state' clock_state,c.details->>'category' clock_category
 FROM monitoring_executions e LEFT JOIN checks c ON c.id=e.check_id AND c.device_id=e.device_id JOIN devices d ON d.id=e.device_id
 JOIN branches b ON b.id=d.branch_id WHERE b.number=28 AND e.kind='clock' AND e.claimed_at BETWEEN :'start'::timestamptz AND :'end'::timestamptz
 ORDER BY e.claimed_at DESC LIMIT 12) q))"""
 profile=P('/etc/la-plata-it-monitor-pilot/admin/pg_service.conf')
 for f in [profile,*profile.parents]:
  st=f.lstat()
  if stat.S_ISLNK(st.st_mode) or st.st_uid!=0 or st.st_mode&0o022:raise RuntimeError('unprotected_backup_service_profile')
 parser=configparser.ConfigParser(interpolation=None);parser.read(profile)
 c=parser['lp_monitor_pilot_backup']
 if c['user']!='lp_monitor_pilot_backup' or c['dbname']!='laplata_monitor_pilot' or c['host'] not in ('127.0.0.1','::1','localhost'):
  raise RuntimeError('observation_requires_existing_local_readonly_role')
 env={'PATH':'/usr/sbin:/usr/bin:/sbin:/bin','LANG':'C.UTF-8','PGSERVICEFILE':str(profile),
      'PGOPTIONS':'-c default_transaction_read_only=on -c statement_timeout=10000 -c lock_timeout=1000'}
 end=(datetime.datetime.fromisoformat(start)+datetime.timedelta(hours=24)).isoformat()
 r=subprocess.run(['/usr/lib/postgresql/16/bin/psql','-X','-w','-qAt','-v','ON_ERROR_STOP=1','-v','start='+start,'-v','end='+end,
                   '-d','service=lp_monitor_pilot_backup'],input=q,text=True,capture_output=True,env=env,timeout=15)
 if r.returncode:raise RuntimeError('readonly_observation_query_failed')
 result=json.loads(r.stdout)
 identity=result['readonly_identity']
 if identity!={'role':'lp_monitor_pilot_backup','database':'laplata_monitor_pilot',
               'transaction_read_only':'on','superuser':False,'write_tables':0}:
  raise RuntimeError('observation_readonly_identity_failed')
 return result
def main():
 if len(sys.argv) not in (3,4) or len(sys.argv)==4 and sys.argv[3]!='--once':raise RuntimeError('explicit_observation_path_and_start_required')
 once=len(sys.argv)==4
 directory=P(sys.argv[1]);start=datetime.datetime.fromisoformat(sys.argv[2]);end=start+datetime.timedelta(hours=24)
 if directory.parent!=P('/var/lib/la-plata-it-monitor-pilot/observations') or directory.is_symlink():raise RuntimeError('observation_path_invalid')
 os.umask(0o077)
 log=directory/'metrics.jsonl'
 state=directory/'STATE.json'
 meta={'start':start.isoformat(),'plannedEnd':end.isoformat(),'automatic':True,'cadenceSeconds':900,
       'readOnly':True,'databaseRole':'lp_monitor_pilot_backup','dvrRequests':0,
       'retention':'Preserved for review; no historical records deleted'}
 if state.exists():
  previous=json.loads(state.read_text())
  if any(previous.get(k)!=meta[k] for k in ('start','plannedEnd','readOnly','databaseRole')):raise RuntimeError('observation_identity_changed')
  if previous.get('completed'):return
 else:save_state(state,meta)
 if log.exists() and log.stat().st_size>4*1024**2:raise RuntimeError('observation_output_limit')
 while True:
  item={'at':utc().isoformat()}
  try:item['metrics']=collect(start.isoformat())
  except Exception as error:item['error']=type(error).__name__+':readonly_collection_failed'
  with log.open('a') as f:f.write(json.dumps(item,separators=(',',':'))+'\n');f.flush();os.fsync(f.fileno())
  remaining=(end-utc()).total_seconds()
  if remaining<=0:break
  if once:return
  time.sleep(min(900,remaining))
 meta['closedAt']=utc().isoformat();meta['completed']=True
 save_state(state,meta)
 if once:
  # Only this bounded observation timer is retired. Monitoring is untouched.
  subprocess.run(['/usr/bin/systemctl','disable','--now','laplata-phase1-observe-20261126.timer'],
                 stdout=subprocess.DEVNULL,stderr=subprocess.DEVNULL,timeout=10)
if __name__=='__main__':main()

"""Production preflight: read only, no DVR traffic or secret export."""
import pathlib,os,socket,subprocess,json,hashlib,gzip,base64,datetime
P=pathlib.Path;assert os.getuid()==0 and socket.gethostname()!='monitor-phase11-lab'
ROOT=P('/opt/la-plata-it-monitor-pilot');assert ROOT.is_dir()
def run(args,timeout=20):
 r=subprocess.run(args,capture_output=True,text=True,timeout=timeout,env={'PATH':'/usr/sbin:/usr/bin:/sbin:/bin','LANG':'C.UTF-8','PGOPTIONS':'-c default_transaction_read_only=on -c statement_timeout=10000 -c lock_timeout=1000'})
 if r.returncode:raise RuntimeError('readonly_command_failed:'+P(args[0]).name)
 return r.stdout.strip()
def sql(q):return json.loads(run(['/usr/sbin/runuser','-u','postgres','--','/usr/bin/psql','-X','-qAt','-v','ON_ERROR_STOP=1','-d','laplata_monitor_pilot','-c',q]))
deployment=json.loads((ROOT/'deployment.json').read_text());units={}
for name in ['la-plata-it-monitor-pilot.service','la-plata-it-monitor-pilot-network.service','la-plata-it-monitor-pilot-guard.timer','la-plata-it-monitor-pilot-backup.timer','postgresql@16-main.service']:
 units[name]=dict(line.split('=',1) for line in run(['/usr/bin/systemctl','show',name,'-p','ActiveState,SubState,UnitFileState,NRestarts,MainPID,CPUQuotaPerSecUSec,MemoryMax,TasksMax']).splitlines() if '=' in line)
status=json.loads(P('/run/la-plata-it-monitor-pilot/status.json').read_text())
counts=sql("SELECT jsonb_build_object('database',current_database(),'version',current_setting('server_version'),'checks',(SELECT count(*) FROM checks),'finished_checks',(SELECT count(*) FROM checks WHERE finished_at IS NOT NULL),'incident_events',(SELECT count(*) FROM incident_events),'devices',(SELECT count(*) FROM devices),'dvrs',(SELECT count(*) FROM devices WHERE device_type='dvr'),'channels',(SELECT count(*) FROM dvr_channels),'credentials',(SELECT count(*) FROM device_credentials),'branches',(SELECT count(*) FROM branches),'active_incidents',(SELECT count(*) FROM incidents WHERE status<>'resolved'),'global_enabled',(SELECT enabled FROM monitoring_control WHERE id=1),'unvalidated_constraints',(SELECT count(*) FROM pg_constraint WHERE connamespace='public'::regnamespace AND NOT convalidated))")
ledger=sql("SELECT jsonb_agg(jsonb_build_object('name',name,'checksum',checksum) ORDER BY name) FROM schema_migrations")
branch28=sql("SELECT coalesce(jsonb_agg(jsonb_build_object('id',d.id,'enabled',d.enabled,'branch_enabled',b.enabled,'interval_seconds',m.interval_seconds,'general_due',m.next_due_at,'clock_due',c.next_due_at,'last_clock_attempt',c.last_attempt_at,'last_clock_outcome',c.last_outcome,'last_clock_check',c.last_check_id,'last_valid_observed_at',to_jsonb(c)->'last_valid_observed_at')),'[]') FROM devices d JOIN branches b ON b.id=d.branch_id LEFT JOIN device_monitoring m ON m.device_id=d.id LEFT JOIN device_clock_monitoring c ON c.device_id=d.id WHERE b.number=28 AND d.lifecycle_status='active'")
clock28=sql("SELECT coalesce(jsonb_agg(q ORDER BY id DESC),'[]') FROM (SELECT c.id,c.device_id,c.started_at,c.finished_at,c.status,c.details->>'state' state,c.details->>'category' category,c.details->>'reason' reason,c.details->'real_device_query' real_device_query,c.details->'request_count' request_count,c.details->'authenticated_response' authenticated_response FROM checks c JOIN devices d ON d.id=c.device_id JOIN branches b ON b.id=d.branch_id WHERE b.number=28 AND c.check_type='automatic_clock' ORDER BY c.id DESC LIMIT 12)q")
blockers=[]
if counts['finished_checks']>100000 or counts['incident_events']>100000:blockers.append('exact_package_restore_history_limit_100000_exceeded')
if len(ledger)!=19:blockers.append('source_ledger_not_019')
if status.get('ok') is not True:blockers.append('guardian_not_ok')
for name,u in units.items():
 if u.get('ActiveState')!='active':blockers.append('unit_not_active:'+name)
space=os.statvfs('/');result={'at':datetime.datetime.now(datetime.timezone.utc).isoformat(),'readOnly':True,'productionModified':False,'dvrRequests':0,'deployment':deployment,'units':units,'guardian':{k:status.get(k) for k in ['ok','reasons','warnings','at','ioDevice']},'counts':counts,'ledger':ledger,'branch28':branch28,'recentClock28':clock28,'freeBytes':space.f_bavail*space.f_frsize,'node':run(['/usr/bin/node','--version']),'blockers':blockers}
packed=gzip.compress(json.dumps(result,separators=(',',':')).encode(),mtime=0)
print('PHASE1_PRECHECK_BEGIN',flush=True)
encoded=base64.b64encode(packed).decode()
for i in range(0,len(encoded),100):print('PHASE1_DATA='+encoded[i:i+100],flush=True)
print('PHASE1_SHA256='+hashlib.sha256(packed).hexdigest(),flush=True);print('PHASE1_PRECHECK_END',flush=True)

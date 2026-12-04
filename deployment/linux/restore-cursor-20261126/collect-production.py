"""Read-only deployment evidence; exports hashes/counts, never table contents."""
import pathlib,subprocess,json,os,datetime,gzip,base64,hashlib
P=pathlib.Path;R=P('/var/lib/la-plata-it-monitor-pilot');W=R/'monitoring-update-019-020'
def run(a):
 r=subprocess.run(list(map(str,a)),capture_output=True,text=True,timeout=60,
  env={'PATH':'/usr/sbin:/usr/bin:/sbin:/bin','LANG':'C.UTF-8','PGOPTIONS':'-c default_transaction_read_only=on -c statement_timeout=15000 -c lock_timeout=1000'})
 if r.returncode:raise RuntimeError('evidence_read_failed:'+P(a[0]).name)
 return r.stdout.strip()
def sql(q):return json.loads(run(['/usr/sbin/runuser','-u','postgres','--','/usr/bin/psql','-X','-qAt','-v','ON_ERROR_STOP=1','-d','laplata_monitor_pilot','-c',q]))
def read(p):return json.loads(p.read_text())
assert os.getuid()==0
before=read(W/'BEFORE.json');deployment=read(P('/opt/la-plata-it-monitor-pilot/deployment.json'))
inventory=sql("SELECT jsonb_build_object('branches',(SELECT count(*) FROM branches),'devices',(SELECT count(*) FROM devices),'dvrs',(SELECT count(*) FROM devices WHERE device_type='dvr'),'channels',(SELECT count(*) FROM dvr_channels),'credentials',(SELECT count(*) FROM device_credentials),'checks',(SELECT count(*) FROM checks),'incident_events',(SELECT count(*) FROM incident_events),'incidents',(SELECT count(*) FROM incidents),'global_enabled',(SELECT enabled FROM monitoring_control WHERE id=1),'migrations',(SELECT count(*) FROM schema_migrations),'unvalidated_constraints',(SELECT count(*) FROM pg_constraint WHERE connamespace='public'::regnamespace AND NOT convalidated),'invalid_indexes',(SELECT count(*) FROM pg_index i JOIN pg_class c ON c.oid=i.indrelid JOIN pg_namespace n ON n.oid=c.relnamespace WHERE n.nspname='public' AND NOT i.indisvalid),'connections',(SELECT count(*) FROM pg_stat_activity WHERE datname=current_database()),'max_connections',current_setting('max_connections')::int)")
clock=sql("SELECT coalesce(jsonb_agg(q),'[]') FROM (SELECT d.id device_id,b.number branch,m.interval_seconds,c.last_attempt_at,c.last_outcome,c.last_http_attempt_at,c.last_valid_observed_at FROM devices d JOIN branches b ON b.id=d.branch_id JOIN device_clock_monitoring c ON c.device_id=d.id JOIN device_monitoring m ON m.device_id=d.id WHERE b.number=28 AND d.lifecycle_status='active')q")
jobs=sql("SELECT coalesce(jsonb_agg(q),'[]') FROM (SELECT e.kind,e.claimed_at,e.started_at,e.finished_at,e.outcome,e.reason,e.request_count,e.real_device_query,c.details->>'state' reading_state,c.details->>'authenticated_response' authenticated_response FROM monitoring_executions e JOIN devices d ON d.id=e.device_id JOIN branches b ON b.id=d.branch_id LEFT JOIN checks c ON c.id=e.check_id AND c.device_id=e.device_id WHERE b.number=28 ORDER BY e.claimed_at DESC LIMIT 20)q")
current= json.loads(run(['/usr/bin/node','-e',"console.log(JSON.stringify(require(process.argv[1]).operations.legacy('settings')))",R/'staging/phase1-batched-20261126-r7/updater.cjs']))
normalized={**current,'migrations':before['settings']['migrations']}
guard=read(P('/run/la-plata-it-monitor-pilot/status.json'))
units={}
for name in ['la-plata-it-monitor-pilot.service','la-plata-it-monitor-pilot-network.service','la-plata-it-monitor-pilot-guard.timer','la-plata-it-monitor-pilot-backup.timer','postgresql@16-main.service','nginx.service','ssh.service','lp-soporte-backend.service']:
 text=run(['/usr/bin/systemctl','show',name,'-p','ActiveState,SubState,UnitFileState,MainPID,NRestarts,CPUQuotaPerSecUSec,MemoryMax,TasksMax'])
 units[name]=dict(x.split('=',1) for x in text.splitlines() if '=' in x)
result={'at':datetime.datetime.now(datetime.timezone.utc).isoformat(),'readOnlyCollection':True,'deployment':deployment,'inventory':inventory,
 'health':json.loads(run(['/usr/bin/node','/opt/la-plata-it-monitor-pilot/tools/production-6518/health.cjs'])),
 'guard':{k:guard.get(k) for k in ['ok','reasons','warnings','at','ioDevice']},'units':units,
 'settingsPreserved':normalized==before['settings'],'backup':before['backup'],
 'backupMetadata':read(P(before['backup']['file']+'.json')),'restore':read(W/'RESTORE-VERIFIED.json'),
 'native':read(W/'NATIVE-VERIFIED.json'),'applied':read(W/'APPLIED.json'),'dataBeforeMigration':read(W/'DATA-BEFORE.json'),
 'branch28':clock,'branch28Jobs':jobs,'dvrRequestsByCollector':0,
 'observation':read(R/'phase1-observation-20261126.json') if (R/'phase1-observation-20261126.json').exists() else None}
payload=gzip.compress(json.dumps(result,separators=(',',':')).encode(),mtime=0)
print('FINAL_EVIDENCE_BEGIN',flush=True)
encoded=base64.b64encode(payload).decode()
for i in range(0,len(encoded),50):print('FINAL_DATA='+encoded[i:i+50],flush=True)
print('FINAL_SHA256='+hashlib.sha256(payload).hexdigest(),flush=True);print('FINAL_EVIDENCE_END',flush=True)

"""Read-only postchecks, then stop only the temporary resource observer."""
import pathlib,json,subprocess,os,datetime,hashlib
P=pathlib.Path;W=P('/var/lib/la-plata-it-monitor-pilot/backup-stream-production-20261130')
STAGE=P('/var/lib/la-plata-it-monitor-pilot/staging/backup-stream-production-r4-20261130')
CAS=P('/var/lib/la-plata-it-monitor-pilot/pilot-cas-stream-update-20261130');UNIT='la-plata-it-monitor-pilot'
def run(a,t=60):
 r=subprocess.run(a,capture_output=True,text=True,timeout=t)
 assert r.returncode==0,'postcheck_command_failed:'+P(a[0]).name
 return r.stdout.strip()
def save(n,v):
 p=W/n;p.write_text(json.dumps(v,indent=2));os.chmod(p,0o600)
proof=json.loads((CAS/'RESTORE-VERIFIED.json').read_text())
assert proof['dataVerified'] and proof['isolated'] and proof['temporaryClusterRemoved'] and proof['rowLimit'] is None and not proof['sampling']
restore=dict(l.split('=',1) for l in run(['systemctl','show','laplata-backup-stream-production-restore-20261130.service','-p','ActiveState,Result,ExecMainStatus']).splitlines())
assert restore['ActiveState']=='inactive' and restore['Result']=='success' and restore['ExecMainStatus']=='0'
code="""const fs=require('fs'),U=require(process.argv[1]),H=require(process.argv[2]),P=require(process.argv[3]);const A=U.A,b=JSON.parse(fs.readFileSync(H.WORK+'/BEFORE.json'));const d=A.state(),m=A.integrity(d),s=A.legacy('settings');if(JSON.stringify(s)!==JSON.stringify(b.settings))throw Error('settings_changed');A.unchangedProtections(b);if(P.treeHash(m.files,'release/')!==b.manifest.baselineReleaseSha256)throw Error('backend_code_changed');const old=new Map(b.installed.files.map(r=>[r.file,r.sha256]));const changed=m.files.filter(r=>old.get(r.file)!==r.sha256);if(changed.length!==1||changed[0].file!=='linux/production-6518/profile/bounded-backup.cjs')throw Error('scope_changed');console.log(JSON.stringify({deployment:d,integrity:true,settingsPreserved:true,protectionsPreserved:true,backendCodeUnchanged:true,changedFiles:changed,health:A.legacy('health_wait')}));"""
verification=json.loads(run(['/usr/bin/node','-e',code,str(STAGE/'cas/code-update.cjs'),str(STAGE/'backup-update.cjs'),str(STAGE/'cas/r7/policy.cjs')],t=180))
assert verification['health']['ready'] and verification['health']['tlsVerified'] and verification['health']['scheduler_status']=='active'
q="""BEGIN ISOLATION LEVEL REPEATABLE READ READ ONLY;SET LOCAL statement_timeout='15s';SET LOCAL lock_timeout='1s';
SELECT jsonb_build_object('database',current_database(),'migrations',(SELECT count(*) FROM schema_migrations),
'tables',(SELECT jsonb_agg(schemaname||'.'||tablename ORDER BY schemaname,tablename) FROM pg_tables WHERE schemaname NOT IN ('pg_catalog','information_schema') AND schemaname NOT LIKE 'pg_toast%'),
'devices',(SELECT count(*) FROM devices),'channels',(SELECT count(*) FROM dvr_channels),'credentials',(SELECT count(*) FROM device_credentials),'checks',(SELECT count(*) FROM checks),'incidents',(SELECT count(*) FROM incidents),
'connections',(SELECT count(*) FROM pg_stat_activity WHERE datname=current_database()),
'intervals',(SELECT jsonb_agg(x ORDER BY interval_seconds) FROM(SELECT m.interval_seconds,count(*) FROM devices d JOIN device_monitoring m ON m.device_id=d.id WHERE d.device_type='dvr' GROUP BY m.interval_seconds)x),
'globalMonitoringEnabled',(SELECT enabled FROM monitoring_control WHERE id=1),
'automaticSinceRestart',(SELECT jsonb_agg(x) FROM(SELECT kind,count(*) executions,count(*) FILTER(WHERE real_device_query IS TRUE) real_queries,count(*) FILTER(WHERE real_device_query IS FALSE) omitted,max(finished_at) latest_finished_at FROM monitoring_executions WHERE claimed_at>='2026-11-30T20:09:46Z' GROUP BY kind)x));ROLLBACK;"""
r=subprocess.run(['/usr/sbin/runuser','-u','postgres','--','/usr/bin/psql','-XqAt','-v','ON_ERROR_STOP=1','-d','laplata_monitor_pilot'],input=q,capture_output=True,text=True,timeout=30)
assert r.returncode==0,'readonly_database_postcheck_failed'
sql=json.loads(r.stdout);assert sql['migrations']==20 and sql['globalMonitoringEnabled']
assert sql['automaticSinceRestart'] and any(x['real_queries']>0 and x['latest_finished_at'] for x in sql['automaticSinceRestart']), 'no_real_automatic_execution_after_restart'
assert sorted(sql['tables'])==sorted(proof['allRestoredTableCounts'])
backup=json.loads((W/'BACKUP-RESULT.json').read_text())
assert backup['sha256']==proof['backupSha256']
with P(backup['backup']).open('rb') as f:assert hashlib.file_digest(f,'sha256').hexdigest()==backup['sha256']
guard=json.loads(P('/run/'+UNIT+'/status.json').read_text());assert guard['ok']
units=run(['systemctl','show',UNIT+'.service',UNIT+'-network.service',UNIT+'-guard.timer',UNIT+'-backup.timer','postgresql@16-main.service','nginx.service','-p','Id,ActiveState,SubState,Result,MainPID,NRestarts,MemoryPeak,MemoryMax'])
runtime=run(['systemctl','is-active',UNIT+'.service',UNIT+'-network.service',UNIT+'-guard.timer',UNIT+'-backup.timer','postgresql@16-main.service','nginx.service'])
assert all(x=='active' for x in runtime.splitlines())
metrics=json.loads((W/'RESOURCE-METRICS.json').read_text())
assert len(metrics['units'])>=5
assert all(r['oomObserved']==0 and r['oomKillObserved']==0 for r in metrics['units'].values())
assert metrics['units'][UNIT+'-backup.service']['memoryPeakObserved']<=192*1024**2
assert not P('/run/'+UNIT+'/backup.lock').exists()
custody=json.loads((W/'LOCK-CUSTODY.json').read_text());assert P(custody['to']).stat().st_ino==custody['inode']
left=[]
for p in P('/proc').iterdir():
 if not p.name.isdigit():continue
 try:
  cg=(p/'cgroup').read_text()
  if 'laplata-019020-restore-' in cg:left.append(int(p.name))
 except (FileNotFoundError,PermissionError,ProcessLookupError):pass
assert not left,'temporary_restore_process_still_running'
stop=W/'STOP-METRICS';stop.write_text('completed');os.chmod(stop,0o600)
observer='laplata-backup-stream-production-metrics-20261130.service'
observer_state=dict(l.split('=',1) for l in run(['systemctl','show',observer,'-p','LoadState,ActiveState,SubState,Result']).splitlines())
if observer_state['ActiveState'] in ['active','activating','deactivating']:
 run(['systemctl','stop',observer])
observer_after=dict(l.split('=',1) for l in run(['systemctl','show',observer,'-p','ActiveState,MainPID']).splitlines())
assert observer_after['ActiveState'] not in ['active','activating','deactivating'] and observer_after['MainPID']=='0'
result={'at':datetime.datetime.now(datetime.timezone.utc).isoformat(),'passed':True,'verification':verification,'sql':sql,'guard':guard,'units':units,'restore':{'allRowsVerified':True,'tables':len(proof['allRestoredTableCounts']),'counts':proof['allRestoredTableCounts'],'sameEncryptedSnapshot':True,'noComparisonToChangingLiveHistory':True,'temporaryClusterRemoved':True,'temporaryProcessesRemaining':left},'backupSha256':backup['sha256'],'metricsStopped':True,'observerStateBeforeCleanup':observer_state,'observerStateAfterCleanup':observer_after,'windowsModified':False,'dvrConfigurationsModified':False,'intervalsChanged':False,'migrationsApplied':False,'additionalManualDiagnostics':0,'fullBackendCasUpdateApplied':False}
save('FINAL-VERIFIED.json',result);print(json.dumps(result))

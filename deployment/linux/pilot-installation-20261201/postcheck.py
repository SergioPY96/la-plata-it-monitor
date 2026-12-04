"""Verify the real CAS API and an installed, deliberately inactive observer."""
import pathlib,json,subprocess,os,datetime,re,hashlib,time
P=pathlib.Path;W=P('/var/lib/la-plata-it-monitor-pilot/pilot-installation-20261201')
S=P('/var/lib/la-plata-it-monitor-pilot/staging/backup-stream-production-r4-20261130');O=P('/opt/la-plata-it-monitor-pilot/observer-0103');C=P('/etc/la-plata-it-monitor-pilot/observer-0103');D=P('/var/lib/la-plata-it-monitor-pilot/observer-0103');UNIT='la-plata-monitor-pilot-0103-observer'
def run(a,t=60):
 r=subprocess.run(a,capture_output=True,text=True,timeout=t);assert r.returncode==0,'postcheck_failed:'+P(a[0]).name;return r.stdout.strip()
def state(u,fields):return dict(x.split('=',1) for x in run(['systemctl','show',u,'-p',fields]).splitlines())
def save(n,v):
 p=W/n;p.write_text(json.dumps(v,indent=2));os.chmod(p,0o600)
api=json.loads((W/'API-CHECK.json').read_text());assert api['passed'] and api['intervalChanges']==0 and api['successfulMutationRequests']==0
code="""const fs=require('fs'),U=require(process.argv[1]),P=require(process.argv[2]);const m=U.packageCheck('5d61c9af3d7cf7ffc35359df4e95cec51ac189dd49b9607f0217f2b9a81c3ddc'),b=JSON.parse(fs.readFileSync(U.WORK+'/BEFORE.json')),d=U.A.state(),installed=U.A.integrity(d);const health=U.A.verifyAfter(b);if(d.stage!=='6.5.42-pilot-cas'||d.sourcePackageManifestSha256!==b.packageManifestSha256||d.toolingHash!=='eecbb6d4a9c02556729915bc5065f972a5b5914ccf99062b0e56090c6e7b1840'||P.treeHash(installed.files,'release/')!==P.treeHash(m.files,'release/'))throw Error('installed_payload_mismatch');console.log(JSON.stringify({integrity:true,configurationPreserved:true,protectionsPreserved:true,health,deployment:d}));"""
verified=json.loads(run(['/usr/bin/node','-e',code,str(S/'cas/code-update.cjs'),str(S/'cas/r7/policy.cjs')],t=180))
plan=json.loads((C/'PLAN.json').read_text());approval=json.loads((C/'APPROVAL.json').read_text());phase=json.loads((D/'STATE.json').read_text())
assert plan['expectedRelease']==verified['deployment']['id'] and plan['activationAuthorized'] is False
assert approval['approved'] is False and approval['validUntil'] is None and phase['phase']=='prepared' and not phase['pilotActivated']
assert not (C/'ACTIVATED.json').exists()
assert state(UNIT+'.timer','ActiveState')['ActiveState']=='inactive'
enabled=subprocess.run(['systemctl','is-enabled',UNIT+'.timer'],capture_output=True,text=True,timeout=15)
assert enabled.stdout.strip()=='disabled'
# A start with the required marker absent must skip ExecStart, not activate anything.
run(['systemctl','start',UNIT+'.service'])
service=state(UNIT+'.service','ActiveState,SubState,MainPID,ConditionResult,ExecMainStartTimestamp,Result')
assert service['ActiveState']=='inactive' and service['MainPID']=='0' and service['ConditionResult']=='no' and not service['ExecMainStartTimestamp']
once=json.loads(run(['/usr/bin/node',str(O/'runner.cjs'),'--once']));assert once['requests']==0 and once['pilotActivated'] is False
check=json.loads(run(['/usr/bin/node',str(O/'runner.cjs'),'--check']));assert check['checked'] and check['writeRequests']==0 and check['pilotActivated'] is False
resource=json.loads((D/'RESOURCE.json').read_text());warm=json.loads((W/'RESOURCE-WARMUP.json').read_text())['resource']
elapsed=(resource['at']-warm['at'])/1000
cpu=(resource['usage']-warm['usage'])/(elapsed*1000000) if elapsed>0 and resource['usage']>=warm['usage'] else None
probes=json.loads((W/'API-PROBE-INTENT.json').read_text());keys=[v for pair in probes['keys'].values() for v in pair.values()]
assert len(keys)==4 and all(re.fullmatch('[a-f0-9-]{36}',v) for v in keys)
ids=','.join("'"+v+"'" for v in keys)
q="""BEGIN ISOLATION LEVEL REPEATABLE READ READ ONLY;SET LOCAL statement_timeout='15s';SET LOCAL lock_timeout='1s';SET LOCAL max_parallel_workers_per_gather=0;
SELECT jsonb_build_object('database',current_database(),'migrations',(SELECT count(*) FROM schema_migrations),'dvr',(SELECT count(*) FROM devices WHERE device_type='dvr'),'channels',(SELECT count(*) FROM dvr_channels),'branches',(SELECT count(*) FROM branches),'credentials',(SELECT count(*) FROM device_credentials),'checks',(SELECT count(*) FROM checks),'incidents',(SELECT count(*) FROM incidents),
'rejectedProbeAuditWrites',(SELECT count(*) FROM monitoring_audit WHERE details->'conditional_operation'->>'id'=ANY(ARRAY[%s]::text[])),
'intervals',(SELECT jsonb_agg(x ORDER BY interval_seconds) FROM(SELECT m.interval_seconds,count(*) FROM devices d JOIN device_monitoring m ON d.id=m.device_id WHERE d.device_type='dvr' GROUP BY interval_seconds)x),
'globalMonitoringEnabled',(SELECT enabled FROM monitoring_control WHERE id=1),
'jobsSinceInstall',(SELECT jsonb_agg(x) FROM(SELECT kind,count(*) executions,count(*) FILTER(WHERE real_device_query) real_queries,max(finished_at) last_finished_at FROM monitoring_executions WHERE claimed_at>='2026-12-01T11:43:52Z' GROUP BY kind)x));ROLLBACK;"""%ids
r=subprocess.run(['/usr/sbin/runuser','-u','postgres','--','/usr/bin/psql','-XqAt','-v','ON_ERROR_STOP=1','-d','laplata_monitor_pilot'],input=q,capture_output=True,text=True,timeout=30)
assert r.returncode==0,'readonly_sql_postcheck_failed'
sql=json.loads(r.stdout);assert sql['migrations']==20 and sql['dvr']==63 and sql['channels']==304 and sql['branches']==65 and sql['credentials']==63 and sql['rejectedProbeAuditWrites']==0 and sql['globalMonitoringEnabled']
assert sql['jobsSinceInstall'] and any(x['real_queries']>0 and x['last_finished_at'] for x in sql['jobsSinceInstall'])
# The installed check already validates its SQL reader identity; baseline is the same reader's consistent 24h sample.
baseline=json.loads((D/'BASELINE.json').read_text());guard=json.loads(P('/run/la-plata-it-monitor-pilot/status.json').read_text());assert guard['ok']
manifest=json.loads((O/'MANIFEST.json').read_text())
for row in manifest['files']:
 assert hashlib.file_digest((O/row['file']).open('rb'),'sha256').hexdigest()==row['sha256']
for suffix,name in [('.service','observer.service'),('.timer','observer.timer')]:
 installed=P('/etc/systemd/system')/(UNIT+suffix)
 assert installed.read_text()==(O/name).read_text().replace('@IO_DEVICE@','/dev/block/'+guard['ioDevice'])
 assert installed.stat().st_uid==0 and not installed.stat().st_mode&0o022
assert state('la-plata-it-monitor-pilot.service','ActiveState')['ActiveState']=='active'
for target in plan['targets']:
 assert target['expectedIntervalSeconds']==900 and target['reference']['checks']>=20
result={'at':datetime.datetime.now(datetime.timezone.utc).isoformat(),'passed':True,'installed':verified,'api':api,'sql':sql,'observer':{'version':manifest['version'],'phase':phase['phase'],'service':service,'timerActive':False,'timerEnabled':False,'activationAuthorized':False,'activationMarkerPresent':False,'preparedRequests':once['requests'],'readonlyCheck':check,'expectedRelease':plan['expectedRelease'],'targets':plan['targets'],'thresholds':plan['thresholds'],'planHash':hashlib.file_digest((C/'PLAN.json').open('rb'),'sha256').hexdigest(),'cpuSampleSeconds':elapsed,'cpuFractionOfCore':cpu,'baseline':baseline,'notifications':'local durable OPERATOR-REQUIRED.json and journal; no external delivery'},'guard':{'ok':guard['ok'],'at':guard['at']},'pilotActivated':False,'observationWindowStarted':False,'intervalsChanged':False,'migrationsApplied':False,'windowsUpdated':False,'manualDiagnostics':0}
save('POSTCHECK.json',result);print(json.dumps(result))

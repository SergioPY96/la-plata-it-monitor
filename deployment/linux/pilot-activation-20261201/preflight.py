"""Live read-only gates; preserve the prepared state and all 64 configurations."""
import pathlib,json,subprocess,datetime,hashlib,os,stat
P=pathlib.Path;ROOT=P('/opt/la-plata-it-monitor-pilot');O=ROOT/'observer-0103';C=P('/etc/la-plata-it-monitor-pilot/observer-0103');D=P('/var/lib/la-plata-it-monitor-pilot/observer-0103');W=P('/var/lib/la-plata-it-monitor-pilot/pilot-activation-20261201')
def run(a,t=60):
 r=subprocess.run(a,capture_output=True,text=True,timeout=t);assert r.returncode==0,'gate_failed:'+P(a[0]).name;return r.stdout.strip()
def secure(p):
 for q in [p,*p.parents]:
  s=q.lstat();assert s.st_uid==0 and not stat.S_ISLNK(s.st_mode) and not s.st_mode&0o022
assert os.getuid()==0 and not W.exists();secure(W.parent);W.mkdir(mode=0o700)
plan=json.loads((C/'PLAN.json').read_text());state=json.loads((D/'STATE.json').read_text());approval=json.loads((C/'APPROVAL.json').read_text());dep=json.loads((ROOT/'deployment.json').read_text())
assert dep['id']==plan['expectedRelease']=='20261201T114325Z-99deeb1d' and dep['stage']=='6.5.42-pilot-cas'
assert state['phase']=='prepared' and not state['pilotActivated'] and not approval['approved'] and not (C/'ACTIVATED.json').exists()
run(['/usr/bin/node','-e','require(process.argv[1]).verifyDeployment()',str(ROOT/'tools/production-6518/authorization.cjs')])
check=json.loads(run(['/usr/bin/node',str(O/'runner.cjs'),'--check']));assert check['checked'] and check['writeRequests']==0
cmd=run(['/usr/bin/node','-e','process.stdout.write(require(process.argv[1]).query(Date.now()-300000,Date.now()))',str(O/'ops.cjs')])
r=subprocess.run(['/usr/bin/psql','-XqAt','-w','-v','ON_ERROR_STOP=1'],input=cmd,capture_output=True,text=True,timeout=20,env={'PATH':'/usr/bin:/bin','LANG':'C.UTF-8','PGSERVICEFILE':'/etc/la-plata-it-monitor-pilot/admin/pg_service.conf','PGSERVICE':'lp_monitor_pilot_backup'})
assert r.returncode==0;raw=json.loads(r.stdout);assert raw['identity']['readonly']=='on' and raw['identity']['role']=='lp_monitor_pilot_backup' and not raw['identity']['superuser']
actual={str(x['id']):x for x in raw['configuration']};baseline={str(x['id']):x for x in plan['configuration']}
keys=['number','device_type','enabled','branch_enabled','lifecycle_status','interval_seconds','check_method','recording_enabled','recording_interval','clock']
assert actual.keys()==baseline.keys()
for id,row in actual.items():
 for k in keys:assert row[k]==baseline[id][k],'configuration_changed:'+id+':'+k
assert actual['5']['number']==1 and actual['11']['number']==3 and actual['5']['interval_seconds']==actual['11']['interval_seconds']==900
g=json.loads(P('/run/la-plata-it-monitor-pilot/status.json').read_text());assert g['ok'] and (datetime.datetime.now(datetime.timezone.utc)-datetime.datetime.fromisoformat(g['at'].replace('Z','+00:00'))).total_seconds()<240
t=plan['thresholds'];assert raw['schedulerP95Ms'] is not None and raw['schedulerP95Ms']<=t['maxSchedulerP95Ms'] and raw['schedulerMaxMs']<=t['maxSchedulerMs']
assert raw['pending']<=t['maxPending'] and raw['connections']<=t['maxConnections'] and raw['duplicateResults']==raw['unrecoveredExpiredLeases']==0 and raw['clockGapMaxSeconds']<=450
latest=max(P('/var/backups/la-plata-it-monitor-pilot').glob('*.dump.cms'),key=lambda p:p.stat().st_mtime);secure(latest)
assert not latest.stat().st_mode&0o077 and datetime.datetime.now().timestamp()-latest.stat().st_mtime<86400
with latest.open('rb') as f:sha=hashlib.file_digest(f,'sha256').hexdigest()
assert sha==json.loads(P(str(latest)+'.json').read_text())['sha256']
v={'at':datetime.datetime.now(datetime.timezone.utc).isoformat(),'passed':True,'release':dep['id'],'observerReadOnlyCheck':check,'configuration':raw['configuration'],'metrics':{k:x for k,x in raw.items() if k not in ['configuration','devices']},'targets':raw['devices'],'backup':{'file':str(latest),'bytes':latest.stat().st_size,'sha256':sha,'metadataMatched':True},'guard':{'ok':g['ok'],'at':g['at']},'authorizedScope':'User authorized 24h general diagnosis pilot for IDs 5/11 only; exact prior intervals preserved for rollback','activationNotStarted':True}
p=W/'PREFLIGHT.json';p.write_text(json.dumps(v,indent=2));os.chmod(p,0o600);print(json.dumps(v))

"""Install only the monitor's independent observer, stopped and disabled."""
import pathlib,os,stat,json,subprocess,hashlib,zipfile,re,socket,datetime
P=pathlib.Path; LAB=__LAB__; SOURCE=P('__ARCHIVE__'); EXPECTED='bada4ba9bd913edcb645dfe545f24765e709e37122cf00a98a8cc77c9e8e027c'
R=P('/opt/la-plata-it-monitor-pilot');CODE=R/'observer-0103';CONF=P('/etc/la-plata-it-monitor-pilot/observer-0103');DATA=P('/var/lib/la-plata-it-monitor-pilot/observer-0103');UNIT='la-plata-monitor-pilot-0103-observer'
def secure(p):
 for f in [p,*p.parents]:
  s=f.lstat();assert not stat.S_ISLNK(s.st_mode) and s.st_uid==0 and not s.st_mode&0o022,'unprotected_path'
def run(a,stdin=None):
 r=subprocess.run(a,input=stdin,capture_output=True,text=True,timeout=40)
 if r.returncode:raise RuntimeError('observer_dependency_failed:'+P(a[0]).name+':'+r.stderr[:300])
 return r.stdout.strip()
def sha(p):
 with p.open('rb') as f:return hashlib.file_digest(f,'sha256').hexdigest()
def write(p,v,mode=0o600):
 fd=os.open(p,os.O_WRONLY|os.O_CREAT|os.O_EXCL,mode)
 with os.fdopen(fd,'w') as f:f.write(v if isinstance(v,str) else json.dumps(v,indent=2));f.flush();os.fsync(f.fileno())
def readonly(q):
 r=subprocess.run(['/usr/bin/psql','-XqAt','-w','-v','ON_ERROR_STOP=1'],input=q,capture_output=True,text=True,timeout=20,env={'PATH':'/usr/bin:/bin','LANG':'C.UTF-8','PGSERVICEFILE':'/etc/la-plata-it-monitor-pilot/admin/pg_service.conf','PGSERVICE':'lp_monitor_pilot_backup'})
 assert r.returncode==0,'readonly_collector_unavailable';return json.loads(r.stdout.strip())
assert os.getuid()==0
if LAB:assert socket.gethostname()=='monitor-phase11-lab'
dep=json.loads((R/'deployment.json').read_text())
if not LAB:assert dep['stage']=='6.5.42-pilot-cas' and dep['schemaHash']=='a8c18e241347d2d2bd484d58440bb108b003feb5b082472dbf0c2c2ae262b7e0','CAS_backend_required'
secure(SOURCE);assert sha(SOURCE)==EXPECTED and not CODE.exists() and not CONF.exists() and not DATA.exists(),'new_verified_installation_required'
for p in [CODE,CONF,DATA]:secure(p.parent);p.mkdir(mode=0o700)
with zipfile.ZipFile(SOURCE) as z:
 for item in z.infolist():assert re.fullmatch(r'[A-Za-z0-9_.-]+',item.filename) and not stat.S_ISLNK(item.external_attr>>16),'observer_zip_path'
 z.extractall(CODE)
for p in CODE.iterdir():os.chmod(p,0o444)
m=json.loads((CODE/'MANIFEST.json').read_text());assert m['nativeTests']==60 and not m['activationApproved']
for row in m['files']:assert sha(CODE/row['file'])==row['sha256'],'observer_file_checksum'
plan=json.loads((CODE/'PLAN.json').read_text());plan.update({'expectedRelease':dep['id'],'expectedStage':dep['stage'],'activationAuthorized':False,'database':'laplata_monitor_pilot'})
if LAB:plan['configuration']=[]
else:
 now=datetime.datetime.now(datetime.timezone.utc);a=(now-datetime.timedelta(days=1)).isoformat();z=now.isoformat()
 q=run(['/usr/bin/node','-e',"process.stdout.write(require(process.argv[1]).query(Date.now()-86400000,Date.now()))",str(CODE/'ops.cjs')]);raw=readonly(q)
 assert raw['identity']['readonly']=='on' and raw['identity']['role']=='lp_monitor_pilot_backup' and not raw['identity']['superuser'],'readonly_identity'
 plan['configuration']=raw['configuration'];rows={str(x['id']):x for x in raw['configuration']}
 for id,branch in [('5',1),('11',3)]:assert rows[id]['number']==branch and rows[id]['interval_seconds']==900 and rows[id]['check_method']=='isapi','pilot_scope_or_interval_changed'
 baseline=readonly("BEGIN READ ONLY; SET LOCAL statement_timeout='10s'; SELECT jsonb_agg(x) FROM (SELECT device_id::text id,count(*) n,percentile_cont(.95) WITHIN GROUP(ORDER BY latency_ms) p95,count(*) FILTER(WHERE details->>'category'='timeout') timeouts FROM checks WHERE device_id IN(5,11) AND check_type='automatic_isapi' AND started_at>='%s' AND started_at<'%s' AND finished_at IS NOT NULL GROUP BY device_id)x; ROLLBACK;"%(a,z))
 refs={x['id']:x for x in baseline}
 for t in plan['targets']:
  b=refs[t['deviceId']];assert b['n']>=20 and b['p95'] is not None and b['p95']>0,'insufficient_baseline'
  t['reference']={'checks':b['n'],'p95Ms':b['p95'],'timeouts':b['timeouts'],'windowStart':a,'windowEnd':z}
 write(DATA/'BASELINE.json',{'at':z,'devices':baseline,'configuration':raw['configuration'],'executionP95Ms':raw['executionP95Ms'],'schedulerP95Ms':raw['schedulerP95Ms'],'connections':raw['connections']})
write(CONF/'PLAN.json',plan);write(CONF/'APPROVAL.json',{'approved':False,'release':dep['id'],'durationSeconds':86400,'targets':['5','11'],'reference':'PENDING_EXPLICIT_ACTIVATION_AUTHORIZATION','validUntil':None})
write(DATA/'STATE.json',{'version':1,'phase':'prepared','pilotActivated':False,'targets':['5','11']})
write(CODE/'INTEGRITY.json',{'version':1,'files':[{'file':x['file'],'sha256':x['sha256']} for x in m['files'] if x['file'].endswith(('.cjs','.json'))],'planSha256':sha(CONF/'PLAN.json'),'activationApproved':False})
approval=json.loads(P('/etc/la-plata-it-monitor-pilot/admin/host-approval.json').read_text());device=approval['ioDevice'];assert re.fullmatch(r'\d+:\d+',device) and P('/dev/block/'+device).is_block_device()
for suffix,source in [('.service','observer.service'),('.timer','observer.timer')]:
 target=P('/etc/systemd/system')/(UNIT+suffix);assert not target.exists(),'observer_unit_already_exists';write(target,(CODE/source).read_text().replace('@IO_DEVICE@','/dev/block/'+device),0o644)
verification=subprocess.run(['/usr/bin/systemd-analyze','verify','/etc/systemd/system/'+UNIT+'.service','/etc/systemd/system/'+UNIT+'.timer'],capture_output=True,text=True,timeout=40);assert verification.returncode==0,'observer_unit_syntax'
write(DATA/'UNIT-VERIFY.json',{'passed':True,'warnings':verification.stderr,'BPFOnlyDefenseInDepth':True})
run(['/usr/bin/systemctl','daemon-reload']);assert not (CONF/'ACTIVATED.json').exists()
if LAB:
 prepared=run(['/usr/bin/node',str(CODE/'runner.cjs'),'--once']);assert json.loads(prepared)['requests']==0
 denied=subprocess.run(['/usr/bin/node',str(CODE/'runner.cjs'),'--activate','--confirm=ACTIVATE_PILOT_0103_24H'],capture_output=True,text=True,timeout=20);assert denied.returncode!=0 and 'pilot_not_authorized' in denied.stderr
 write(CONF/'ACTIVATED.json',{'laboratoryOnly':True,'approved':False});run(['/usr/bin/systemctl','start',UNIT+'.service']);(CONF/'ACTIVATED.json').unlink()
 state=run(['/usr/bin/systemctl','show',UNIT+'.service','-p','Result,ExecMainStatus,CPUQuotaPerSecUSec,MemoryMax,TasksMax']);assert 'Result=success' in state and 'ExecMainStatus=0' in state
 write(DATA/'NATIVE-UNIT.json',{'preparedZeroRequests':True,'activationDenied':True,'sandboxedServiceSucceeded':True,'state':state,'productionModified':False})
else:
 check=json.loads(run(['/usr/bin/node',str(CODE/'runner.cjs'),'--check']));assert check['checked'] and check['writeRequests']==0 and not check['pilotActivated'];write(DATA/'READONLY-CHECK.json',check)
assert run(['/usr/bin/systemctl','show',UNIT+'.timer','-p','ActiveState','--value'])=='inactive'
assert subprocess.run(['/usr/bin/systemctl','is-enabled',UNIT+'.timer'],capture_output=True,text=True).stdout.strip()=='disabled'
print(json.dumps({'installed':True,'observerVersion':m['version'],'phase':'prepared','timerEnabled':False,'timerActive':False,'pilotActivated':False,'intervalsChanged':False,'nativeUnitPassed':LAB,'apiReadonlyCheck':not LAB}))

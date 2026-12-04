"""Exercise security/resource settings of the installed unit before enabling any pilot."""
import pathlib,subprocess,json,datetime,os,base64
P=pathlib.Path;W=P('/var/lib/la-plata-it-monitor-pilot/pilot-activation-20261201');O='/opt/la-plata-it-monitor-pilot/observer-0103';C=P('/etc/la-plata-it-monitor-pilot/observer-0103');D=P('/var/lib/la-plata-it-monitor-pilot/observer-0103');UNIT='la-plata-monitor-pilot-0103-observer'
assert json.loads((W/'PREFLIGHT.json').read_text())['passed']
assert json.loads((D/'STATE.json').read_text())['phase']=='prepared' and not (C/'ACTIVATED.json').exists()
source=P('/etc/systemd/system/'+UNIT+'.service').read_text();section='';props=[]
skip={'Type','ExecStart','TimeoutStartSec','StandardOutput','StandardError'}
for line in source.splitlines():
 if line.startswith('['):section=line
 elif section=='[Service]' and '=' in line:
  k,v=line.split('=',1)
  if k not in skip:props.append('--property='+k+'='+v)
assert any(p=='--property=MemoryMax=128M' for p in props) and any(p=='--property=SocketBindDeny=any' for p in props)
records=[]
for suffix,args in [('read',['/usr/bin/node',O+'/runner.cjs','--check']),('conditional',['/usr/bin/node','-e',base64.b64decode('__SANDBOX_PROBE_BASE64__').decode()])]:
 unit='laplata-pilot-activation-sandbox-'+suffix+'-20261201'
 r=subprocess.run(['/usr/bin/systemd-run','--quiet','--wait','--pipe','--unit='+unit,'--property=Type=oneshot','--property=TimeoutStartSec=50',*props,*args],capture_output=True,text=True,timeout=80)
 record={'unit':unit,'exitCode':r.returncode,'stdout':r.stdout.strip(),'stderr':r.stderr[:4000]};records.append(record)
 p=W/('SANDBOX-'+suffix+'.json');p.write_text(json.dumps(record,indent=2));os.chmod(p,0o600)
 assert r.returncode==0,'actual_observer_sandbox_failed:'+suffix
 parsed=json.loads(r.stdout.strip())
 if suffix=='read':assert parsed['checked'] and parsed['writeRequests']==0 and not parsed['pilotActivated']
 else:assert parsed['passed'] and parsed['successfulWrites']==0
assert json.loads((D/'STATE.json').read_text())['phase']=='prepared'
v={'at':datetime.datetime.now(datetime.timezone.utc).isoformat(),'passed':True,'exactInstalledServiceSecurityProperties':props,'markerConditionNotBypassedForOriginalUnit':True,'intervalsChanged':False,'tests':records,'note':'Transient verification only; installed timer/marker/approval remain unchanged'}
p=W/'SANDBOX-VERIFIED.json';p.write_text(json.dumps(v,indent=2));os.chmod(p,0o600);print(json.dumps(v))

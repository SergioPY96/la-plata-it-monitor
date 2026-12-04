"""Install only the bounded SQL observation timer AFTER a verified deployment."""
import pathlib,os,sys,json,hashlib,datetime,subprocess,stat
P=pathlib.Path
ROOT=P('/var/lib/la-plata-it-monitor-pilot')
UNIT='laplata-phase1-observe-20261126'
MANIFEST='710d2aff7d4718828237c9642bbf4b9c49d274d561cbe3aba44a971250cff82e'
def need(ok,why):
 if not ok:raise RuntimeError(why)
def run(args):
 r=subprocess.run(args,text=True,capture_output=True,timeout=60)
 need(r.returncode==0,'observation_setup_failed:'+P(args[0]).name)
 return r.stdout.strip()
def secure(p):
 for f in [p,*p.parents]:
  s=f.lstat();need(s.st_uid==0 and not stat.S_ISLNK(s.st_mode) and not s.st_mode&0o022,'observation_unprotected_path')
def put(p,text,mode):
 need(not p.exists(),'observation_file_exists')
 with p.open('x') as f:os.fchmod(f.fileno(),mode);f.write(text);f.flush();os.fsync(f.fileno())
def main():
 need(os.getuid()==0 and len(sys.argv)==3 and len(sys.argv[2])==64,'explicit_observer_source_hash_required')
 source=P(sys.argv[1]);data=source.read_bytes();need(hashlib.sha256(data).hexdigest()==sys.argv[2],'observer_source_checksum_mismatch')
 d=json.loads(P('/opt/la-plata-it-monitor-pilot/deployment.json').read_text())
 need(d.get('sourcePackageManifestSha256')==MANIFEST and d['stage']=='6.5.42-monitoring-phase1.1','phase1_not_installed')
 need(json.loads((ROOT/'monitoring-update-019-020/APPLIED.json').read_text())['health']['ready'],'protected_apply_not_verified')
 health=json.loads(run(['/usr/bin/node','/opt/la-plata-it-monitor-pilot/tools/production-6518/health.cjs']))
 need(health.get('ready') and health.get('tlsVerified') and health.get('scheduler_status')=='active','observation_backend_health_failed')
 guard=json.loads(P('/run/la-plata-it-monitor-pilot/status.json').read_text());need(guard.get('ok') is True,'observation_guardian_not_ok')
 for suffix in ['.service','-guard.timer','-backup.timer','-network.service']:
  need(run(['/usr/bin/systemctl','is-active','la-plata-it-monitor-pilot'+suffix])=='active','observation_required_unit_inactive')
 tools=ROOT/'observation-tools-20261126';need(not tools.exists(),'fresh_observation_tools_required');tools.mkdir(mode=0o755);secure(tools)
 script=tools/'observe.py';put(script,data.decode(),0o644)
 parent=ROOT/'observations'
 if not parent.exists():parent.mkdir(mode=0o755)
 secure(parent)
 start=datetime.datetime.now(datetime.timezone.utc).replace(microsecond=0);end=start+datetime.timedelta(hours=24)
 directory=parent/('phase1-'+start.strftime('%Y%m%dT%H%M%SZ'));directory.mkdir(mode=0o700)
 service=P('/etc/systemd/system')/(UNIT+'.service');timer=service.with_suffix('.timer')
 need(not service.exists() and not timer.exists(),'observation_units_already_exist')
 put(service,'[Unit]\nDescription=Bounded read-only Phase 1 observation\nAfter=postgresql@16-main.service\n'
  '[Service]\nType=oneshot\nUser=root\nGroup=root\nExecStart=/usr/bin/python3 '+str(script)+' '+str(directory)+' '+start.isoformat()+' --once\n'
  'NoNewPrivileges=yes\nCapabilityBoundingSet=\nProtectSystem=strict\nProtectHome=yes\nPrivateTmp=yes\nPrivateDevices=yes\n'
  'RestrictSUIDSGID=yes\nLockPersonality=yes\nRestrictAddressFamilies=AF_UNIX AF_INET AF_INET6\n'
  'ReadWritePaths='+str(directory)+'\nUMask=0077\nCPUQuota=5%\nMemoryMax=96M\nTasksMax=16\nTimeoutStartSec=45\n',0o644)
 put(timer,'[Unit]\nDescription=Phase 1 observation, fixed 24-hour window\n[Timer]\nOnActiveSec=1s\nOnUnitActiveSec=15min\n'
  'OnCalendar='+end.strftime('%Y-%m-%d %H:%M:%S UTC')+'\nPersistent=yes\nAccuracySec=1s\nUnit='+UNIT+'.service\n'
  '[Install]\nWantedBy=timers.target\n',0o644)
 run(['/usr/bin/systemd-analyze','verify',str(service),str(timer)])
 run(['/usr/bin/systemctl','daemon-reload']);run(['/usr/bin/systemctl','enable','--now',UNIT+'.timer'])
 try:
  run(['/usr/bin/systemctl','start',UNIT+'.service'])
  first=json.loads((directory/'metrics.jsonl').read_text().splitlines()[0]);need('metrics' in first,'first_observation_query_failed')
 except Exception:
  run(['/usr/bin/systemctl','disable','--now',UNIT+'.timer'])
  raise
 result={'at':datetime.datetime.now(datetime.timezone.utc).isoformat(),'start':start.isoformat(),'plannedEnd':end.isoformat(),
  'automated':True,'cadenceSeconds':900,'persistsAcrossReboot':True,'selfDisablesAfterWindow':True,
  'timer':UNIT+'.timer','service':UNIT+'.service','directory':str(directory),'scriptSha256':sys.argv[2],
  'databaseRole':first['metrics']['readonly_identity'],'firstSample':first,'dvrRequests':0,'backendModified':False}
 put(ROOT/'phase1-observation-20261126.json',json.dumps(result,indent=2)+'\n',0o600)
 print(json.dumps(result),flush=True)
if __name__=='__main__':main()

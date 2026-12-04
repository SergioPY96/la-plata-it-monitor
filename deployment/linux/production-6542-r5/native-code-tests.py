#!/usr/bin/python3
"""Bounded native application tests. Does not certify privileged updater rollback."""
import pathlib,os,sys,stat,json,gzip,pwd,subprocess,hashlib,shutil,secrets,time,re,datetime
P=pathlib.Path;ROOT=P('/var/lib/la-plata-it-monitor-pilot');W=ROOT/'production-6542-r5';PG='/usr/lib/postgresql/16/bin/'
ENV={'PATH':'/usr/sbin:/usr/bin:/sbin:/bin','LANG':'C.UTF-8'}
def need(ok,why):
 if not ok:raise RuntimeError(why)
def run(args,timeout=120,check=True):
 r=subprocess.run([str(x) for x in args],capture_output=True,text=True,timeout=timeout,env=ENV)
 if check:need(r.returncode==0,'native_command_failed:'+P(args[0]).name)
 return r
def main():
 need(os.getuid()==0 and len(sys.argv)==3 and sys.argv[1]=='--run','explicit_root_native_test_required')
 stage=P(sys.argv[2]);before=json.loads((W/'BEFORE.json').read_text())
 need(hashlib.sha256((stage/'MANIFEST.json').read_bytes()).hexdigest()==before['packageManifestSha256'],'prepared_payload_changed')
 run(['/usr/bin/node',stage/'audit.cjs',stage]);run(['/usr/bin/node',stage/'updater.cjs','preflight'])
 files=json.loads(gzip.decompress((W/'native-test-files-v2.json.gz').read_bytes()))
 need(0<len(files)<=12 and all((re.fullmatch(r'[a-z0-9-]+(?:\.integration)?\.test\.js',name) or name=='fixtures/hikvision-k1-16-channels.xml') for name in files),'unexpected_test_file')
 tag=secrets.token_hex(6);base=ROOT/('sim-6542-r5-'+tag);need(not base.exists(),'test_path_exists')
 account=pwd.getpwnam('postgres');base.mkdir(mode=0o700);os.chown(base,account.pw_uid,account.pw_gid)
 app=base/'app';shutil.copytree(stage/'release',app);tests=app/'backend/test';tests.mkdir(mode=0o755)
 for name,content in files.items():
  f=tests/name;f.parent.mkdir(parents=True,exist_ok=True);f.write_text(content);f.chmod(0o644)
 (app/'backend/scripts/test-replacement.cjs').write_text("module.exports={assertTestDatabase:v=>{if(!/^laplata_it_monitor_test_514_[a-f0-9]{12}$/.test(v))throw Error('Independent fixture database required');return v;}};")
 for name in ['data','socket','tmp']:(base/name).mkdir(mode=0o700);os.chown(base/name,account.pw_uid,account.pw_gid)
 unit='laplata-6542-r5-native-'+tag
 props=['--property=User=postgres','--property=Group=postgres','--property=PrivateNetwork=yes','--property=NoNewPrivileges=yes','--property=ProtectSystem=strict','--property=ProtectHome=yes','--property=CPUQuota=25%','--property=MemoryMax=384M','--property=MemorySwapMax=0','--property=TasksMax=96','--property=ReadWritePaths='+str(base),'--property=InaccessiblePaths=/etc/la-plata-it-monitor-pilot /opt/la-plata-it-monitor-pilot /run/postgresql /var/lib/postgresql','--property=IOReadBandwidthMax=/dev/block/8:0 10000000','--property=IOWriteBandwidthMax=/dev/block/8:0 5000000','--property=RuntimeMaxSec=600']
 started=False;result={}
 try:
  run(['/usr/bin/systemd-run','--quiet','--wait','--pipe','--collect','--unit='+unit+'-init',*props,PG+'initdb','-D',base/'data','-U','lp_native_6542','--auth-local=trust','--auth-host=trust','--no-locale','--encoding=UTF8'],timeout=150)
  run(['/usr/bin/systemd-run','--quiet','--collect','--unit='+unit+'-pg',*props,PG+'postgres','-D',base/'data','-k',base/'socket','-h','127.0.0.1','-p','55433','-c','shared_buffers=16MB','-c','max_connections=32','-c','timezone=UTC']);started=True
  for _ in range(100):
   if run([PG+'pg_isready','-h',base/'socket','-p','55433','-U','lp_native_6542'],check=False).returncode==0:break
   time.sleep(.2)
  db='laplata_it_monitor_test_514_'+secrets.token_hex(6)
  run([PG+'createdb','-h',base/'socket','-p','55433','-U','lp_native_6542',db])
  env={'PGHOST':'127.0.0.1','PGPORT':'55433','PGUSER':'lp_native_6542','PGPASSWORD':'FICTITIOUS_NATIVE_6542_ONLY','PGDATABASE':db,'PGSSL':'false','NODE_ENV':'test','TEST_REPLACEMENT_E2E':'1','REPLACEMENT_TEST_DATABASE':db,'ISAPI_ALLOWED_TARGETS':'[]','ISAPI_DISCOVERY_TARGETS':'[]','TMPDIR':str(base/'tmp')}
  args=['/usr/bin/systemd-run','--quiet','--wait','--pipe','--collect','--unit='+unit+'-tests',*props,'--property=JoinsNamespaceOf='+unit+'-pg.service','--property=WorkingDirectory='+str(app),*['--setenv='+k+'='+v for k,v in env.items()],'/usr/bin/node','--test','--test-concurrency=1','--test-reporter=tap',*['backend/test/'+name for name in files if name.endswith('.test.js')]]
  r=run(args,timeout=480,check=False)
  output=r.stdout+r.stderr;log=W/'NATIVE-CODE-TESTS.tap';log.write_text(output);log.chmod(0o600)
  totals={k:int(v) for k,v in re.findall(r'^# (tests|pass|fail|skipped) (\d+)$',r.stdout,re.M)}
  need(r.returncode==0 and totals.get('pass',0)>20 and totals.get('fail')==0 and totals.get('skipped')==0,'native_tests_not_all_passed')
  result={'at':datetime.datetime.now(datetime.timezone.utc).isoformat(),'packageManifestSha256':before['packageManifestSha256'],'passed':True,'nodeMajor':24,'postgresMajor':16,'totals':totals,'isolated':True,'privateNetwork':True,'realSecretsInaccessible':True,'realDvrTraffic':False,'productionModified':False,'guardianVerified':False,'rollbackVerified':False,'scope':'native_application_fixtures_only; privileged_updater_guardian_rollback_pending'}
 finally:
  run(['/usr/bin/systemctl','stop',unit+'-tests.service'],check=False)
  if started:run(['/usr/bin/systemctl','stop',unit+'-pg.service'],timeout=45)
  need(not (base/'data/postmaster.pid').exists(),'temporary_pg_still_running')
  need(base.parent==ROOT and base.name=='sim-6542-r5-'+tag and base.resolve()==base and not base.is_symlink(),'cleanup_scope')
  shutil.rmtree(base)
 need(run(['/usr/bin/systemctl','is-active','la-plata-it-monitor-pilot.service']).stdout.strip()=='active','operational_backend_not_active')
 result['temporaryClusterRemoved']=True;out=W/'NATIVE-CODE-TESTS.json';out.write_text(json.dumps(result,indent=2)+'\n');out.chmod(0o600)
 print(json.dumps(result),flush=True)
if __name__=='__main__':
 try:main()
 except Exception as error:print('Ensayo nativo no acreditado: '+str(error),file=sys.stderr);sys.exit(1)

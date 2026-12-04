from pathlib import Path
import os,json,subprocess,hashlib,time,shutil,zipfile
R=Path('/opt/la-plata-it-monitor-pilot');W=R/'validation-6523';p=R/'run-6521-probes2-reviewed.py';b=p.read_bytes();assert hashlib.sha256(b).hexdigest()=='f27911d7f9cbd2d8e7de49c2d34d6fabdf0a699ce81d80ef9299cb6d6c923181';n={'__name__':'verified'};exec(compile(b,str(p),'exec'),n);n['WORK']=W
base=Path('/var/lib/la-plata-it-monitor-pilot/sim-6523');assert not base.exists();base.mkdir(mode=0o700);os.chown(base,999,988);sock=base/'socket';sock.mkdir(mode=0o700);os.chown(sock,999,988);data=base/'data';app=base/'app'
archive=Path('/home/lpsupp/native-tests-6521.zip').read_bytes();assert hashlib.sha256(archive).hexdigest()=='2a9a9ac9b86aa21fadbc1b27b9211c99112b5b67fb3d976fc64a75b71369ed4c'
shutil.copytree((R/'current').resolve(),app);assert not (app/'.env').exists();tests=app/'backend/test';tests.mkdir();import io
with zipfile.ZipFile(io.BytesIO(archive)) as z:
 expected={'diagnostics.integration.test.js','inventory.integration.test.js','recordings.integration.test.js'};assert set(z.namelist())==expected
 for f in z.namelist():n['write'](tests/f,z.read(f),0o644)
props=['--property=User=laplata-monitor','--property=Group=laplata-monitor','--property=CPUQuota=25%','--property=MemoryMax=256M','--property=MemorySwapMax=0','--property=TasksMax=64','--property=PrivateNetwork=yes','--property=ProtectSystem=strict','--property=NoNewPrivileges=yes','--property=ReadWritePaths='+str(base),'--property=IOReadBandwidthMax=/dev/block/8:0 10000000','--property=IOWriteBandwidthMax=/dev/block/8:0 5000000']
unit='laplata-sim-6523-postgres.service';started=False;result={}
try:
 n['event']('native_tests_independent_unix_cluster_private_network_simulated_ISAPI_only')
 n['ok'](['systemd-run','--quiet','--wait','--pipe','--collect','--unit=laplata-sim-6523-init','--property=RuntimeMaxSec=120',*props,'/usr/lib/postgresql/16/bin/initdb','-D',str(data),'-U','lp_sim_6523','--auth-local=trust','--auth-host=reject','--no-locale','--encoding=UTF8'],'sim_init',timeout=150)
 n['ok'](['systemd-run','--quiet','--collect','--unit='+unit,'--property=RuntimeMaxSec=300',*props,'/usr/lib/postgresql/16/bin/postgres','-D',str(data),'-c','listen_addresses=','-c','unix_socket_directories='+str(sock),'-c','unix_socket_permissions=0700','-p','55424','-c','shared_buffers=16MB','-c','max_connections=24'],'sim_postgres');started=True
 for _ in range(40):
  if n['run'](['pg_isready','-h',str(sock),'-p','55424','-U','lp_sim_6523'])['code']==0:break
  time.sleep(.25)
 identity=n['ok'](['psql','-X','-w','-qAt','-h',str(sock),'-p','55424','-U','lp_sim_6523','-d','postgres','-c',"SELECT current_setting('data_directory')||'|'||current_setting('listen_addresses')"],'sim_identity')
 assert identity==str(data)+'|'
 env=['NODE_ENV=test','PGHOST='+str(sock),'PGPORT=55424','PGDATABASE=postgres','PGUSER=lp_sim_6523','PGPASSWORD=SIMULATED_UNUSED_UNIX_TRUST','PGSSL=false','TEST_DIAGNOSTICS_POSTGRES=1','TEST_INVENTORY_POSTGRES=1','ISAPI_ALLOWED_TARGETS=[]','ISAPI_DISCOVERY_TARGETS=[]']
 args=['systemd-run','--quiet','--wait','--pipe','--collect','--unit=laplata-sim-6523-tests','--property=RuntimeMaxSec=180',*props,'--property=WorkingDirectory='+str(app),*['--setenv='+e for e in env],'/usr/bin/node','--test','--test-concurrency=1','--test-reporter=tap',*[str(tests/f) for f in sorted(expected)]]
 r=n['run'](args,timeout=210);n['write'](W/'native-simulation.tap',r['out']);n['write'](W/'native-simulation-stderr.txt',r['err']);assert r['code']==0,'native_test_failed'
 assert '# fail 0' in r['out'] and '# skipped 0' in r['out']
 result={'passed':True,'node24':True,'postgres16':True,'independentCluster':True,'privateNetwork':True,'postgresTcpDisabled':True,'testFiles':sorted(expected),'realDvrTraffic':False,'pilotDatabaseModified':False,'credentialMaterial':'fictitious test-only values'}
finally:
 if started:n['ok'](['systemctl','stop',unit],'sim_stop',timeout=40)
 assert base.resolve()==Path('/var/lib/la-plata-it-monitor-pilot/sim-6523') and not base.is_symlink()
 if not (data/'postmaster.pid').exists():shutil.rmtree(base);result['temporaryResourcesRemoved']=True
 else:raise RuntimeError('sim_process_not_stopped')
n['write'](W/'native-simulation.json',result);n['event']('native_simulation_passed_cleaned');print(json.dumps(result))

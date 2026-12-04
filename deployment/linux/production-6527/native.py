import pathlib,hashlib,json,subprocess,os,shutil,time,re
P=pathlib.Path;R=P('/opt/la-plata-it-monitor-pilot');W=R/'validation-6527';UP=P('/home/lpsupp/production-6527-upload');base=P('/var/lib/la-plata-it-monitor-pilot/sim-6527');assert not base.exists();base.mkdir(mode=0o700);os.chown(base,999,988);app=base/'app';shutil.copytree(W/'staged/release',app);assert not (app/'.env').exists();fixture=UP/'managed-icmp.integration.test.js';assert hashlib.sha256(fixture.read_bytes()).hexdigest()=='721bc4247ce78b074bf6d1b9e2202359e436fb03a9a7721bce69abe116cbc055';(app/'backend/test').mkdir();icmp=UP/'icmp-probes.test.js';assert hashlib.sha256(icmp.read_bytes()).hexdigest()=='b7e278c429b7c1e4498780e5e202c40ea15cf7008282f3114c72391ab3cbc7f4';shutil.copyfile(icmp,app/'backend/test/icmp-probes.test.js');shutil.copyfile(fixture,app/'backend/test/managed-icmp.integration.test.js');(app/'backend/scripts/test-replacement.cjs').write_text("module.exports={assertTestDatabase:v=>{if(!/^laplata_it_monitor_test_514_[a-f0-9]{12}$/.test(v))throw Error('Independent database required');return v;}};")
for name in ['data','socket','tmp']:(base/name).mkdir(mode=0o700);os.chown(base/name,999,988)
pw=base/'fake-password';pw.write_text('FICTITIOUS_LINUX_6527_ONLY');os.chmod(pw,0o600);os.chown(pw,999,988);inject=base/'inject.cjs';inject.write_text("process.env.PGPASSWORD=require('fs').readFileSync('"+str(pw)+"','utf8');");os.chmod(inject,0o644)
os.chmod(app,0o755)
for item in app.rglob('*'):os.chmod(item,0o755 if item.is_dir() else 0o644)
props=['--property=User=laplata-monitor','--property=Group=laplata-monitor','--property=PrivateNetwork=yes','--property=NoNewPrivileges=yes','--property=ProtectSystem=strict','--property=ProtectHome=yes','--property=CPUQuota=25%','--property=MemoryMax=256M','--property=MemorySwapMax=0','--property=TasksMax=64','--property=IOReadBandwidthMax=/dev/block/8:0 10000000','--property=IOWriteBandwidthMax=/dev/block/8:0 5000000','--property=ReadWritePaths='+str(base),'--property=RuntimeMaxSec=300']
units=['laplata-6527-sim-init','laplata-6527-sim-pg','laplata-6527-sim-test']
def run(args,timeout=60,check=True):
 r=subprocess.run(args,capture_output=True,text=True,timeout=timeout,env={'PATH':'/usr/sbin:/usr/bin:/sbin:/bin','LANG':'C.UTF-8'})
 if check and r.returncode:
  (W/'NATIVE-ERROR.txt').write_text(r.stdout+r.stderr);raise RuntimeError('native_command_failed:'+args[0])
 return r
try:
 run(['systemd-run','--quiet','--collect','--wait','--pipe','--unit='+units[0],*props,'/usr/lib/postgresql/16/bin/initdb','-D',str(base/'data'),'-U','lp_sim_6527','--pwfile='+str(pw),'--auth-local=trust','--auth-host=scram-sha-256','--no-locale','--encoding=UTF8'],timeout=120)
 run(['systemd-run','--quiet','--collect','--unit='+units[1],*props,'/usr/lib/postgresql/16/bin/postgres','-D',str(base/'data'),'-k',str(base/'socket'),'-h','127.0.0.1','-p','55426','-c','shared_buffers=16MB','-c','max_connections=32'])
 for _ in range(50):
  if run(['pg_isready','-h',str(base/'socket'),'-p','55426','-U','lp_sim_6527'],check=False).returncode==0:break
  time.sleep(.2)
 db='laplata_it_monitor_test_514_'+os.urandom(6).hex();run(['createdb','-h',str(base/'socket'),'-p','55426','-U','lp_sim_6527',db]);assert ':55426 ' not in run(['ss','-ltn']).stdout
 env={'PGHOST':'127.0.0.1','PGPORT':'55426','PGUSER':'lp_sim_6527','PGDATABASE':db,'PGSSL':'false','NODE_ENV':'test','TEST_REPLACEMENT_E2E':'1','REPLACEMENT_TEST_DATABASE':db,'ISAPI_ALLOWED_TARGETS':'[]','ISAPI_DISCOVERY_TARGETS':'[]','TMPDIR':str(base/'tmp')}
 args=['systemd-run','--quiet','--wait','--pipe','--collect','--unit='+units[2],*props,'--property=JoinsNamespaceOf='+units[1]+'.service','--property=WorkingDirectory='+str(app),*['--setenv='+k+'='+v for k,v in env.items()],'/usr/bin/node','--require',str(inject),'--test','--test-reporter=tap','backend/test/managed-icmp.integration.test.js','backend/test/icmp-probes.test.js']
 r=run(args,timeout=180);(W/'native-tests.tap').write_text(r.stdout+r.stderr);totals={k:int(v) for k,v in re.findall(r'^# (tests|pass|fail|skipped) (\d+)$',r.stdout,re.M)};assert totals.get('pass')==13 and totals.get('fail')==0 and totals.get('skipped')==0
 result={'passed':True,'totals':totals,'privateNetwork':True,'hostListener55426':False,'independentDatabase':db,'realDvrTraffic':False,'fixtureSha256':hashlib.sha256(fixture.read_bytes()).hexdigest()}
finally:
 run(['systemctl','stop',units[2]+'.service',units[1]+'.service'],check=False);assert not (base/'data/postmaster.pid').exists() and base.parent==P('/var/lib/la-plata-it-monitor-pilot') and not base.is_symlink();shutil.rmtree(base)
result['cleaned']=True;(W/'NATIVE.json').write_text(json.dumps(result,indent=2));os.chmod(W/'NATIVE.json',0o600);print(json.dumps(result))

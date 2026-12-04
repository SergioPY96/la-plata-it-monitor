import pathlib,hashlib,json,subprocess,os,shutil,time,re
P=pathlib.Path;R=P('/opt/la-plata-it-monitor-pilot');W=R/'validation-6530';UP=P('/home/lpsupp/production-6530-upload');base=P('/var/lib/la-plata-it-monitor-pilot/sim-6530');assert not base.exists();base.mkdir(mode=0o700);os.chown(base,999,988);app=base/'app';shutil.copytree(W/'staged/release',app);assert not (app/'.env').exists()
for name in ['target-control.integration.test.js','target-control.test.js','target-control-tls.test.js']:
 (app/'backend/test').mkdir(exist_ok=True);shutil.copyfile(UP/name,app/'backend/test'/name)
(app/'backend/test/fixtures').mkdir();shutil.copyfile(UP/'target-control.cjs',app/'backend/test/fixtures/target-control.cjs')
for name in ['service-test-cert.pem','service-test-key.pem']:shutil.copyfile(UP/name,app/'backend/test/fixtures'/name)
(app/'backend/scripts/test-replacement.cjs').write_text("module.exports={assertTestDatabase:v=>{if(!/^laplata_it_monitor_test_514_[a-f0-9]{12}$/.test(v))throw Error('Independent database required');return v;}};")
tools=app/'deployment/linux/production-6530/tools';tools.parent.mkdir(parents=True,exist_ok=True);shutil.copytree(W/'staged/tools',tools)
for name in ['data','socket','tmp']:(base/name).mkdir(mode=0o700);os.chown(base/name,999,988)
pw=base/'fake-password';pw.write_text('FICTITIOUS_LINUX_6530_ONLY');os.chmod(pw,0o600);os.chown(pw,999,988);inject=base/'inject.cjs';inject.write_text("process.env.PGPASSWORD=require('fs').readFileSync('"+str(pw)+"','utf8');");os.chmod(inject,0o644);os.chmod(base,0o750);os.chmod(pw,0o640);os.chmod(base/'tmp',0o770)
os.chmod(app,0o755)
for item in app.rglob('*'):os.chmod(item,0o755 if item.is_dir() else 0o644)
props=['--property=User=laplata-monitor','--property=Group=laplata-monitor','--property=PrivateNetwork=yes','--property=NoNewPrivileges=yes','--property=ProtectSystem=strict','--property=ProtectHome=yes','--property=CPUQuota=25%','--property=MemoryMax=256M','--property=MemorySwapMax=0','--property=TasksMax=64','--property=IOReadBandwidthMax=/dev/block/8:0 10000000','--property=IOWriteBandwidthMax=/dev/block/8:0 5000000','--property=ReadWritePaths='+str(base),'--property=RuntimeMaxSec=300']
units=['laplata-6530-sim-init','laplata-6530-sim-pg','laplata-6530-sim-test']
def run(args,timeout=60,check=True):
 r=subprocess.run(args,capture_output=True,text=True,timeout=timeout,env={'PATH':'/usr/sbin:/usr/bin:/sbin:/bin','LANG':'C.UTF-8'})
 if check and r.returncode:
  (W/'NATIVE-ERROR.txt').write_text(r.stdout+r.stderr);raise RuntimeError('native_command_failed:'+args[0])
 return r
try:
 run(['systemd-run','--quiet','--collect','--wait','--pipe','--unit='+units[0],*props,'/usr/lib/postgresql/16/bin/initdb','-D',str(base/'data'),'-U','lp_sim_6530','--pwfile='+str(pw),'--auth-local=trust','--auth-host=scram-sha-256','--no-locale','--encoding=UTF8'],timeout=120)
 run(['systemd-run','--quiet','--collect','--unit='+units[1],*props,'/usr/lib/postgresql/16/bin/postgres','-D',str(base/'data'),'-k',str(base/'socket'),'-h','127.0.0.1','-p','55430','-c','shared_buffers=16MB','-c','max_connections=32'])
 for _ in range(50):
  if run(['pg_isready','-h',str(base/'socket'),'-p','55430','-U','lp_sim_6530'],check=False).returncode==0:break
  time.sleep(.2)
 db='laplata_it_monitor_test_514_'+os.urandom(6).hex();run(['createdb','-h',str(base/'socket'),'-p','55430','-U','lp_sim_6530',db]);assert ':55430 ' not in run(['ss','-ltn']).stdout
 env={'PGHOST':'127.0.0.1','PGPORT':'55430','PGUSER':'lp_sim_6530','PGDATABASE':db,'PGSSL':'false','NODE_ENV':'test','TEST_REPLACEMENT_E2E':'1','TEST_TARGET_NATIVE_NFT':'1','TEST_TARGET_HOST_NETNS':os.readlink('/proc/1/ns/net'),'REPLACEMENT_TEST_DATABASE':db,'ISAPI_ALLOWED_TARGETS':'[]','ISAPI_DISCOVERY_TARGETS':'[]','TMPDIR':str(base/'tmp')}
 args=['systemd-run','--quiet','--wait','--pipe','--collect','--unit='+units[2],*[p for p in props if not p.startswith('--property=User=')],'--property=CapabilityBoundingSet=CAP_NET_ADMIN','--property=InaccessiblePaths=/etc/la-plata-it-monitor-pilot /run/postgresql /opt/la-plata-it-monitor-pilot','--property=JoinsNamespaceOf='+units[1]+'.service','--property=WorkingDirectory='+str(app),*['--setenv='+k+'='+v for k,v in env.items()],'/usr/bin/node','--require',str(inject),'--test','--test-reporter=tap','backend/test/target-control.integration.test.js','backend/test/target-control.test.js','backend/test/target-control-tls.test.js']
 r=run(args,timeout=180);(W/'native-tests.tap').write_text(r.stdout+r.stderr);totals={k:int(v) for k,v in re.findall(r'^# (tests|pass|fail|skipped) (\d+)$',r.stdout,re.M)};assert totals.get('pass')==15 and totals.get('fail')==0 and totals.get('skipped')==0
 result={'passed':True,'totals':totals,'privateNetwork':True,'hostListener55430':False,'independentDatabase':db,'realDvrTraffic':False,'nativeNftPrivateNamespace':True}
finally:
 run(['systemctl','stop',units[2]+'.service',units[1]+'.service'],check=False);assert not (base/'data/postmaster.pid').exists() and base.parent==P('/var/lib/la-plata-it-monitor-pilot') and not base.is_symlink();shutil.rmtree(base)
result['cleaned']=True;(W/'NATIVE.json').write_text(json.dumps(result,indent=2));os.chmod(W/'NATIVE.json',0o600);print(json.dumps(result))

#!/usr/bin/python3
import pathlib,subprocess,os,shutil,json,re,pwd
P=pathlib.Path;W=P('/var/lib/la-plata-it-monitor-pilot/production-6536');UP=P('/home/lpsupp/production-6536-upload');base=P('/var/lib/la-plata-it-monitor-pilot/sim-6536')
assert os.getuid()==0 and not base.exists()
account=pwd.getpwnam('laplata-monitor');uid=account.pw_uid;gid=account.pw_gid
base.mkdir(mode=0o750);os.chown(base,uid,gid);app=base/'app';shutil.copytree(W/'staged/release',app)
(app/'backend/test').mkdir(exist_ok=True)
for name in ['digest-compatibility.test.js','hikvision.test.js','recordings.test.js','recordings-dvr03.test.js']:shutil.copyfile(UP/name,app/'backend/test'/name)
(app/'frontend/js').mkdir(parents=True);shutil.copyfile(UP/'recordings-presentation.js',app/'frontend/js/recordings-presentation.js')
(app/'backend/scripts/test-replacement.cjs').write_text("module.exports={assertTestDatabase:v=>{if(!/^laplata_it_monitor_test_514_[a-f0-9]{12}$/.test(v))throw Error('Independent database required');return v;}};")
for name in ['data','socket','tmp']:(base/name).mkdir(mode=0o700);os.chown(base/name,uid,gid)
pw=base/'fake-password';pw.write_text('FICTITIOUS_6536_ONLY');os.chown(pw,uid,gid);pw.chmod(0o600)
inject=base/'inject.cjs';inject.write_text("process.env.PGPASSWORD=require('fs').readFileSync('"+str(pw)+"','utf8');")
for p in app.rglob('*'):p.chmod(0o755 if p.is_dir() else 0o644)
app.chmod(0o755)
props=['--property=User=laplata-monitor','--property=Group=laplata-monitor','--property=PrivateNetwork=yes','--property=NoNewPrivileges=yes','--property=ProtectSystem=strict','--property=ProtectHome=yes','--property=CPUQuota=25%','--property=MemoryMax=256M','--property=MemorySwapMax=0','--property=TasksMax=64','--property=IOReadBandwidthMax=/dev/block/8:0 10000000','--property=IOWriteBandwidthMax=/dev/block/8:0 5000000','--property=ReadWritePaths='+str(base),'--property=RuntimeMaxSec=300']
units=['laplata-6536-sim-init','laplata-6536-sim-pg','laplata-6536-sim-test']
def run(args,timeout=120,check=True):
 r=subprocess.run(args,capture_output=True,text=True,timeout=timeout,env={'PATH':'/usr/sbin:/usr/bin:/sbin:/bin','LANG':'C.UTF-8'})
 if check and r.returncode:(W/'NATIVE-ERROR.txt').write_text(r.stdout+r.stderr);raise RuntimeError('isolated_test_command_failed')
 return r
try:
 run(['systemd-run','--quiet','--collect','--wait','--pipe','--unit='+units[0],*props,'/usr/lib/postgresql/16/bin/initdb','-D',str(base/'data'),'-U','lp_sim_6536','--pwfile='+str(pw),'--auth-local=trust','--auth-host=scram-sha-256','--no-locale','--encoding=UTF8'])
 run(['systemd-run','--quiet','--collect','--unit='+units[1],*props,'/usr/lib/postgresql/16/bin/postgres','-D',str(base/'data'),'-k',str(base/'socket'),'-h','127.0.0.1','-p','55433','-c','shared_buffers=16MB','-c','max_connections=32'])
 import time
 for _ in range(60):
  if run(['pg_isready','-h',str(base/'socket'),'-p','55433','-U','lp_sim_6536'],check=False).returncode==0:break
  time.sleep(.2)
 db='laplata_it_monitor_test_514_'+os.urandom(6).hex();run(['createdb','-h',str(base/'socket'),'-p','55433','-U','lp_sim_6536',db]);assert ':55433 ' not in run(['ss','-ltn']).stdout
 env={'PGHOST':'127.0.0.1','PGPORT':'55433','PGUSER':'lp_sim_6536','PGDATABASE':db,'PGSSL':'false','NODE_ENV':'test','TEST_REPLACEMENT_E2E':'1','REPLACEMENT_TEST_DATABASE':db,'ISAPI_ALLOWED_TARGETS':'[]','ISAPI_DISCOVERY_TARGETS':'[]','TMPDIR':str(base/'tmp')}
 args=['systemd-run','--quiet','--wait','--pipe','--collect','--unit='+units[2],*props,'--property=CapabilityBoundingSet=','--property=InaccessiblePaths=/etc/la-plata-it-monitor-pilot /run/postgresql /opt/la-plata-it-monitor-pilot','--property=JoinsNamespaceOf='+units[1]+'.service','--property=WorkingDirectory='+str(app),*['--setenv='+k+'='+v for k,v in env.items()],'/usr/bin/node','--require',str(inject),'--test','--test-reporter=tap','backend/test/digest-compatibility.test.js','backend/test/hikvision.test.js','backend/test/recordings.test.js','backend/test/recordings-dvr03.test.js']
 r=run(args,timeout=240);(W/'native-tests.tap').write_text(r.stdout+r.stderr)
 totals={k:int(v) for k,v in re.findall(r'^# (tests|pass|fail|skipped) (\d+)$',r.stdout,re.M)}
 assert totals.get('pass')==36 and totals.get('fail')==0 and totals.get('skipped')==0
 result={'passed':True,'totals':totals,'native':'Ubuntu24/Node24/PostgreSQL16','privateNetwork':True,'hostListener55433':False,'independentDatabase':db,'realDvrTraffic':False,'hostSecretsInaccessible':True}
finally:
 run(['systemctl','stop',units[2]+'.service',units[1]+'.service'],check=False)
 assert not (base/'data/postmaster.pid').exists() and base.parent==P('/var/lib/la-plata-it-monitor-pilot') and not base.is_symlink()
 shutil.rmtree(base)
result['cleaned']=True;(W/'NATIVE.json').write_text(json.dumps(result,indent=2));print(json.dumps(result),flush=True)

import pathlib,hashlib,json,subprocess,os,time,shutil,zipfile,re,sys
ROOT=pathlib.Path('/opt/la-plata-it-monitor-pilot'); WORK=ROOT/'validation-6524'; UP=pathlib.Path('/home/lpsupp/production-6524-upload')
PIN='91fc5202f9d28d593d1e1becb0a266079acefda1e7be15b432f6f4adc21b7098'
b=(ROOT/'run-6523-reviewed.py').read_bytes(); assert hashlib.sha256(b).hexdigest()==PIN
n={'__name__':'verified'};exec(compile(b,'verified-helper','exec'),n);h=n['helper']()
WORK.mkdir(mode=0o700,exist_ok=True);os.chmod(WORK,0o700)
def save(name,v):
 p=WORK/name; temp=p.with_suffix('.next');temp.write_text(json.dumps(v,indent=2));os.chmod(temp,0o600);temp.replace(p)
def run(args,timeout=60,check=True,stdin=None):
 r=subprocess.run(args,input=stdin,text=True,capture_output=True,timeout=timeout,env={'PATH':'/usr/sbin:/usr/bin:/sbin:/bin','LANG':'C.UTF-8'})
 if check and r.returncode:
  (WORK/'native-command-failure.log').write_text(r.stdout+r.stderr);os.chmod(WORK/'native-command-failure.log',0o600)
  raise RuntimeError('command_failed:'+args[0]+':'+str(r.returncode))
 return r

def native():
 z=UP/'native-input.zip';assert hashlib.sha256(z.read_bytes()).hexdigest()=='bf904713333c914b627bd930600fd08bf6960f9e019ef050eba52bb1631a8c38'
 base=pathlib.Path('/var/lib/la-plata-it-monitor-pilot/sim-6524');assert not base.exists();base.mkdir(mode=0o700);os.chown(base,999,988)
 app=base/'app';shutil.copytree((ROOT/'current').resolve(),app,symlinks=False)
 with zipfile.ZipFile(z) as archive:
  assert len([i for i in archive.infolist() if not i.is_dir()])==15
  for item in archive.infolist():
   if item.is_dir():continue
   parts=pathlib.PurePosixPath(item.filename).parts;assert not item.is_dir() and not item.filename.startswith('/') and '..' not in parts and item.file_size<100000
   assert item.filename.startswith(('backend/test/','backend/scripts/','deployment/linux/production-6518/'))
   target=app/item.filename;target.parent.mkdir(parents=True,exist_ok=True);target.write_bytes(archive.read(item));os.chmod(target,0o644)
 for p in [base/'socket',base/'tmp',base/'data']:
  p.mkdir(mode=0o700);os.chown(p,999,988)
 password=base/'fake-password';password.write_text('FICTITIOUS_SIM_6524_ONLY');os.chmod(password,0o600);os.chown(password,999,988)
 inject=base/'inject.cjs';inject.write_text("process.env.PGPASSWORD=require('node:fs').readFileSync('"+str(password)+"','utf8');");os.chmod(inject,0o644)
 units=['laplata-6524-sim-init','laplata-6524-sim-pg','laplata-6524-sim-test']; started=False;success=False
 def transient(unit,args,wait=False,more=()):
  opts=['systemd-run','--quiet','--collect','--unit='+unit,'--property=User=laplata-monitor','--property=Group=laplata-monitor','--property=PrivateNetwork=yes','--property=NoNewPrivileges=yes','--property=ProtectSystem=strict','--property=ProtectHome=yes','--property=CPUQuota=25%','--property=MemoryMax=256M','--property=MemorySwapMax=0','--property=TasksMax=64','--property=IOReadBandwidthMax=/dev/block/8:0 10M','--property=IOWriteBandwidthMax=/dev/block/8:0 5M','--property=ReadWritePaths='+str(base),'--property=RuntimeMaxSec=480']
  if wait:opts+=['--wait','--pipe']
  return run(opts+list(more)+args,timeout=420)
 try:
  transient(units[0],['/usr/lib/postgresql/16/bin/initdb','-D',str(base/'data'),'-U','lp_sim_6524','--pwfile='+str(password),'--auth-local=trust','--auth-host=scram-sha-256','--no-locale','--encoding=UTF8'],True)
  transient(units[1],['/usr/lib/postgresql/16/bin/postgres','-D',str(base/'data'),'-k',str(base/'socket'),'-h','127.0.0.1','-p','55425','-c','shared_buffers=16MB','-c','max_connections=32','-c','fsync=on']);started=True
  for i in range(60):
   r=run(['/usr/lib/postgresql/16/bin/pg_isready','-h',str(base/'socket'),'-p','55425','-U','lp_sim_6524'],check=False)
   if r.returncode==0:break
   time.sleep(.3)
  else:raise RuntimeError('sim_pg_unavailable')
  db='laplata_it_monitor_test_514_'+os.urandom(6).hex()
  run(['/usr/lib/postgresql/16/bin/createdb','-h',str(base/'socket'),'-p','55425','-U','lp_sim_6524',db])
  identity=run(['/usr/lib/postgresql/16/bin/psql','-h',str(base/'socket'),'-p','55425','-U','lp_sim_6524','-d',db,'-Atc',"SELECT current_database()||'|'||current_setting('data_directory')||'|'||system_identifier FROM pg_control_system()"] ).stdout.strip()
  assert identity.startswith(db+'|'+str(base/'data')+'|')
  assert ':55425 ' not in run(['ss','-ltn']).stdout
  route=run(['systemctl','show',units[1]+'.service','-p','MainPID','--value']).stdout.strip();routes=run(['nsenter','-t',route,'-n','ip','route']).stdout.strip();assert not routes
  tests=sorted(str(p.relative_to(app)) for p in (app/'backend/test').glob('*.test.js'))
  env={'PGHOST':'127.0.0.1','PGPORT':'55425','PGUSER':'lp_sim_6524','PGDATABASE':db,'PGSSL':'false','NODE_ENV':'test','TEST_INVENTORY_POSTGRES':'1','TEST_DIAGNOSTICS_POSTGRES':'1','TEST_REPLACEMENT_E2E':'1','REPLACEMENT_TEST_DATABASE':db,'ISAPI_ALLOWED_TARGETS':'[]','ISAPI_DISCOVERY_TARGETS':'[]','TMPDIR':str(base/'tmp')}
  more=['--property=JoinsNamespaceOf='+units[1]+'.service','--property=WorkingDirectory='+str(app)]
  more+=['--setenv='+k+'='+v for k,v in env.items()]
  r=transient(units[2],['/usr/bin/node','--require',str(inject),'--test','--test-concurrency=1','--test-reporter=tap']+tests,True,more)
  (WORK/'native-tests.tap').write_text(r.stdout+r.stderr);os.chmod(WORK/'native-tests.tap',0o600)
  totals={k:int(v) for k,v in re.findall(r'^# (tests|pass|fail|skipped|cancelled) (\d+)$',r.stdout,re.M)}
  assert totals.get('fail')==0 and totals.get('skipped')==0 and totals.get('pass',0)>50
  save('NATIVE.json',{'passed':True,'totals':totals,'database':db,'isolatedDataDirectory':str(base/'data'),'systemIdentifier':identity.split('|')[-1],'privateNetwork':True,'routes':0,'hostListener55425':False,'limits':{'CPUQuota':'25%','MemoryMax':'256M','TasksMax':64,'IORead':'10M','IOWrite':'5M'},'dvrTransport':'injected simulations only'});success=True
 finally:
  run(['systemctl','stop',units[2]+'.service',units[1]+'.service'],check=False)
  if (base/'data/postmaster.pid').exists():raise RuntimeError('sim_stop_not_confirmed')
  assert base.parent==pathlib.Path('/var/lib/la-plata-it-monitor-pilot') and base.name=='sim-6524' and not base.is_symlink()
  shutil.rmtree(base)
  if success:
   report=json.loads((WORK/'NATIVE.json').read_text());report['cleaned']=True;save('NATIVE.json',report)
 print(json.dumps({'nativePassed':success}))
if __name__=='__main__':native()

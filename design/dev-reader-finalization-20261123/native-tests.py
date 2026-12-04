import pathlib,os,json,hashlib,subprocess,pwd,secrets,shutil,time,re,datetime
P=pathlib.Path; ROOT=P('/var/lib/la-plata-it-monitor-pilot');PG='/usr/lib/postgresql/16/bin/';ENV={'PATH':'/usr/sbin:/usr/bin:/sbin:/bin','LANG':'C.UTF-8'}
def need(x,message):
 if not x:raise RuntimeError(message)
def run(args,timeout=120,check=True):
 r=subprocess.run([str(x) for x in args],text=True,capture_output=True,timeout=timeout,env=ENV)
 if check:need(r.returncode==0,'test_command_failed:'+P(args[0]).name)
 return r
def native(bundle):
 need(os.getuid()==0,'root_required');run(['/usr/bin/node','-e',"const fs=require('fs'),c=require('crypto'),t='/opt/la-plata-it-monitor-pilot/tools/production-6518',f='/run/la-plata-it-monitor-pilot/status.json',r=JSON.parse(fs.readFileSync(f)),p=JSON.parse(fs.readFileSync(t+'/profile/policy.json'));if(r.ok!==true||Date.now()-fs.statSync(f).mtimeMs>p.attestationMaxAgeSeconds*1000||r.policySha256!==c.createHash('sha256').update(fs.readFileSync(t+'/profile/policy.json')).digest('hex')||c.createHash('sha256').update(fs.readFileSync(t+'/target-policy.cjs')).digest('hex')!=='5aab9b8fbb618640b5d652f6d5fd6ace1234bc074636af8025ff400402c8ea09')throw Error('protected_profile_not_verified');console.log('guard_verified')"]);release=P('/opt/la-plata-it-monitor-pilot/current').resolve()
 need(run(['systemctl','is-active','la-plata-it-monitor-pilot.service']).stdout.strip()=='active','backend_not_active')
 for row in bundle['patches']:
  need(row['file'] in ["backend/src/app.js","backend/src/security/reader-access.js","backend/src/windows-service/environment.js"],'patch_out_of_scope')
  need((not (release/row['file']).exists() and row['file']=='backend/src/security/reader-access.js') if row['beforeSha256'] is None else hashlib.sha256((release/row['file']).read_bytes()).hexdigest()==row['beforeSha256'],'installed_source_mismatch:'+row['file'])
 need(run(['/usr/bin/node','--version']).stdout.startswith('v24.'),'node24_required');need(' 16.' in run([PG+'postgres','--version']).stdout,'pg16_required')
 tag=secrets.token_hex(6);base=ROOT/('dev-reader-final-native-'+tag);need(not base.exists(),'test_path_exists');base.mkdir(mode=0o700);account=pwd.getpwnam('postgres');os.chown(base,account.pw_uid,account.pw_gid)
 app=base/'app';shutil.copytree(release,app);(app/'backend/test').mkdir(exist_ok=True);(app/'backend/scripts').mkdir(exist_ok=True)
 for row in bundle['patches']:
  target=app/row['file'];target.parent.mkdir(parents=True,exist_ok=True);target.write_text(row['content'])
 for name,content in bundle['tests'].items():
  need(name in ["reader-access.test.js","reader-config.test.js","reader-postgres.integration.test.js","dev-cors.test.js","hikvision.test.js","isapi-cache.test.js"],'test_out_of_scope');(app/'backend/test'/name).write_text(content)
 for name,content in bundle['support'].items():
  need(name in ["backend/test/helpers/dvr-inventory-fixture.js","backend/src/config/cors.js","backend/test/fixtures/service-test-cert.pem","backend/test/fixtures/service-test-key.pem"],'support_out_of_scope');target=app/name;target.parent.mkdir(parents=True,exist_ok=True);target.write_text(content)
 (app/'backend/scripts/test-replacement.cjs').write_text("module.exports={assertTestDatabase:v=>{if(!/^laplata_it_monitor_test_514_[a-f0-9]{12}$/.test(v))throw Error('Isolated DB required');return v;}};")
 for name in ['data','socket','tmp']:(base/name).mkdir(mode=0o700);os.chown(base/name,account.pw_uid,account.pw_gid)
 unit='laplata-dev-reader-final-test-'+tag
 props=['--property=User=postgres','--property=Group=postgres','--property=PrivateNetwork=yes','--property=NoNewPrivileges=yes','--property=ProtectSystem=strict','--property=ProtectHome=yes','--property=CPUQuota=25%','--property=MemoryMax=384M','--property=MemorySwapMax=0','--property=TasksMax=96','--property=ReadWritePaths='+str(base),'--property=InaccessiblePaths=/etc/la-plata-it-monitor-pilot /opt/la-plata-it-monitor-pilot /run/postgresql /var/lib/postgresql','--property=IOReadBandwidthMax=/dev/block/8:0 10000000','--property=IOWriteBandwidthMax=/dev/block/8:0 5000000','--property=RuntimeMaxSec=600']
 started=False;output='';passed=False;totals={}
 try:
  run(['systemd-run','--quiet','--wait','--pipe','--collect','--unit='+unit+'-init',*props,PG+'initdb','-D',base/'data','-U','clock5_fixture','--auth-local=trust','--auth-host=trust','--no-locale','--encoding=UTF8'],180)
  run(['systemd-run','--quiet','--collect','--unit='+unit+'-pg',*props,PG+'postgres','-D',base/'data','-k',base/'socket','-h','127.0.0.1','-p','55434','-c','shared_buffers=16MB','-c','max_connections=32','-c','timezone=UTC']);started=True
  for _ in range(100):
   if run([PG+'pg_isready','-h',base/'socket','-p','55434','-U','clock5_fixture'],check=False).returncode==0:break
   time.sleep(.2)
  db='laplata_it_monitor_test_514_'+secrets.token_hex(6);run([PG+'createdb','-h',base/'socket','-p','55434','-U','clock5_fixture',db])
  reader_file=base/'reader-root.json';reader_file.write_text('{"version":1}');os.chown(reader_file,0,account.pw_gid);os.chmod(reader_file,0o640);reader_hash=hashlib.sha256(reader_file.read_bytes()).hexdigest()
  env={'TEST_READER_CONFIG_FILE':str(reader_file),'TEST_READER_CONFIG_SHA256':reader_hash,'PGHOST':'127.0.0.1','PGPORT':'55434','PGUSER':'clock5_fixture','PGPASSWORD':'FICTITIOUS_CLOCK5_ONLY','PGDATABASE':db,'PGSSL':'false','NODE_ENV':'test','TEST_REPLACEMENT_E2E':'1','TEST_DIAGNOSTICS_POSTGRES':'1','TEST_INVENTORY_POSTGRES':'1','TEST_READER_POSTGRES':'1','TEST_POSTGRES':'1','REPLACEMENT_TEST_DATABASE':db,'ISAPI_ALLOWED_TARGETS':'[]','ISAPI_DISCOVERY_TARGETS':'[]','TMPDIR':str(base/'tmp')}
  r=run(['systemd-run','--quiet','--wait','--pipe','--collect','--unit='+unit+'-tests',*props,'--property=JoinsNamespaceOf='+unit+'-pg.service','--property=WorkingDirectory='+str(app),*['--setenv='+k+'='+v for k,v in env.items()],'/usr/bin/node','--test','--test-reporter=tap','--test-concurrency=1',*['backend/test/'+name for name in bundle['tests']]],480,False)
  output=r.stdout+r.stderr;totals={k:int(v) for k,v in re.findall(r'^# (tests|pass|fail|skipped) (\d+)$',r.stdout,re.M)};passed=r.returncode==0 and totals.get('fail')==0 and totals.get('skipped')==0 and totals.get('pass',0)>=30
 finally:
  run(['systemctl','stop',unit+'-tests.service'],check=False)
  if started:run(['systemctl','stop',unit+'-pg.service'],45)
  need(not (base/'data/postmaster.pid').exists(),'test_pg_still_running');need(base.parent==ROOT and base.name=='dev-reader-final-native-'+tag and not base.is_symlink(),'unsafe_cleanup');shutil.rmtree(base)
 report={'at':datetime.datetime.now(datetime.timezone.utc).isoformat(),'passed':passed,'totals':totals,'privateNetwork':True,'productionModified':False,'protectedProfile':True,'excludedPlatformTests':[],'protectedTransportSha256':'5aab9b8fbb618640b5d652f6d5fd6ace1234bc074636af8025ff400402c8ea09','temporaryClusterRemoved':True,'postgresMajor':16,'nodeMajor':24,'patchHashes':{r['file']:hashlib.sha256(r['content'].encode()).hexdigest() for r in bundle['patches']}}
 out=ROOT/'dev-reader-final-validation-20261123';out.mkdir(mode=0o700,exist_ok=True);(out/'NATIVE.tap').write_text(output);(out/'NATIVE.json').write_text(json.dumps(report,indent=2));os.chmod(out/'NATIVE.tap',0o600);os.chmod(out/'NATIVE.json',0o600)
 need(P('/opt/la-plata-it-monitor-pilot/current').resolve()==release,'production_release_changed');need(run(['systemctl','is-active','la-plata-it-monitor-pilot.service']).stdout.strip()=='active','backend_changed');print(json.dumps(report),flush=True)
 if not passed:print(output[-10000:],flush=True)

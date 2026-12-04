import os,sys,json,pathlib,subprocess,datetime,hashlib,time,shutil,pwd,socket
P=pathlib.Path
ROOT=P('/opt/la-plata-it-monitor-pilot');WORK=ROOT/'validation-6522';ADMIN=P('/etc/la-plata-it-monitor-pilot/admin');PRIVATE=ADMIN.parent/'private';TOOLS=ROOT/'tools/production-6518';ENV={'PATH':'/usr/sbin:/usr/bin:/sbin:/bin','LANG':'C.UTF-8','SYSTEMD_PAGER':'cat'}
def digest(p):return hashlib.sha256(P(p).read_bytes()).hexdigest()
def run(args,stdin=None,timeout=45,env=None):
 r=subprocess.run(args,input=stdin,capture_output=True,text=True,timeout=timeout,env=env or ENV)
 return {'code':r.returncode,'out':r.stdout.strip(),'err':r.stderr.strip()}
def ok(args,label,**kw):
 r=run(args,**kw)
 if r['code']:raise RuntimeError(label+':exit_'+str(r['code']))
 return r['out']
def stamp():return datetime.datetime.now(datetime.timezone.utc).isoformat()
def write(p,data,mode=0o600,uid=0,gid=0):
 if not isinstance(data,(str,bytes)):data=json.dumps(data,indent=2)
 if isinstance(data,str):data=data.encode()
 fd=os.open(p,os.O_WRONLY|os.O_CREAT|os.O_EXCL|os.O_NOFOLLOW,mode)
 with os.fdopen(fd,'wb') as f:f.write(data);f.flush();os.fsync(f.fileno())
 os.chown(p,uid,gid);os.chmod(p,mode)
def event(v):
 with open(WORK/'events.jsonl','a') as f:f.write(json.dumps({'at':stamp(),'event':v})+'\n');f.flush();os.fsync(f.fileno())
def state():return json.loads((WORK/'STATE.json').read_bytes())
def store(s):
 n=WORK/'STATE.next';write(n,s);os.replace(n,WORK/'STATE.json')
def helper():
 p=ROOT/'provisioning-6520/provision_server.py'
 # In 6520 the executing file was retained as this root-owned artifact.
 if not p.exists():p=P('/home/lpsupp/la-plata-6520-upload/provision_server.py')
 ns={'__name__':'verified6520','__file__':str(p)}
 if digest(p)!='91ed768e22ce81e6ad00a315927e51185a88d1c987168b2f1f52a6bdb5e512f9':raise RuntimeError('helper_integrity')
 exec(compile(p.read_bytes(),str(p),'exec'),ns);return ns

def preflight():
 if WORK.exists():raise RuntimeError('phase_directory_already_exists')
 WORK.mkdir(mode=0o700);write(WORK/'PLAN.json',{'at':stamp(),'stage':'6.5.22','authorized':'temporary_backend_after_restore_io_nft_tls','networkPersistence':'only_own_systemd_network_unit','monitoring':False,'realIsapi':False})
 h=helper();baseline=h['base_helpers']()['baseline']();sql=h['role_snapshot']();a=json.loads((ADMIN/'host-approval.json').read_bytes())
 if run(['systemctl','is-active','la-plata-it-monitor-pilot.service'])['out']!='inactive':raise RuntimeError('backend_not_stopped')
 if run(['systemctl','is-enabled','la-plata-it-monitor-pilot.service'])['out']!='disabled':raise RuntimeError('autostart_not_disabled')
 if run(['nft','list','table','inet','laplata_monitor_pilot'])['code']==0:raise RuntimeError('table_unexpected')
 units=list(P('/etc/systemd/system').glob('*pilot*.service'))+[P('/etc/systemd/system/la-plata-it-monitor-pilot-guard.timer'),P('/etc/systemd/system/laplatamonitor-pilot.slice')]
 ok(['systemd-analyze','verify',*[str(x) for x in units]],'unit_syntax')
 d=json.loads((ROOT/'deployment.json').read_bytes());m=json.loads((ROOT/'manifests'/(d['id']+'.json')).read_bytes())
 for f in m['files']:
  name=f['file'];target=ROOT/'tools'/name[6:] if name.startswith('linux/') else (ROOT/'current').resolve()/name[8:]
  if '..' in P(name).parts or digest(target)!=f['sha256']:raise RuntimeError('manifest_mismatch')
 if digest('/usr/bin/node')!=a['nodeSha256'] or a['transport']!='blocked':raise RuntimeError('node_or_policy')
 ledger=h['pgjson']("SELECT json_agg(json_build_object('name',name,'checksum',checksum) ORDER BY name) FROM schema_migrations",db=h['DB'])
 if ledger!=h['state']()['phases']['database']['ledger']:raise RuntimeError('migration_ledger')
 runtime=h['pgjson']("SELECT json_build_object('global',(SELECT enabled FROM monitoring_control WHERE id=1),'devices',(SELECT count(*) FROM devices),'enabledDevices',(SELECT count(*) FROM devices WHERE enabled),'enabledBranches',(SELECT count(*) FROM branches WHERE enabled),'checks',(SELECT count(*) FROM checks),'credentials',(SELECT count(*) FROM device_credentials),'targets',(SELECT count(*) FROM device_manual_isapi_targets WHERE revoked_at IS NULL),'leases',(SELECT count(*) FROM device_monitoring WHERE lease_until>now()))",db=h['DB'],user='lp_monitor_pilot_runtime')
 if runtime!={'global':False,'devices':1,'enabledDevices':0,'enabledBranches':0,'checks':0,'credentials':0,'targets':0,'leases':0}:raise RuntimeError('pilot_database_state')
 for folder in [ADMIN,PRIVATE]:
  for f in folder.iterdir():
   if f.is_file():
    st=f.stat()
    if st.st_uid!=0 or st.st_mode&0o027 or folder==ADMIN and st.st_mode&0o077:raise RuntimeError('secret_permissions')
 for kind,value in [('-verify_ip','127.0.0.1'),('-verify_hostname','monitor-pilot-backend.internal')]:ok(['openssl','verify','-CAfile',str(PRIVATE/'backend-ca.pem'),kind,value,str(PRIVATE/'server-cert.pem')],'tls_names')
 ok(['openssl','x509','-in',str(PRIVATE/'server-cert.pem'),'-noout','-checkend','86400'],'certificate_expiry')
 if datetime.datetime.fromisoformat(a['expiresAt'])<=datetime.datetime.now(datetime.timezone.utc)+datetime.timedelta(hours=1):raise RuntimeError('policy_expiry')
 backups=[]
 for file,expected in [('initial-6520.dump.cms','4879fdeebc3eb3b534ac89d523adb84d016313b019c186870c872cacdc3eac69'),('20261104T141434812Z-173b22f2.dump.cms','22a573ecab389a2331392a1f933711d5a187cbb161b898ddf9d531ee002077d5')]:
  f=P('/var/backups/la-plata-it-monitor-pilot')/file
  if digest(f)!=expected:raise RuntimeError('backup_hash')
  backups.append({'file':str(f),'sha256':expected})
 account=pwd.getpwnam('laplata-monitor')
 if account.pw_uid!=999 or account.pw_shell!='/usr/sbin/nologin':raise RuntimeError('account')
 result={'kernel':os.uname().release,'filesVerified':len(m['files']),'migrations':len(ledger),'tlsNamesAndLifetimeVerified':True,'policyExpiresAt':a['expiresAt'],'backups':backups,'database':runtime,'nodeVerified':True,'accountNologin':True,'externalKeyCustodyVerified':False}
 store({'stage':'6.5.22','at':stamp(),'baseline':baseline,'oldSql':sql,'phases':{'preflight':result}});event('preflight_passed_before_mutations');return result

def io():
 event('bounded_native_io_only_own_file_4MiB_each_direction')
 h=helper();before=h['pg_io_state']();folder=P('/var/lib/la-plata-it-monitor-pilot/validation-6522');folder.mkdir(mode=0o700)
 script=WORK/'io-probe.py';write(script,h['IO_HELPER'].replace('/var/lib/la-plata-it-monitor-pilot/validation-6520',str(folder)))
 args=['systemd-run','--quiet','--wait','--pipe','--collect','--unit=laplata-monitor-io-6522','--property=RuntimeMaxSec=40','--property=TimeoutStopSec=5','--property=CPUQuota=10%','--property=MemoryMax=64M','--property=MemorySwapMax=0','--property=TasksMax=16','--property=IOAccounting=yes','--property=IOReadBandwidthMax=/dev/block/8:0 1048576','--property=IOWriteBandwidthMax=/dev/block/8:0 1048576','--property=NoNewPrivileges=yes','--property=ProtectSystem=strict','--property=ProtectControlGroups=yes','--property=PrivateTmp=yes','--property=ReadWritePaths='+str(folder),'python3','-I','-B',str(script)]
 r=json.loads(ok(args,'native_io_probe',timeout=55))
 if not r['throttlingObserved'] or '8:0 rbps=1048576 wbps=1048576' not in r['limits']['io.max']:raise RuntimeError('io_limits_not_effective')
 after=h['pg_io_state']()
 if before!=after or (folder/'direct-io.bin').exists():raise RuntimeError('io_postcondition')
 folder.rmdir();return {'result':r,'kernel':os.uname().release,'postgresLimitsUnchanged':True,'temporaryFileRemoved':True,'postgresBefore':before,'postgresAfter':after}
def restore():
 event('restore_only_independent_private_network_unix_socket_cluster')
 base=P('/var/lib/la-plata-it-monitor-pilot/restore-6522');base.mkdir(mode=0o700);os.chown(base,999,988)
 sock=base/'socket';sock.mkdir(mode=0o700);os.chown(sock,999,988);data=base/'data'
 props=['--property=User=laplata-monitor','--property=Group=laplata-monitor','--property=CPUQuota=25%','--property=MemoryMax=256M','--property=MemorySwapMax=0','--property=TasksMax=48','--property=PrivateNetwork=yes','--property=ProtectSystem=strict','--property=NoNewPrivileges=yes','--property=ReadWritePaths='+str(base),'--property=IOReadBandwidthMax=/dev/block/8:0 10000000','--property=IOWriteBandwidthMax=/dev/block/8:0 5000000']
 init=['systemd-run','--quiet','--wait','--pipe','--collect','--unit=laplata-restore-6522-init','--property=RuntimeMaxSec=120',*props,'/usr/lib/postgresql/16/bin/initdb','-D',str(data),'-U','lp_restore_6522','--auth-local=trust','--auth-host=reject','--no-locale','--encoding=UTF8']
 unit='laplata-restore-6522.service';started=False;verified=False;report={}
 def sql(text,db='postgres'):
  return ok(['/usr/bin/psql','-X','-w','-qAt','-v','ON_ERROR_STOP=1','-h',str(sock),'-p','55421','-U','lp_restore_6522','-d',db],'restore_sql',stdin=text)
 try:
  ok(init,'restore_init',timeout=150)
  ok(['systemd-run','--quiet','--collect','--unit='+unit,'--property=RuntimeMaxSec=240',*props,'/usr/lib/postgresql/16/bin/postgres','-D',str(data),'-c','listen_addresses=','-c','unix_socket_directories='+str(sock),'-c','unix_socket_permissions=0700','-p','55421','-c','shared_buffers=16MB','-c','max_connections=8','-c','timezone=UTC'],'restore_start');started=True
  for _ in range(40):
   if run(['/usr/bin/pg_isready','-h',str(sock),'-p','55421','-U','lp_restore_6522'])['code']==0:break
   time.sleep(.25)
  identity=json.loads(sql("SELECT json_build_object('systemId',system_identifier::text,'dataDirectory',current_setting('data_directory'),'listen',current_setting('listen_addresses'),'port',current_setting('port')) FROM pg_control_system()"))
  if identity['dataDirectory']!=str(data) or identity['listen']!='' or identity['port']!='55421':raise RuntimeError('restore_identity')
  h=helper();oper=h['pgjson']("SELECT json_build_object('systemId',system_identifier::text) FROM pg_control_system()")
  if identity['systemId']==oper['systemId']:raise RuntimeError('restore_same_cluster')
  db='laplata_monitor_restore_652200000001';sql('CREATE DATABASE '+db)
  dec=subprocess.Popen(['openssl','cms','-decrypt','-binary','-inform','DER','-in','/var/backups/la-plata-it-monitor-pilot/20261104T141434812Z-173b22f2.dump.cms','-recip',str(ADMIN/'backup-recipient.pem'),'-inkey',str(ADMIN/'backup-restore.key')],stdout=subprocess.PIPE,stderr=subprocess.PIPE,env=ENV)
  res=subprocess.Popen(['/usr/lib/postgresql/16/bin/pg_restore','-h',str(sock),'-p','55421','-U','lp_restore_6522','-d',db,'--single-transaction','--exit-on-error','--no-owner','--no-privileges'],stdin=dec.stdout,stdout=subprocess.PIPE,stderr=subprocess.PIPE,env=ENV);dec.stdout.close();_,err=res.communicate(timeout=100);dec.wait(timeout=10)
  if dec.returncode or res.returncode:raise RuntimeError('restore_pipeline')
  ledger=json.loads(sql("SELECT json_agg(json_build_object('name',name,'checksum',checksum) ORDER BY name) FROM schema_migrations",db))
  if ledger!=h['state']()['phases']['database']['ledger']:raise RuntimeError('restored_ledger')
  tables=json.loads(sql("SELECT json_agg(tablename ORDER BY tablename) FROM pg_tables WHERE schemaname='public'",db))
  rows={t:int(sql('SELECT count(*) FROM public."'+t+'"',db)) for t in tables}
  original={t:int(h['pg']('SELECT count(*) FROM public."'+t+'"',db=h['DB'])['out']) for t in tables}
  if rows!=original:raise RuntimeError('restored_counts')
  if sql('SELECT enabled::text FROM monitoring_control WHERE id=1',db)!='false':raise RuntimeError('restore_monitoring_not_disabled')
  bad=sql("BEGIN;UPDATE monitoring_control SET enabled=true WHERE id=1;ROLLBACK;",db) if False else run(['/usr/bin/psql','-X','-w','-qAt','-v','ON_ERROR_STOP=1','-h',str(sock),'-p','55421','-U','lp_restore_6522','-d',db],stdin='UPDATE monitoring_control SET enabled=true WHERE id=1;')
  if bad['code']==0:raise RuntimeError('restore_constraint_missing')
  report={'restored':True,'independentSystemId':True,'tcpDisabled':True,'privateNetwork':True,'database':db,'migrationCount':len(ledger),'tableCount':len(tables),'allRowCountsMatch':True,'rowCounts':rows,'monitoringDisabled':True,'activationConstraintEnforced':True,'credentialsCount':rows.get('device_credentials'),'noDvrTraffic':True,'plaintextDumpWritten':False}
  verified=True
 finally:
  if started:ok(['systemctl','stop',unit],'stop_restore',timeout=45)
  if base.resolve()!=P('/var/lib/la-plata-it-monitor-pilot/restore-6522') or base.is_symlink():raise RuntimeError('cleanup_scope')
  if not (data/'postmaster.pid').exists():shutil.rmtree(base);report['temporaryDirectoryRemoved']=True
  else:raise RuntimeError('restore_still_running')
  report['unitStopped']=True
 if not verified:raise RuntimeError('restore_unverified')
 return report
def network():
 event('apply_only_uid999_table_with_temporary_rollback_timer')
 nft=ADMIN/'monitor.nft';c=json.loads((ADMIN/'host-approval.json').read_bytes());p=json.loads((PRIVATE/'pilot.json').read_bytes())
 if c['transport']!='blocked' or p['transport']!='blocked':raise RuntimeError('transport_not_blocked')
 if run(['nft','list','table','inet','laplata_monitor_pilot'])['code']==0:raise RuntimeError('table_collision')
 ok(['nft','--check','--file',str(nft)],'nft_check')
 for src in [ADMIN/'host-approval.json',PRIVATE/'pilot.json']:
  before=WORK/(src.name+'.before')
  if before.exists():
   if before.read_bytes()!=src.read_bytes():raise RuntimeError('network_config_changed_since_rollback')
  else:write(before,src.read_bytes())
 rollback='laplata-nft-6522-rollback-'+str(time.time_ns())
 ok(['systemd-run','--quiet','--unit='+rollback,'--on-active=90s','/usr/sbin/nft','delete','table','inet','laplata_monitor_pilot'],'schedule_nft_rollback')
 applied=False;passed=False
 try:
  ok(['nft','--file',str(nft)],'nft_apply');applied=True
  # Scope is the previously approved UID and own local port. No DVR probe.
  script="import socket,json,time; out={};\nfor name,host,port,family in [('pg_allowed','127.0.0.1',5432,socket.AF_INET),('other_loopback_denied','127.0.0.1',22,socket.AF_INET),('ipv6_denied','::1',22,socket.AF_INET6),('server_ssh_denied','10.0.111.140',22,socket.AF_INET)]:\n s=socket.socket(family);s.settimeout(1);t=time.monotonic();code=s.connect_ex((host,port));out[name]={'code':code,'ms':round((time.monotonic()-t)*1000,2)};s.close()\nprint(json.dumps(out))"
  probes=json.loads(ok(['runuser','-u','laplata-monitor','--','python3','-I','-B','-c',script],'uid_packet_probes'))
  write(WORK/('network-probes-'+str(time.time_ns())+'.json'),probes)
  if probes['pg_allowed']['code']!=0 or any(probes[k]['code']==0 or probes[k]['ms']>900 for k in probes if k!='pg_allowed'):raise RuntimeError('nft_packet_scope')
  ok(['python3','-I','-B','-c',"import socket;s=socket.create_connection(('127.0.0.1',22),1);s.close()"],'other_uid_ssh_preserved')
  table=ok(['nft','-j','-nn','list','table','inet','laplata_monitor_pilot'],'table_read')
  normalized=ok(['/usr/bin/node','-e',"const N=require(process.argv[1]);console.log(N.hash(N.normalized(require('fs').readFileSync(0,'utf8'))))",str(TOOLS/'network.cjs')],'nft_normalize',stdin=table)
  c['nftSha256']=normalized;c['approvalReference']='ETAPA_6.5.22_ARRANQUE_TEMPORAL_TRANSPORTE_BLOQUEADO';p['approvalReference']=c['approvalReference']
  # Expiry remains the existing bounded authorization, not extended silently.
  for file,value in [(ADMIN/'host-approval.json',c),(PRIVATE/'pilot.json',p)]:
   mode=file.stat().st_mode&0o777;gid=file.stat().st_gid;temp=file.with_name(file.name+'.6522');write(temp,value,mode,gid=gid);os.replace(temp,file)
  ok(['/usr/bin/node',str(TOOLS/'profile/ensure-network.cjs')],'ensure_exact_table')
  passed=True
  return {'table':'inet laplata_monitor_pilot','applied':True,'transport':'blocked','probes':probes,'otherUidSshPreserved':True,'approvedHash':normalized,'dvrTargets':0,'generalRulesNotModified':True}
 finally:
  ok(['systemctl','stop',rollback+'.timer'],'cancel_rollback_timer')
  if applied and not passed:
   run(['nft','delete','table','inet','laplata_monitor_pilot'])
   for file in [ADMIN/'host-approval.json',PRIVATE/'pilot.json']:
    temp=file.with_name(file.name+'.rollback');write(temp,(WORK/(file.name+'.before')).read_bytes(),file.stat().st_mode&0o777,gid=file.stat().st_gid);os.replace(temp,file)

def persistence():
 event('persist_only_own_network_unit_no_backend_enable')
 unit='la-plata-it-monitor-pilot-network.service';link=P('/etc/systemd/system/multi-user.target.wants')/unit
 if link.exists() or link.is_symlink():raise RuntimeError('unexpected_network_boot_link')
 text=P('/etc/systemd/system/'+unit).read_text()
 if 'ensure-network.cjs' not in text or 'RemainAfterExit=yes' not in text or 'ExecStop=' in text:raise RuntimeError('network_unit_not_reviewed')
 ok(['systemctl','add-wants','multi-user.target',unit],'persist_own_network')
 if not link.is_symlink() or link.resolve()!=P('/etc/systemd/system/'+unit):raise RuntimeError('own_link_invalid')
 if run(['pgrep','-u','999'])['code']!=1:raise RuntimeError('technical_uid_has_processes_before_network_recreation')
 ok(['nft','delete','table','inet','laplata_monitor_pilot'],'remove_only_tested_own_table')
 ok(['systemctl','start',unit],'start_own_network',timeout=45)
 ok(['systemctl','start','la-plata-it-monitor-pilot-guard.service'],'prestart_guard',timeout=60)
 status=json.loads(P('/run/la-plata-it-monitor-pilot/status.json').read_bytes())
 if status.get('ok') is not True:raise RuntimeError('guard_rejected')
 if run(['systemctl','is-enabled','la-plata-it-monitor-pilot.service'])['out']!='disabled':raise RuntimeError('backend_was_enabled')
 return {'networkBootLink':str(link),'networkEnabled':run(['systemctl','is-enabled',unit])['out'],'backendEnabled':False,'guardAttestation':status,'effectiveLimitsVerifiedByGuard':True,'networkTableRecreatedByOwnUnit':True}

def start():
 event('temporary_backend_start_after_all_required_checks')
 try:
  ok(['systemctl','start','la-plata-it-monitor-pilot.service'],'backend_start',timeout=90)
  for attempt in range(10):
   probe=run(['/usr/bin/node',str(TOOLS/'health.cjs')],timeout=8)
   if probe['code']==0:break
   time.sleep(.5)
  if probe['code']!=0:raise RuntimeError('readiness_deadline')
  health=json.loads(probe['out'])
  if health!={'ready':True,'scheduler_status':'disabled','tlsVerified':True}:raise RuntimeError('health_contract')
  return {'health':health,'autostartEnabled':False,'temporaryStart':True}
 except:
  run(['systemctl','stop','la-plata-it-monitor-pilot.service','la-plata-it-monitor-pilot-guard.timer'],timeout=70);raise

if __name__=='__main__':
 action=sys.argv[1]
 try:
  if action=='preflight':result=preflight()
  else:
   s=state();order=['preflight','restore','io','network','persistence','start'];index=order.index(action)
   if action in s['phases'] or any(x not in s['phases'] for x in order[:index]):raise RuntimeError('phase_order_or_already_complete')
   result=globals()[action]();s['phases'][action]=result;store(s);event(action+'_passed')
  print(json.dumps({'phase':action,'result':result}))
 except Exception as error:
  if WORK.exists():event(action+'_failed:'+type(error).__name__+':'+str(error)[:140])
  run(['systemctl','stop','la-plata-it-monitor-pilot.service','la-plata-it-monitor-pilot-guard.timer'],timeout=70)
  print(json.dumps({'phase':action,'failed':True,'reason':str(error)[:140]}));sys.exit(1)

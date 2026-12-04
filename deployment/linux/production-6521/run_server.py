import os,sys,json,pathlib,subprocess,datetime,hashlib,time,shutil,pwd,socket
P=pathlib.Path
ROOT=P('/opt/la-plata-it-monitor-pilot');WORK=ROOT/'validation-6521';ADMIN=P('/etc/la-plata-it-monitor-pilot/admin');PRIVATE=ADMIN.parent/'private';TOOLS=ROOT/'tools/production-6518';ENV={'PATH':'/usr/sbin:/usr/bin:/sbin:/bin','LANG':'C.UTF-8','SYSTEMD_PAGER':'cat'}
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
 if WORK.exists():raise RuntimeError('validation_already_exists')
 WORK.mkdir(mode=0o700);write(WORK/'PLAN.json',{'at':stamp(),'authorized':'ETAPA_6.5.21','temporaryStart':True,'noAutomaticMonitoring':True,'noDvrCredentials':True,'onlyOwnNftTable':True})
 h=helper();s0=h['state']();baseline=h['base_helpers']()['baseline']()
 if run(['systemctl','is-active','la-plata-it-monitor-pilot.service'])['out']!='inactive':raise RuntimeError('backend_not_stopped')
 if run(['nft','list','table','inet','laplata_monitor_pilot'])['code']==0:raise RuntimeError('unexpected_pilot_table')
 if s0.get('guardFix',{}).get('afterSha256')!=digest(TOOLS/'profile/guard.cjs'):raise RuntimeError('guard_integrity')
 if digest('/var/backups/la-plata-it-monitor-pilot/initial-6520.dump.cms')!='4879fdeebc3eb3b534ac89d523adb84d016313b019c186870c872cacdc3eac69':raise RuntimeError('backup_integrity')
 ledger=h['pgjson']("SELECT json_agg(json_build_object('name',name,'checksum',checksum) ORDER BY name) FROM schema_migrations",db=h['DB'])
 if ledger!=s0['phases']['database']['ledger']:raise RuntimeError('ledger_changed')
 tls=ok(['openssl','verify','-CAfile',str(PRIVATE/'backend-ca.pem'),'-verify_ip','127.0.0.1',str(PRIVATE/'server-cert.pem')],'tls_verify')
 ok(['openssl','x509','-in',str(PRIVATE/'server-cert.pem'),'-noout','-checkend','86400'],'tls_expiration')
 units=sorted(str(x) for x in P('/etc/systemd/system').glob('*pilot*.service'))+[str(P('/etc/systemd/system/la-plata-it-monitor-pilot-guard.timer')),str(P('/etc/systemd/system/laplatamonitor-pilot.slice'))]
 ok(['systemd-analyze','verify',*units],'systemd_syntax')
 secretModes={}
 for d in [PRIVATE,ADMIN]:
  for p in d.iterdir():
   if p.is_file():
    st=p.stat();secretModes[d.name+'/'+p.name]={'mode':oct(st.st_mode&0o777),'uid':st.st_uid,'gid':st.st_gid}
    if st.st_uid!=0 or st.st_mode&0o007 or st.st_mode&0o022:raise RuntimeError('secret_permissions')
 s={'at':stamp(),'baseline':baseline,'oldSql':h['role_snapshot'](),'phases':{},'preflight':{'ledgerMatches':True,'migrationCount':len(ledger),'tlsVerified':True,'secretModes':secretModes,'accountShell':pwd.getpwnam('laplata-monitor').pw_shell,'backupHashValid':True}}
 store(s);event('preflight_passed');return s['preflight']
def restore():
 event('restore_only_independent_private_network_unix_socket_cluster')
 base=P('/var/lib/la-plata-it-monitor-pilot/restore-6521');base.mkdir(mode=0o700);os.chown(base,999,988)
 sock=base/'socket';sock.mkdir(mode=0o700);os.chown(sock,999,988);data=base/'data'
 props=['--property=User=laplata-monitor','--property=Group=laplata-monitor','--property=CPUQuota=25%','--property=MemoryMax=256M','--property=MemorySwapMax=0','--property=TasksMax=48','--property=PrivateNetwork=yes','--property=ProtectSystem=strict','--property=NoNewPrivileges=yes','--property=ReadWritePaths='+str(base),'--property=IOReadBandwidthMax=/dev/block/8:0 10000000','--property=IOWriteBandwidthMax=/dev/block/8:0 5000000']
 init=['systemd-run','--quiet','--wait','--pipe','--collect','--unit=laplata-restore-6521-init','--property=RuntimeMaxSec=120',*props,'/usr/lib/postgresql/16/bin/initdb','-D',str(data),'-U','lp_restore_6521','--auth-local=trust','--auth-host=reject','--no-locale','--encoding=UTF8']
 unit='laplata-restore-6521.service';started=False;verified=False;report={}
 def sql(text,db='postgres'):
  return ok(['/usr/bin/psql','-X','-w','-qAt','-v','ON_ERROR_STOP=1','-h',str(sock),'-p','55421','-U','lp_restore_6521','-d',db],'restore_sql',stdin=text)
 try:
  ok(init,'restore_init',timeout=150)
  ok(['systemd-run','--quiet','--collect','--unit='+unit,'--property=RuntimeMaxSec=240',*props,'/usr/lib/postgresql/16/bin/postgres','-D',str(data),'-c','listen_addresses=','-c','unix_socket_directories='+str(sock),'-c','unix_socket_permissions=0700','-p','55421','-c','shared_buffers=16MB','-c','max_connections=8','-c','timezone=UTC'],'restore_start');started=True
  for _ in range(40):
   if run(['/usr/bin/pg_isready','-h',str(sock),'-p','55421','-U','lp_restore_6521'])['code']==0:break
   time.sleep(.25)
  identity=json.loads(sql("SELECT json_build_object('systemId',system_identifier::text,'dataDirectory',current_setting('data_directory'),'listen',current_setting('listen_addresses'),'port',current_setting('port')) FROM pg_control_system()"))
  if identity['dataDirectory']!=str(data) or identity['listen']!='' or identity['port']!='55421':raise RuntimeError('restore_identity')
  h=helper();oper=h['pgjson']("SELECT json_build_object('systemId',system_identifier::text) FROM pg_control_system()")
  if identity['systemId']==oper['systemId']:raise RuntimeError('restore_same_cluster')
  db='laplata_monitor_restore_652100000001';sql('CREATE DATABASE '+db)
  dec=subprocess.Popen(['openssl','cms','-decrypt','-binary','-inform','DER','-in','/var/backups/la-plata-it-monitor-pilot/initial-6520.dump.cms','-recip',str(ADMIN/'backup-recipient.pem'),'-inkey',str(ADMIN/'backup-restore.key')],stdout=subprocess.PIPE,stderr=subprocess.PIPE,env=ENV)
  res=subprocess.Popen(['/usr/lib/postgresql/16/bin/pg_restore','-h',str(sock),'-p','55421','-U','lp_restore_6521','-d',db,'--single-transaction','--exit-on-error','--no-owner','--no-privileges'],stdin=dec.stdout,stdout=subprocess.PIPE,stderr=subprocess.PIPE,env=ENV);dec.stdout.close();_,err=res.communicate(timeout=100);dec.wait(timeout=10)
  if dec.returncode or res.returncode:raise RuntimeError('restore_pipeline')
  ledger=json.loads(sql("SELECT json_agg(json_build_object('name',name,'checksum',checksum) ORDER BY name) FROM schema_migrations",db))
  if ledger!=h['state']()['phases']['database']['ledger']:raise RuntimeError('restored_ledger')
  tables=json.loads(sql("SELECT json_agg(tablename ORDER BY tablename) FROM pg_tables WHERE schemaname='public'",db))
  rows={t:int(sql('SELECT count(*) FROM public."'+t+'"',db)) for t in tables}
  original={t:int(h['pg']('SELECT count(*) FROM public."'+t+'"',db=h['DB'])['out']) for t in tables}
  if rows!=original:raise RuntimeError('restored_counts')
  if sql('SELECT enabled::text FROM monitoring_control WHERE id=1',db)!='false':raise RuntimeError('restore_monitoring_not_disabled')
  bad=sql("BEGIN;UPDATE monitoring_control SET enabled=true WHERE id=1;ROLLBACK;",db) if False else run(['/usr/bin/psql','-X','-w','-qAt','-v','ON_ERROR_STOP=1','-h',str(sock),'-p','55421','-U','lp_restore_6521','-d',db],stdin='UPDATE monitoring_control SET enabled=true WHERE id=1;')
  if bad['code']==0:raise RuntimeError('restore_constraint_missing')
  report={'restored':True,'independentSystemId':True,'tcpDisabled':True,'privateNetwork':True,'database':db,'migrationCount':len(ledger),'tableCount':len(tables),'allRowCountsMatch':True,'rowCounts':rows,'monitoringDisabled':True,'activationConstraintEnforced':True,'credentialsCount':rows.get('device_credentials'),'noDvrTraffic':True,'plaintextDumpWritten':False}
  verified=True
 finally:
  if started:ok(['systemctl','stop',unit],'stop_restore',timeout=45)
  if base.resolve()!=P('/var/lib/la-plata-it-monitor-pilot/restore-6521') or base.is_symlink():raise RuntimeError('cleanup_scope')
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
 rollback='laplata-nft-6521-rollback-'+str(time.time_ns())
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
  c['nftSha256']=normalized;c['approvalReference']='ETAPA_6.5.21_ARRANQUE_TEMPORAL_TRANSPORTE_BLOQUEADO';p['approvalReference']=c['approvalReference']
  # Expiry remains the existing bounded authorization, not extended silently.
  for file,value in [(ADMIN/'host-approval.json',c),(PRIVATE/'pilot.json',p)]:
   mode=file.stat().st_mode&0o777;gid=file.stat().st_gid;temp=file.with_name(file.name+'.6521');write(temp,value,mode,gid=gid);os.replace(temp,file)
  ok(['/usr/bin/node',str(TOOLS/'profile/ensure-network.cjs')],'ensure_exact_table')
  passed=True
  return {'table':'inet laplata_monitor_pilot','applied':True,'transport':'blocked','probes':probes,'otherUidSshPreserved':True,'approvedHash':normalized,'dvrTargets':0,'generalRulesNotModified':True}
 finally:
  ok(['systemctl','stop',rollback+'.timer'],'cancel_rollback_timer')
  if applied and not passed:
   run(['nft','delete','table','inet','laplata_monitor_pilot'])
   for file in [ADMIN/'host-approval.json',PRIVATE/'pilot.json']:
    temp=file.with_name(file.name+'.rollback');write(temp,(WORK/(file.name+'.before')).read_bytes(),file.stat().st_mode&0o777,gid=file.stat().st_gid);os.replace(temp,file)

def start():
 event('temporary_backend_start_no_enable_no_scheduler')
 result=run(['systemctl','start','la-plata-it-monitor-pilot.service'],timeout=90)
 write(WORK/'start-result.json',result)
 if result['code']:
  run(['systemctl','stop','la-plata-it-monitor-pilot.service','la-plata-it-monitor-pilot-guard.timer'],timeout=70)
  raise RuntimeError('pilot_start_failed_review_safe_journal')
 time.sleep(2)
 h=run(['/usr/bin/node',str(TOOLS/'health.cjs')]);write(WORK/'health.json',h)
 if h['code']:
  run(['systemctl','stop','la-plata-it-monitor-pilot.service','la-plata-it-monitor-pilot-guard.timer'],timeout=70)
  raise RuntimeError('pilot_health_failed')
 return {'started':True,'health':json.loads(h['out']),'autostartEnabled':False}

if __name__=='__main__':
 action=sys.argv[1]
 try:
  if action=='preflight':r=preflight()
  elif action in ['restore','network','start']:
   s=state()
   if action in s['phases']:raise RuntimeError('phase_already_done')
   if action=='network' and not s['phases'].get('restore',{}).get('restored'):raise RuntimeError('restore_required')
   if action=='start' and not s['phases'].get('network',{}).get('applied'):raise RuntimeError('network_required')
   r=globals()[action]();s['phases'][action]=r;store(s);event(action+'_complete')
  else:raise RuntimeError('unknown_action')
  print(json.dumps({'phase':action,'result':r}))
 except Exception as e:
  if WORK.exists():event(action+'_failed:'+type(e).__name__+':'+str(e)[:140])
  print(json.dumps({'phase':action,'failed':True,'reason':str(e)[:140]}));sys.exit(1)

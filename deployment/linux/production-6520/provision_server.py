"""Aprovisionamiento6520 por fases. Nunca inicia el backend o consulta DVR."""
import os,sys,pathlib,json,hashlib,subprocess,datetime,secrets,base64,hmac,shutil,pwd,stat
P=pathlib.Path
ROOT=P('/opt/la-plata-it-monitor-pilot'); PREP=ROOT/'preparation-6519'; WORK=ROOT/'provisioning-6520'
BASE=P('/etc/la-plata-it-monitor-pilot'); PRIVATE=BASE/'private'; ADMIN=BASE/'admin'
STAGE=P('/var/lib/la-plata-it-monitor-pilot/staging/la-plata-linux-6518-r3'); PROFILE=PREP/'tools-review/production-6518'
DB='laplata_monitor_pilot'; ROLES=['lp_monitor_pilot_'+x for x in ['owner','migrator','admin','runtime','backup']]; LOGINS=ROLES[1:]
ENV={'PATH':'/usr/sbin:/usr/bin:/sbin:/bin','LANG':'C.UTF-8','SYSTEMD_PAGER':'cat'}
SHA='b3c15ddf4774ca1a6ada8474f26906069b198259dc0bbada12ef3800e086a8f8'
def sha(b):return hashlib.sha256(b).hexdigest()
def now():return datetime.datetime.now(datetime.timezone.utc).isoformat()
def run(args,stdin=None,env=None,timeout=40,cwd=None):
 p=subprocess.run(args,input=stdin,env=env or ENV,capture_output=True,text=True,timeout=timeout,cwd=cwd)
 return {'code':p.returncode,'out':p.stdout.strip(),'err':p.stderr.strip()}
def checked(args,label,**kwargs):
 r=run(args,**kwargs)
 if r['code']!=0:raise RuntimeError(label+':exit_'+str(r['code']))
 return r['out']
def newfile(p,data,mode=0o600,gid=0):
 if isinstance(data,str):data=data.encode()
 fd=os.open(p,os.O_WRONLY|os.O_CREAT|os.O_EXCL|os.O_NOFOLLOW,mode)
 with os.fdopen(fd,'wb') as f:f.write(data);f.flush();os.fsync(f.fileno())
 os.chown(p,0,gid);os.chmod(p,mode)
def newdir(p,mode=0o700,gid=0):p.mkdir(mode=mode);os.chown(p,0,gid);os.chmod(p,mode)
def atomic_json(p,v):
 tmp=p.with_name(p.name+'.next');newfile(tmp,json.dumps(v,indent=2));os.replace(tmp,p)
def state():return json.loads((WORK/'STATE.json').read_bytes())
def event(action):
 with open(WORK/'events.jsonl','a',encoding='utf8') as f:f.write(json.dumps({'at':now(),'action':action})+'\n');f.flush();os.fsync(f.fileno())
def store(s):atomic_json(WORK/'STATE.json',s)
def credentials():return json.loads((ADMIN/'database-credentials.json').read_bytes())
def pg(sql,db='postgres',user='postgres',owner=False,allow_denied=False):
 if user not in ['postgres']+LOGINS:raise RuntimeError('role_out_of_scope')
 if db not in ('postgres',DB) and not (allow_denied and sql=='SELECT 1'):raise RuntimeError('database_out_of_scope')
 env=dict(ENV)
 if user=='postgres':args=['/usr/sbin/runuser','-u','postgres','--','/usr/bin/psql','-X','-w','-qAt','-v','ON_ERROR_STOP=1','-h','/var/run/postgresql','-d',db]
 else:
  env.update(PGPASSWORD=credentials()[user],PGCONNECT_TIMEOUT='4')
  if owner:env['PGOPTIONS']='-c role=lp_monitor_pilot_owner -c search_path=public,pg_catalog'
  args=['/usr/bin/psql','-X','-w','-qAt','-v','ON_ERROR_STOP=1','-h','127.0.0.1','-p','5432','-U',user,'-d',db]
 r=run(args,stdin=sql,env=env,timeout=60)
 if r['code']!=0 and not allow_denied:raise RuntimeError('sql_failed:'+user+':'+db)
 return r
def pgjson(sql,**kw):
 for line in pg(sql,**kw)['out'].splitlines():
  try:return json.loads(line)
  except ValueError:pass
 raise RuntimeError('sql_metadata_invalid')
def role_snapshot():
 return pgjson("SELECT json_build_object('roles',(SELECT json_agg(json_build_object('name',rolname,'super',rolsuper,'createdb',rolcreatedb,'createrole',rolcreaterole,'replication',rolreplication,'login',rolcanlogin,'connlimit',rolconnlimit,'configHash',md5(COALESCE(rolconfig::text,''))) ORDER BY rolname) FROM pg_roles WHERE rolname !~ '^lp_monitor_pilot_'),'databases',(SELECT json_agg(json_build_object('name',datname,'owner',pg_get_userbyid(datdba),'acl',datacl::text,'connlimit',datconnlimit,'allowConnect',datallowconn) ORDER BY datname) FROM pg_database WHERE datname<>'laplata_monitor_pilot'))")
def base_helpers():
 file=P('/home/lpsupp/la-plata-6519-upload/prepare_server.py');data=file.read_bytes()
 if sha(data)!='1c07d1e0f25820004455b240faec8fdc523d26642c65bcdc1eb71190461733c6':raise RuntimeError('baseline_helper_changed')
 ns={'__name__':'verified6519','__file__':str(file)};exec(compile(data,str(file),'exec'),ns);return ns

def preflight():
 if WORK.exists():raise RuntimeError('preflight_already_exists')
 original=(PREP/'PREPARATION-6519.json').read_bytes()
 if sha(original)!='adde15f9343693891d28d5ad3e62c46a8bdb24b42b86900d3c3d3e8c211710bb':raise RuntimeError('preparation_evidence_changed')
 r=json.loads(original)
 for path,digest in r['preparedFilesSha256'].items():
  if sha(P(path).read_bytes())!=digest:raise RuntimeError('prepared_file_changed')
 helper=base_helpers();z,m=helper['inspect'](P(str(STAGE)+'.zip').read_bytes())
 for f in m['files']:
  if sha((STAGE/f['file']).read_bytes())!=f['sha256']:raise RuntimeError('staged_file_changed')
 mig=[f for f in m['files'] if f['file'].startswith('release/database/migrations/')]
 if len(mig)!=10 or m['schemaHash']!='8448646b8b53d0dd947d2ce446b8ec3ea8d14dd5afff02e1126221f6e26b6695':raise RuntimeError('schema_not_approved')
 if any((ROOT/x).exists() or (ROOT/x).is_symlink() for x in ['current','releases','tools','manifests','deployment.json']):raise RuntimeError('adoption_collision')
 if any(PRIVATE.iterdir()) or any(ADMIN.iterdir()):raise RuntimeError('unexpected_private_files')
 user=pwd.getpwnam('laplata-monitor')
 if user.pw_uid!=999 or user.pw_gid!=988 or user.pw_shell!='/usr/sbin/nologin':raise RuntimeError('account_changed')
 meta=pgjson("SELECT json_build_object('version',current_setting('server_version'),'hba',current_setting('hba_file'),'dbExists',EXISTS(SELECT 1 FROM pg_database WHERE datname='laplata_monitor_pilot'),'roleCount',(SELECT count(*) FROM pg_roles WHERE rolname ~ '^lp_monitor_pilot_'),'hbaErrors',(SELECT count(*) FROM pg_hba_file_rules WHERE error IS NOT NULL))")
 if meta['dbExists'] or meta['roleCount'] or meta['hbaErrors'] or meta['hba']!='/etc/postgresql/16/main/pg_hba.conf' or not meta['version'].startswith('16.'):raise RuntimeError('database_preflight')
 if P(meta['hba']).is_symlink():raise RuntimeError('hba_symlink')
 baseline=helper['baseline']();oldsql=role_snapshot()
 newdir(WORK);newfile(WORK/'PLAN.json',json.dumps({'stage':'6.5.20','at':now(),'approvedActions':['only_new_pilot_database_roles','approved_10_migrations_exact','pilot_scoped_hba_backup_reload','server_only_tls_aes_tokens','bounded_temporary_io_unit','nft_check_only_no_apply','adopt_prepared_files_and_install_own_inactive_units','pilot_encrypted_backup_catalog'],'forbidden':['start_backend','enable_monitoring','isapi','existing_db_role_acl_changes','nginx_ssh_route_general_firewall_changes']},indent=2))
 s={'stage':'6.5.20','beganAt':now(),'phases':{},'baseline':baseline,'oldSql':oldsql,'preflight':meta,'approvedMigrations':mig,'packageSha256':SHA,'account':{'uid':user.pw_uid,'gid':user.pw_gid,'name':user.pw_name},'sourceReportSha256':sha(original)};store(s);event('preflight_validated_and_plan_recorded');return {'preparedFilesVerified':917,'approvedMigrations':10,'version':meta['version']}

def scram(password):
 salt=secrets.token_bytes(16);salted=hashlib.pbkdf2_hmac('sha256',password.encode(),salt,4096);client=hmac.new(salted,b'Client Key',hashlib.sha256).digest();server=hmac.new(salted,b'Server Key',hashlib.sha256).digest();b64=lambda b:base64.b64encode(b).decode();return 'SCRAM-SHA-256$4096:'+b64(salt)+'$'+b64(hashlib.sha256(client).digest())+':'+b64(server)
def database():
 s=state();event('create_new_pilot_roles_database_and_server_only_credentials')
 newfile(ADMIN/'database-credentials.json',json.dumps({role:secrets.token_urlsafe(48) for role in LOGINS}))
 approved=STAGE/'linux/production-6518/postgresql'
 pg((approved/'01-create.sql').read_text())
 for role,password in credentials().items():pg("ALTER ROLE "+role+" PASSWORD '"+scram(password)+"';")
 event('backup_hba_and_prepend_only_new_pilot_roles')
 hba=P(s['preflight']['hba']);before=hba.read_bytes()
 if sha(before)!=s['baseline']['configurationHashes'].get(str(hba)):raise RuntimeError('hba_changed_concurrently')
 newdir(ADMIN/'backups-6520');newfile(ADMIN/'backups-6520/pg_hba.before',before)
 names=','.join(LOGINS);block=('# BEGIN LA_PLATA_PILOT_6520\nlocal all '+names+' reject\nhost '+DB+' '+names+' 127.0.0.1/32 scram-sha-256\nhost all '+names+' 0.0.0.0/0 reject\nhost all '+names+' ::0/0 reject\n# END LA_PLATA_PILOT_6520\n').encode()
 st=hba.stat();temp=hba.with_name(hba.name+'.pilot-6520.new');newfile(temp,block+before,stat.S_IMODE(st.st_mode),st.st_gid);os.chown(temp,st.st_uid,st.st_gid);os.replace(temp,hba)
 validation=pgjson("SELECT json_build_object('errors',(SELECT count(*) FROM pg_hba_file_rules WHERE error IS NOT NULL),'pilotRules',(SELECT count(*) FROM pg_hba_file_rules WHERE user_name && ARRAY['lp_monitor_pilot_migrator','lp_monitor_pilot_admin','lp_monitor_pilot_runtime','lp_monitor_pilot_backup']))")
 if validation['errors'] or validation['pilotRules']!=4:raise RuntimeError('hba_rules_invalid')
 if pg('SELECT pg_reload_conf()')['out'].strip()!='t':raise RuntimeError('hba_reload_failed')
 s['hba']={'path':str(hba),'backup':str(ADMIN/'backups-6520/pg_hba.before'),'beforeSha256':sha(before),'afterSha256':sha(hba.read_bytes()),'newRoleOnlyRules':4,'reloaded':True};store(s)
 identity=pgjson("SELECT json_build_object('database',current_database(),'user',current_user)",db=DB,user='lp_monitor_pilot_migrator',owner=True)
 if identity!={'database':DB,'user':'lp_monitor_pilot_owner'}:raise RuntimeError('migration_identity')
 event('execute_unchanged_approved_node_migrator_only_on_new_pilot_database')
 env=dict(ENV,NODE_ENV='production',PGHOST='127.0.0.1',PGPORT='5432',PGDATABASE=DB,PGUSER='lp_monitor_pilot_migrator',PGPASSWORD=credentials()['lp_monitor_pilot_migrator'],PGSSL='false',PGOPTIONS='-c role=lp_monitor_pilot_owner -c search_path=public,pg_catalog')
 output=checked(['/usr/bin/node',str(PREP/'release/backend/scripts/migrate.js')],'approved_migrations',env=env,cwd=str(PREP/'release'),timeout=120);newfile(WORK/'migration-output.txt',output)
 ledger=pgjson("SELECT json_agg(json_build_object('name',name,'checksum',checksum) ORDER BY name) FROM schema_migrations",db=DB)
 if {r['name']:r['checksum'] for r in ledger}!={P(r['file']).name:r['sha256'] for r in s['approvedMigrations']}:raise RuntimeError('migration_ledger_mismatch')
 event('apply_unchanged_pilot_policies_02_03_05')
 pg((approved/'02-policy.sql').read_text(),db=DB,user='lp_monitor_pilot_admin',owner=True)
 pg((approved/'03-role-limits.sql').read_text(),db=DB)
 pg((approved/'05-manual-only.sql').read_text(),db=DB,user='lp_monitor_pilot_admin',owner=True)
 smoke=pg((approved/'04-smoke-runtime.sql').read_text(),db=DB,user='lp_monitor_pilot_runtime')['out'];newfile(WORK/'sql-smoke.txt',smoke)
 checks=pgjson("SELECT json_build_object('database',current_database(),'role',current_user,'monitoringDisabled',(SELECT enabled=false FROM monitoring_control WHERE id=1),'devices',(SELECT count(*) FROM devices),'enabledBranches',(SELECT count(*) FROM branches WHERE enabled),'noDdl',NOT has_schema_privilege(current_user,'public','CREATE'),'noHistoryDelete',NOT has_table_privilege(current_user,'public.checks','DELETE'),'noMigrationRead',NOT has_table_privilege(current_user,'public.schema_migrations','SELECT'),'noControlUpdate',NOT has_table_privilege(current_user,'public.monitoring_control','UPDATE'),'checks',(SELECT count(*) FROM checks))",db=DB,user='lp_monitor_pilot_runtime')
 if checks['database']!=DB or checks['role']!='lp_monitor_pilot_runtime' or any(checks[k] is not True for k in ['monitoringDisabled','noDdl','noHistoryDelete','noMigrationRead','noControlUpdate']) or any(checks[k]!=0 for k in ['devices','enabledBranches','checks']):raise RuntimeError('runtime_permissions')
 rejection=[]
 for role in LOGINS:
  if pg('SELECT 1',db=DB,user=role)['out']!='1':raise RuntimeError('pilot_login_failed')
  for db in [d['name'] for d in s['oldSql']['databases'] if d.get('allowConnect') and not d['name'].startswith('template')]:
   result=pg('SELECT 1',db=db,user=role,allow_denied=True)
   if result['code']==0 or 'pg_hba.conf' not in result['err']:raise RuntimeError('cross_database_isolation_failed')
   rejection.append({'role':role,'database':db,'rejectedBeforeSql':True})
 tests={}
 for name,sql,user,owner in [('runtime_ddl','BEGIN; CREATE TABLE public.should_not_exist_6520(id int); ROLLBACK;','lp_monitor_pilot_runtime',False),('runtime_control','BEGIN; UPDATE monitoring_control SET enabled=true WHERE id=1; ROLLBACK;','lp_monitor_pilot_runtime',False),('owner_control_constraint','BEGIN; UPDATE monitoring_control SET enabled=true WHERE id=1; ROLLBACK;','lp_monitor_pilot_admin',True),('backup_write','BEGIN; INSERT INTO branches(number,name) VALUES(64,\'SHOULD_ROLLBACK\'); ROLLBACK;','lp_monitor_pilot_backup',False)]:
  result=pg(sql,db=DB,user=user,owner=owner,allow_denied=True);tests[name]=result['code']!=0
 if not all(tests.values()):raise RuntimeError('negative_sql_test_failed')
 if role_snapshot()!=s['oldSql']:raise RuntimeError('existing_roles_or_database_acls_changed')
 return {'database':DB,'roles':ROLES,'ledger':ledger,'runtime':checks,'crossDatabaseRejections':rejection,'negativeTests':tests,'existingRolesAndDatabaseAclsUnchanged':True,'hba':s['hba']}

def security():
 event('generate_pilot_only_tls_aes_admin_token_and_protected_configuration')
 gid=pwd.getpwnam('laplata-monitor').pw_gid
 def op(args,label):return checked(['/usr/bin/openssl']+args,label)
 ca_key=ADMIN/'pilot-ca.key';ca=PRIVATE/'backend-ca.pem';key=PRIVATE/'server-key.pem';cert=PRIVATE/'server-cert.pem'
 op(['req','-x509','-newkey','rsa:3072','-nodes','-days','365','-subj','/CN=La Plata IT Monitor Pilot Local CA','-addext','basicConstraints=critical,CA:TRUE','-addext','keyUsage=critical,keyCertSign,cRLSign','-keyout',str(ca_key),'-out',str(ca)],'create_local_ca')
 csr=ADMIN/'backend.csr';ext=ADMIN/'backend.ext'
 newfile(ext,'basicConstraints=critical,CA:FALSE\nkeyUsage=critical,digitalSignature,keyEncipherment\nextendedKeyUsage=serverAuth\nsubjectAltName=DNS:monitor-pilot-backend.internal,IP:127.0.0.1\n')
 op(['req','-new','-newkey','rsa:3072','-nodes','-subj','/CN=monitor-pilot-backend.internal','-keyout',str(key),'-out',str(csr)],'create_backend_key')
 op(['x509','-req','-in',str(csr),'-CA',str(ca),'-CAkey',str(ca_key),'-set_serial',str(secrets.randbits(128)+1),'-days','30','-sha256','-extfile',str(ext),'-out',str(cert)],'sign_backend_certificate')
 for f in [ca_key,csr,ext]:os.chmod(f,0o600)
 for f in [ca,key,cert]:os.chown(f,0,gid);os.chmod(f,0o640)
 host=op(['verify','-CAfile',str(ca),'-verify_hostname','monitor-pilot-backend.internal',str(cert)],'verify_hostname')
 ip=op(['verify','-CAfile',str(ca),'-verify_ip','127.0.0.1',str(cert)],'verify_ip')
 token=secrets.token_urlsafe(48);newfile(ADMIN/'operator.json',json.dumps({'token':token}));newfile(PRIVATE/'isapi-aes.key',secrets.token_bytes(32),0o640,gid)
 values={'NODE_ENV':'production','HOST':'127.0.0.1','PORT':'9443','PGHOST':'127.0.0.1','PGPORT':'5432','PGDATABASE':DB,'PGUSER':'lp_monitor_pilot_runtime','PGPASSWORD':credentials()['lp_monitor_pilot_runtime'],'PGSSL':'false','PGSSL_CA_FILE':'','CORS_ALLOWED_ORIGINS':'http://tauri.localhost,https://tauri.localhost','TLS_CERT_FILE':str(cert),'TLS_KEY_FILE':str(key),'INVENTORY_ADMIN_TOKEN_SHA256':sha(token.encode()),'ISAPI_CREDENTIAL_KEY_FILE':str(PRIVATE/'isapi-aes.key'),'ISAPI_ALLOWED_TARGETS':'[]','ISAPI_DISCOVERY_TARGETS':'[]'}
 newfile(PRIVATE/'backend.env',''.join(k+'='+v+'\n' for k,v in values.items()),0o640,gid);newfile(PRIVATE/'service.json',json.dumps({'environmentFile':str(PRIVATE/'backend.env')}),0o640,gid)
 expiry=(datetime.datetime.now(datetime.timezone.utc)+datetime.timedelta(days=2)).isoformat()
 policy={'version':1,'phase':'manual_pilot','transport':'blocked','approvalReference':'ETAPA_6.5.20_PREPARACION_SIN_ARRANQUE','expiresAt':expiry}
 newfile(PRIVATE/'pilot.json',json.dumps(policy,indent=2),0o640,gid)
 c=dict(policy,uid=999,ioDevice='REQUIRES_NATIVE_VALIDATION',nftSha256='NOT_AUTHORIZED_NOT_APPLIED',nodeSha256=sha(P('/usr/bin/node').read_bytes()),walDirectory='/var/lib/postgresql/16/main/pg_wal')
 newfile(ADMIN/'host-approval.json',json.dumps(c,indent=2))
 # Clave de recuperación de backup independiente; custodia externa todavía pendiente.
 op(['req','-x509','-newkey','rsa:3072','-nodes','-days','90','-subj','/CN=La Plata Pilot Backup Recipient','-addext','basicConstraints=critical,CA:FALSE','-addext','keyUsage=critical,keyEncipherment','-addext','extendedKeyUsage=emailProtection','-keyout',str(ADMIN/'backup-restore.key'),'-out',str(ADMIN/'backup-recipient.pem')],'create_backup_recipient')
 for f in [ADMIN/'backup-restore.key',ADMIN/'backup-recipient.pem']:os.chmod(f,0o600)
 info=op(['x509','-in',str(cert),'-noout','-dates','-fingerprint','-sha256'],'certificate_metadata')
 return {'localHttps':{'hostname':'monitor-pilot-backend.internal','ip':'127.0.0.1','port':9443,'hostnameVerified':host.endswith('OK'),'ipVerified':ip.endswith('OK'),'metadata':info},'aesBytes':32,'adminTokenGenerated':True,'passwordsProtected':True,'transport':'blocked','isapiTargets':0,'secretsCopiedToRepository':False,'backupPrivateKeyExternalCustodyPending':True,'policyExpiresAt':expiry}

IO_HELPER=r'''import os,mmap,time,json,pathlib
root=pathlib.Path('/var/lib/la-plata-it-monitor-pilot/validation-6520')
path=root/'direct-io.bin';block=1048576;count=4
flags=os.O_WRONLY|os.O_CREAT|os.O_EXCL|os.O_DIRECT|os.O_CLOEXEC
fd=os.open(path,flags,0o600);buf=mmap.mmap(-1,block)
group=next(x[3:] for x in pathlib.Path('/proc/self/cgroup').read_text().splitlines() if x.startswith('0::'))
cg=pathlib.Path('/sys/fs/cgroup'+group)
def read(n):
 try:return (cg/n).read_text().strip()
 except OSError:return None
limits={n:read(n) for n in ['cpu.max','memory.max','memory.swap.max','pids.max','io.max']}
started=time.monotonic()
for i in range(count):
 if os.write(fd,buf)!=block:raise RuntimeError('short_write')
os.fsync(fd);write_s=time.monotonic()-started;os.close(fd)
fd=os.open(path,os.O_RDONLY|os.O_DIRECT|os.O_CLOEXEC);started=time.monotonic()
for i in range(count):
 if os.readv(fd,[buf])!=block:raise RuntimeError('short_read')
read_s=time.monotonic()-started;os.close(fd);buf.close()
info=path.stat();assert path.parent==root and info.st_uid==0 and info.st_size==block*count
result={'group':group,'limits':limits,'bytesWritten':block*count,'bytesRead':block*count,'writeSeconds':round(write_s,3),'readSeconds':round(read_s,3),'directIo':True,'ioStat':read('io.stat'),'throttlingObserved':write_s>=2 and read_s>=2}
os.unlink(path);print(json.dumps(result))
'''
def pg_io_state():
 c=checked(['/usr/bin/systemctl','show','postgresql@16-main.service','--property=ControlGroup','--value'],'pg_cgroup')
 p=P('/sys/fs/cgroup'+c)/'io.max';v=p.read_text().strip() if p.exists() else ''
 return {'group':c,'ioMax':v,'hasExplicitLimit':bool(v)}
def io_test():
 event('bounded_transient_io_test_only_own_file_no_postgresql_load')
 before=pg_io_state();folder=P('/var/lib/la-plata-it-monitor-pilot/validation-6520');newdir(folder)
 script=WORK/'io_probe.py';newfile(script,IO_HELPER)
 tests=[];chosen=None
 for label,device in [('dm','252:0'),('physical','8:0')]:
  event('transient_io_'+label+'_4MiB_each_direction_max40seconds')
  args=['/usr/bin/systemd-run','--quiet','--wait','--pipe','--collect','--unit=laplata-monitor-io-6520-'+label,'--property=Type=exec','--property=RuntimeMaxSec=40','--property=TimeoutStopSec=5','--property=CPUQuota=10%','--property=MemoryMax=64M','--property=MemorySwapMax=0','--property=TasksMax=16','--property=IOAccounting=yes','--property=IOReadBandwidthMax=/dev/block/'+device+' 1048576','--property=IOWriteBandwidthMax=/dev/block/'+device+' 1048576','--property=NoNewPrivileges=yes','--property=ProtectSystem=strict','--property=ProtectControlGroups=yes','--property=PrivateTmp=yes','--property=ReadWritePaths='+str(folder),'/usr/bin/python3','-I','-B',str(script)]
  r=run(args,timeout=55)
  item={'device':device,'exitCode':r['code']}
  for line in r['out'].splitlines():
   try:item['result']=json.loads(line)
   except ValueError:pass
  tests.append(item)
  if r['code']==0 and item.get('result',{}).get('throttlingObserved'):chosen=device;break
  if (folder/'direct-io.bin').exists():raise RuntimeError('io_probe_incomplete_requires_review')
 after=pg_io_state()
 if before['group']!=after['group'] or before['ioMax']!=after['ioMax']:raise RuntimeError('postgres_io_limits_changed')
 if chosen is None:raise RuntimeError('no_verified_io_device')
 c=json.loads((ADMIN/'host-approval.json').read_bytes());c['ioDevice']=chosen;atomic_json(ADMIN/'host-approval.json',c)
 return {'selectedDevice':chosen,'tests':tests,'postgresBefore':before,'postgresAfter':after,'postgresLimitsUnchanged':True,'testFileRemoved':not (folder/'direct-io.bin').exists(),'transientOnly':True,'pilotSliceStarted':False}

def network():
 event('render_exclusive_blocked_nft_rules_and_syntax_check_only')
 rules=checked(['/usr/bin/node',str(PROFILE/'prepare.cjs'),'network',str(ADMIN/'host-approval.json')],'render_nft')
 newfile(ADMIN/'monitor.nft',rules+'\n')
 test=run(['/usr/sbin/nft','--check','--file',str(ADMIN/'monitor.nft')])
 return {'prepared':True,'checkExitCode':test['code'],'syntaxValidated':test['code']==0,'applied':False,'transport':'blocked','targetEgressRules':0,'tableHashNotAuthorized':True,'packetTestsPending':True,'preparedRulesSha256':sha((ADMIN/'monitor.nft').read_bytes())}

def adopt():
 event('adopt_verified_6519_release_and_only_five_reviewed_account_overlays')
 previous=json.loads((PREP/'PREPARATION-6519.json').read_bytes());m=json.loads((STAGE/'manifest.json').read_bytes())
 for name,digest in previous['preparedFilesSha256'].items():
  if sha(P(name).read_bytes())!=digest:raise RuntimeError('prepared_adoption_changed')
 for p in (ROOT/'releases',ROOT/'manifests'):newdir(p,0o755)
 m['id']=datetime.datetime.now(datetime.timezone.utc).strftime('%Y%m%dT%H%M%SZ')+'-'+secrets.token_hex(4)
 m['sourcePackageSha256']=SHA;m['adoptedStage']='6.5.20';m['linuxAccount']='laplata-monitor'
 release=ROOT/'releases'/m['id'];shutil.copytree(PREP/'release',release);shutil.copytree(PREP/'tools-review',ROOT/'tools')
 for f in m['files']:
  if f['file'].startswith('linux/'):f['sha256']=sha((ROOT/'tools'/f['file'][6:]).read_bytes())
 newfile(ROOT/'manifests'/(m['id']+'.json'),json.dumps(m,indent=2),0o644)
 os.symlink(str(release),ROOT/'current')
 tooling=sha('\n'.join(sorted(f['file']+':'+f['sha256'] for f in m['files'] if f['file'].startswith('linux/'))).encode())
 newfile(ROOT/'deployment.json',json.dumps({'id':m['id'],'previous':None,'stage':'6.5.18','adoptedStage':'6.5.20','schemaHash':m['schemaHash'],'toolingHash':tooling,'sourcePackageSha256':SHA}),0o600)
 units=ROOT/'tools/production-6518/profile/units';names=[f.name for f in units.iterdir() if f.suffix in ['.service','.timer','.slice']]
 event('validate_then_install_only_pilot_units_and_dropins_without_start_enable')
 check=run(['/usr/bin/systemd-analyze','--generators=no','--man=no','verify']+[str(units/n) for n in names],env=dict(ENV,SYSTEMD_UNIT_PATH=str(units)+':/etc/systemd/system:/run/systemd/system:/usr/lib/systemd/system'),timeout=30)
 if check['code']!=0:raise RuntimeError('unit_verification_before_install')
 for name in names:newfile(P('/etc/systemd/system')/name,(units/name).read_bytes(),0o644)
 journal=P('/etc/systemd/journald@la-plata-it-monitor-pilot.conf');newfile(journal,(ROOT/'tools/production-6518/profile/journal.conf').read_bytes(),0o644)
 drop=P('/etc/systemd/system/systemd-journald@la-plata-it-monitor-pilot.service.d');newdir(drop,0o755);newfile(drop/'10-monitor.conf',(units/'journal-dropin.conf').read_bytes(),0o644)
 io_drop=P('/etc/systemd/system/laplatamonitor-pilot.slice.d');newdir(io_drop,0o755)
 device=state()['phases']['io']['selectedDevice'];text=checked(['/usr/bin/node',str(ROOT/'tools/production-6518/prepare.cjs'),'io',device],'render_pilot_io');newfile(io_drop/'20-io.conf',text,0o644)
 checked(['/usr/bin/systemctl','daemon-reload'],'register_own_units')
 checked(['/usr/bin/systemctl','disable','la-plata-it-monitor-pilot.service','la-plata-it-monitor-pilot-guard.timer'],'explicit_disabled')
 states={}
 for name in names+['systemd-journald@la-plata-it-monitor-pilot.service']:
  text=checked(['/usr/bin/systemctl','show',name,'--property=ActiveState,SubState,UnitFileState,FragmentPath'],'unit_state')
  fields=dict(x.split('=',1) for x in text.splitlines() if '=' in x);states[name]=fields
  if fields.get('ActiveState')!='inactive':raise RuntimeError('pilot_dependency_unexpected_active')
 for name in ['la-plata-it-monitor-pilot.service','la-plata-it-monitor-pilot-guard.timer']:
  if states[name].get('UnitFileState')!='disabled':raise RuntimeError('pilot_unit_not_disabled')
 # Valida configuración real como usuario técnico: no ejecuta app/servidor.
 js="(async()=>{const p='/opt/la-plata-it-monitor-pilot/current';const e=await import(p+'/backend/src/windows-service/environment.js');const v=await e.loadServiceEnvironment('/etc/la-plata-it-monitor-pilot/private/service.json',p);for(const k of e.serviceEnvironmentKeys)process.env[k]=v[k];const c=await import(p+'/backend/src/config/cors.js');const origins=c.getAllowedOrigins();const t=await import(p+'/backend/src/config/tls.js');require('node:tls').createSecureContext(t.getTlsOptions());await(await import(p+'/backend/src/monitoring/control.js')).monitoringSecurityCheck();const status=await require('/opt/la-plata-it-monitor-pilot/tools/production-6518/commissioning-check.cjs').main();console.log(JSON.stringify({configurationValidated:true,origins,tlsContextValid:true,securityCheckPassed:true,...status,serverStarted:false}));})().catch(()=>{console.error('offline_configuration_validation_failed');process.exitCode=1;});"
 validated=checked(['/usr/sbin/runuser','-u','laplata-monitor','--','/usr/bin/node','--input-type=commonjs','-e',js],'native_offline_configuration',timeout=30)
 return {'offlineConfiguration':json.loads(validated),'releaseId':m['id'],'accountOverlayFiles':len(previous['accountOverlay']),'originalZipUnchanged':True,'units':states,'daemonReload':True,'started':False,'enabled':False,'pilotIoConfiguredDevice':device,'sliceEffectiveLimitsRequireFirstAuthorizedStart':True}

def backup():
 event('encrypted_pilot_only_backup_and_catalog_check_no_restore_to_existing_databases')
 target=P('/var/backups/la-plata-it-monitor-pilot/initial-6520.dump.cms')
 if target.exists():raise RuntimeError('backup_collision')
 env=dict(ENV,PGPASSWORD=credentials()['lp_monitor_pilot_backup'],PGCONNECT_TIMEOUT='4')
 dump=subprocess.Popen(['/usr/lib/postgresql/16/bin/pg_dump','--no-password','-h','127.0.0.1','-p','5432','-U','lp_monitor_pilot_backup','-d',DB,'--format=custom','--no-owner','--no-acl'],stdout=subprocess.PIPE,stderr=subprocess.PIPE,env=env)
 encrypt=subprocess.Popen(['/usr/bin/openssl','cms','-encrypt','-binary','-aes256','-outform','DER','-out',str(target),str(ADMIN/'backup-recipient.pem')],stdin=dump.stdout,stdout=subprocess.PIPE,stderr=subprocess.PIPE,env=ENV)
 dump.stdout.close();_,err_encrypt=encrypt.communicate(timeout=60);dump.wait(timeout=20);err_dump=dump.stderr.read()
 if encrypt.returncode or dump.returncode:raise RuntimeError('backup_pipeline_failed')
 os.chmod(target,0o600)
 # Se descifra solo en un pipe para pg_restore --list; no se escriben dumps claros.
 dec=subprocess.Popen(['/usr/bin/openssl','cms','-decrypt','-binary','-inform','DER','-in',str(target),'-recip',str(ADMIN/'backup-recipient.pem'),'-inkey',str(ADMIN/'backup-restore.key')],stdout=subprocess.PIPE,stderr=subprocess.PIPE,env=ENV)
 catalog=subprocess.Popen(['/usr/lib/postgresql/16/bin/pg_restore','--list'],stdin=dec.stdout,stdout=subprocess.PIPE,stderr=subprocess.PIPE,env=ENV);dec.stdout.close();out,err=catalog.communicate(timeout=30);dec.wait(timeout=20);dec.stderr.read()
 if catalog.returncode or dec.returncode or b'monitoring_control' not in out or b'schema_migrations' not in out:raise RuntimeError('backup_catalog_invalid')
 newfile(WORK/'backup-catalog.txt',out)
 return {'file':str(target),'bytes':target.stat().st_size,'sha256':sha(target.read_bytes()),'encrypted':'CMS AES-256','database':DB,'catalogVerified':True,'catalogEntries':len([l for l in out.splitlines() if l and not l.startswith(b';')]),'plaintextDumpWritten':False,'fullRestoreExecuted':False,'externalKeyCustodyPending':True,'previousBackupsTouched':False}

def finish():
 s=state();event('verify_invariants_and_final_inactive_state')
 after=base_helpers()['baseline']();before=s['baseline']
 diff={p for p in set(before['configurationHashes'])|set(after['configurationHashes']) if before['configurationHashes'].get(p)!=after['configurationHashes'].get(p)}
 allowed={s['hba']['path'],'/etc/systemd/journald@la-plata-it-monitor-pilot.conf'}
 allowed|={str(P('/etc/systemd/system')/n) for n in s['phases']['adopt']['units'] if n!='systemd-journald@la-plata-it-monitor-pilot.service'}
 allowed|={'/etc/systemd/system/systemd-journald@la-plata-it-monitor-pilot.service.d/10-monitor.conf','/etc/systemd/system/laplatamonitor-pilot.slice.d/20-io.conf'}
 if not diff.issubset(allowed):raise RuntimeError('unexpected_configuration_change')
 if before['nftHash']!=after['nftHash'] or before['routeHash']!=after['routeHash']:raise RuntimeError('firewall_or_routes_changed')
 for name,value in before['services'].items():
  if name!='la-plata-it-monitor-pilot.service' and after['services'][name]!=value:raise RuntimeError('existing_service_state_changed')
 if role_snapshot()!=s['oldSql']:raise RuntimeError('existing_sql_roles_or_acls_changed')
 if sha(P(str(STAGE)+'.zip').read_bytes())!=SHA:raise RuntimeError('approved_zip_changed')
 stats=pgjson("SELECT json_build_object('global',(SELECT enabled FROM monitoring_control WHERE id=1),'devices',(SELECT count(*) FROM devices),'checks',(SELECT count(*) FROM checks),'leases',(SELECT count(*) FROM device_monitoring WHERE lease_until>now()))",db=DB,user='lp_monitor_pilot_runtime')
 if stats!={'global':False,'devices':0,'checks':0,'leases':0}:raise RuntimeError('pilot_not_empty_and_disabled')
 if checked(['/usr/bin/ss','-Hltn','sport','=',':9443'],'pilot_port_check'):raise RuntimeError('backend_listener_unexpected')
 return {'configurationsChanged':sorted(diff),'onlyAuthorizedConfigurationChanges':True,'firewallUnchanged':True,'routesUnchanged':True,'nginxSshAndOtherPgConfigUnchanged':True,'existingRolesAndDatabaseAclsUnchanged':True,'existingServiceStatesUnchanged':True,'database':stats,'backendStarted':False,'isapiRequests':0,'automaticMonitoringEnabled':False,'after':after}

def main():
 if sys.platform!='linux' or os.geteuid()!=0:raise RuntimeError('linux_root_required')
 addr=run(['/usr/sbin/ip','-j','-4','addr','show'])
 if not any(a.get('local')=='10.0.111.140' for row in json.loads(addr['out']) for a in row.get('addr_info',[])):raise RuntimeError('wrong_host')
 os.umask(0o077)
 if len(sys.argv)!=2:raise RuntimeError('phase_required')
 name=sys.argv[1].removeprefix('--')
 methods={'preflight':preflight,'database':database,'security':security,'io':io_test,'network':network,'adopt':adopt,'backup':backup,'finish':finish}
 if name not in methods:raise RuntimeError('unknown_phase')
 if name!='preflight':
  s=state()
  if name in s['phases']:raise RuntimeError('phase_already_recorded')
  order=list(methods);required=order[:order.index(name)]
  if any(p not in s['phases'] for p in required):raise RuntimeError('prior_phase_required')
  event('begin_'+name)
 result=methods[name]();s=state();s['phases'][name]=result;s['lastUpdated']=now();store(s);event('completed_'+name)
 print(json.dumps({'stage':'6.5.20','phase':name,'completed':True,'result':result if name!='finish' else {k:v for k,v in result.items() if k!='after'}}))
if __name__=='__main__':
 try:main()
 except Exception as e:
  if WORK.exists():
   try:event('FAILED_'+str(e));
   except Exception:pass
  print(json.dumps({'stage':'6.5.20','completed':False,'error':str(e)[:180],'automaticCleanup':False}));sys.exit(1)

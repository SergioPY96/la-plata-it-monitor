import pathlib,json,hashlib,zipfile,os,shutil,datetime,secrets,sys
P=pathlib.Path;p=P('/home/lpsupp/production-6529-discovery-upload/server.py');b=p.read_bytes();assert hashlib.sha256(b).hexdigest()=='82b77841e3d2d34424fe58f6832bbc5f65112f8d67bee606e9e7c3da30bcfccc';q={'__name__':'reviewed'};exec(compile(b,str(p),'exec'),q);R=q['R'];T=q['T'];h=q['h'];v=q['v'];n=q['n'];run=q['run'];write=q['write'];AD=q['AD'];PR=q['PR'];W=R/'validation-6530';UP=P('/home/lpsupp/production-6530-upload');save=lambda name,value:write(W/name,value);SHA='c69f800c07bd2740fdf2656e741e8fa353e2ae2a5c1b654facd2d9a4347f1884'
def prepare():
 assert not (W/'PACKAGE.json').exists() and n['a']['health']()['ready'];assert v['hash'](UP/'package-r2.zip')==SHA
 W.mkdir(mode=0o700,exist_ok=True);save('PLAN.json',{'scope':'authenticated bounded target authorization via root guardian, existing destinations migrated, optional explicit onboarding for new DVR','networkScope':'172.168.(100+branch).0/24, branch 1..65, exact endpoints only','existingDevicesAutoActivation':False,'migrations':['014_dvr_target_onboarding.sql']})
 before={'database':v['db'](),'roles':h['role_snapshot'](),'pgIo':h['pg_io_state'](),'foreignNft':v['foreign_nft'](),'ownNft':run(['nft','-j','-nn','list','table','inet','laplata_monitor_pilot']).stdout,'deployment':json.loads((R/'deployment.json').read_text()),'backups':{p.name:v['hash'](p) for p in P('/var/backups/la-plata-it-monitor-pilot').glob('*.dump.cms')}};save('BEFORE.json',before)
 staged=W/'staged';staged.mkdir(mode=0o700,exist_ok=True)
 with zipfile.ZipFile(UP/'package-r2.zip') as zz:
  assert len(zz.infolist())<2000 and sum(e.file_size for e in zz.infolist())<50000000
  for e in zz.infolist():
   assert not e.is_dir() and not e.filename.startswith('/') and '\\' not in e.filename and '..' not in P(e.filename).parts
   dest=staged/e.filename;dest.parent.mkdir(parents=True,exist_ok=True);dest.write_bytes(zz.read(e));os.chmod(dest,0o644)
 manifest=json.loads((staged/'MANIFEST.json').read_text());assert manifest['stage']=='6.5.30'
 for e in manifest['files']:assert v['hash'](staged/e['file'])==e['sha256']
 ledger=h['pgjson']("SELECT jsonb_agg(jsonb_build_object('name',name,'checksum',checksum) ORDER BY name) FROM schema_migrations",db=h['DB']);assert len(ledger)==13
 for e in ledger:assert v['hash'](staged/'release/database/migrations'/e['name'])==e['checksum']
 assert len(list((staged/'release/database/migrations').glob('*.sql')))==14
 save('PACKAGE.json',{'sha256':SHA,'files':len(manifest['files']),'migrationsUnchanged':13});print(json.dumps({'prepared':True,'files':len(manifest['files'])}))

def apply():
 assert json.loads((W/'NATIVE.json').read_text())['passed'] and not (W/'APPLIED.json').exists()
 before=json.loads((W/'BEFORE.json').read_text());assert n['a']['health']()['ready'];n['a']['n']['backup']()
 rollback=W/'rollback';rollback.mkdir(mode=0o700);names=['managed.cjs','authorization.cjs','network.cjs','entry.cjs','target-policy.cjs','target-controller.cjs','profile/guard.cjs','profile/ensure-network.cjs'];paths=[AD/'host-approval.json',PR/'pilot.json',PR/'backend.env',AD/'monitor.nft',R/'deployment.json',AD/'target-control-db.json',P('/etc/systemd/system/la-plata-it-monitor-pilot-guard.service.d/30-target-control.conf'),*[T/name for name in names]];rows=[]
 for i,p in enumerate(paths):
  if p.exists():
   st=p.stat();write(rollback/str(i),p.read_bytes());rows.append({'path':str(p),'backup':str(i),'mode':st.st_mode&0o777,'gid':st.st_gid})
  else:rows.append({'path':str(p),'absent':True})
 save('ROLLBACK.json',rows);save('CHANGE-START.json',{'at':datetime.datetime.now(datetime.timezone.utc).isoformat(),'existingDevicesNotEnabled':True});n['stop']()
 try:
  id=datetime.datetime.now(datetime.timezone.utc).strftime('%Y%m%dT%H%M%SZ')+'-'+secrets.token_hex(4);release=R/'releases'/id;shutil.copytree(W/'staged/release',release);os.chmod(release,0o755)
  for p in release.rglob('*'):os.chmod(p,0o755 if p.is_dir() else 0o644)
  migration=release/'database/migrations/014_dvr_target_onboarding.sql';checksum=v['hash'](migration)
  ledger=h['pgjson']("SELECT jsonb_agg(jsonb_build_object('name',name,'checksum',checksum) ORDER BY name) FROM schema_migrations",db=h['DB']);assert len(ledger)==13
  for e in ledger:assert v['hash'](release/'database/migrations'/e['name'])==e['checksum']
  sql="BEGIN; SELECT pg_advisory_xact_lock(724103501);\n"+migration.read_text()+"\nINSERT INTO schema_migrations(name,checksum) VALUES('014_dvr_target_onboarding.sql','"+checksum+"');\nCOMMIT;"
  h['pg'](sql,db=h['DB'],user='lp_monitor_pilot_admin',owner=True);save('MIGRATION.json',{'name':migration.name,'sha256':checksum,'database':h['DB'],'previousMigrationsUnchanged':13})
  h['pg']("CREATE ROLE lp_monitor_pilot_target_control NOLOGIN NOSUPERUSER NOCREATEDB NOCREATEROLE NOREPLICATION; GRANT lp_monitor_pilot_target_control TO lp_monitor_pilot_admin;",db=h['DB'])
  grants="""REVOKE ALL ON device_target_permissions,device_target_requests,device_target_audit,device_onboarding,device_target_status,device_target_request_status FROM PUBLIC,lp_monitor_pilot_runtime;
GRANT USAGE ON SCHEMA public TO lp_monitor_pilot_target_control;
GRANT SELECT ON device_target_permissions,device_target_requests,admin_sessions,admin_authorizations,branches TO lp_monitor_pilot_target_control;
GRANT SELECT(id,branch_id,ip_address,port,protocol,lifecycle_status,device_type) ON devices TO lp_monitor_pilot_target_control;
GRANT UPDATE(applied_enabled,applied_revision,last_error_code,synchronized_at) ON device_target_permissions TO lp_monitor_pilot_target_control;
GRANT UPDATE(status,error_code,completed_at) ON device_target_requests TO lp_monitor_pilot_target_control;
GRANT INSERT ON device_target_audit TO lp_monitor_pilot_target_control;
GRANT USAGE,SELECT ON SEQUENCE device_target_audit_id_seq TO lp_monitor_pilot_target_control;
GRANT SELECT ON device_target_permissions,device_target_status,device_target_request_status TO lp_monitor_pilot_runtime;
GRANT SELECT,INSERT,UPDATE ON device_onboarding TO lp_monitor_pilot_runtime;
GRANT EXECUTE ON FUNCTION request_device_target(text,text,uuid,text,integer,inet,integer,text,text,text) TO lp_monitor_pilot_runtime;
GRANT SELECT ON device_target_permissions,device_target_requests,device_target_audit,device_onboarding,device_target_status,device_target_request_status TO lp_monitor_pilot_backup;
GRANT SELECT ON SEQUENCE device_target_audit_id_seq TO lp_monitor_pilot_backup;
INSERT INTO device_target_permissions(id,branch_id,ip_address,port,protocol,protection,desired_enabled,applied_enabled,revision,applied_revision,synchronized_at)
 SELECT gen_random_uuid(),branch_id,ip_address,port,protocol,'vpn',true,true,1,1,now() FROM devices WHERE id IN (1,5) AND lifecycle_status='active';
INSERT INTO device_target_audit(target_id,action,details) SELECT id,'migrated_existing_server_approval','{"reference":"ETAPA_6.5.30"}'::jsonb FROM device_target_permissions;
"""
  h['pg'](grants,db=h['DB'],user='lp_monitor_pilot_admin',owner=True)
  permission=h['pgjson']("SELECT jsonb_build_object('runtimeCannotChangePermissions',NOT has_table_privilege('lp_monitor_pilot_runtime','device_target_permissions','UPDATE'),'runtimeCannotCreateRequests',NOT has_table_privilege('lp_monitor_pilot_runtime','device_target_requests','INSERT'),'controllerCannotReadCredentials',NOT has_table_privilege('lp_monitor_pilot_target_control','device_credentials','SELECT'),'controllerCannotUpdateDevices',NOT has_table_privilege('lp_monitor_pilot_target_control','devices','UPDATE'),'controlRoleCannotLogin',(SELECT NOT rolcanlogin FROM pg_roles WHERE rolname='lp_monitor_pilot_target_control'))",db=h['DB']);assert all(permission.values());save('SQL-ISOLATION.json',permission)
  for name in names:write(T/name,(W/'staged/tools'/name).read_bytes(),0o644)
  issuer=h['pgjson']("SELECT to_jsonb(issuer_hash) FROM admin_authorizations ORDER BY created_at DESC LIMIT 1",db=h['DB']);assert len(issuer)==64
  write(AD/'target-control-db.json',{'host':'127.0.0.1','port':5432,'database':h['DB'],'loginRole':'lp_monitor_pilot_admin','setRole':'lp_monitor_pilot_target_control','credentialsFile':str(AD/'database-credentials.json'),'issuerHash':issuer})
  drop=P('/etc/systemd/system/la-plata-it-monitor-pilot-guard.service.d/30-target-control.conf');write(drop,'[Service]\nSupplementaryGroups=laplata-monitor\n',0o644)
  envelope={'version':1,'database':h['DB'],'controlRole':'lp_monitor_pilot_target_control','databaseFile':str(AD/'target-control-db.json'),'stateFile':'/run/la-plata-it-monitor-pilot/authorized-targets.json','setName':'approved_dvr_targets','source':'10.0.111.140','gateway':'10.0.111.1','interface':'ens18','uid':999,'groupId':988,'maxTargets':256,'batchSize':4,'vpnAuthorityReference':'ETAPA_6.5.30_VPN_SUCURSALES_CONFIRMADA_POR_RESPONSABLE','caChoices':[{'id':'system','file':None,'label':'CA confiable del sistema Ubuntu'},{'id':'monitor_internal','file':str(PR/'backend-ca.pem'),'sha256':v['hash'](PR/'backend-ca.pem'),'label':'CA interna aprobada del monitor'}],'exceptions':[]}
  for p in [AD/'host-approval.json',PR/'pilot.json']:
   c=json.loads(p.read_text());m=c['managedInventory'];m['tcpTargets']=[e for e in m['tcpTargets'] if str(e['device_id'])!='1'];m['isapiTargets']=[];m['discoveryTargets']=[];m['targetControl']=envelope;write(p,c,0o640 if p==PR/'pilot.json' else 0o600,988 if p==PR/'pilot.json' else 0)
  env=(PR/'backend.env').read_text().splitlines();assert len([x for x in env if x.startswith('ISAPI_ALLOWED_TARGETS=')])==1 and len([x for x in env if x.startswith('ISAPI_DISCOVERY_TARGETS=')])==1;env=[x.split('=')[0]+"='[]'" if x.startswith(('ISAPI_ALLOWED_TARGETS=','ISAPI_DISCOVERY_TARGETS=')) else x for x in env];write(PR/'backend.env','\n'.join(env)+'\n',0o640,988)
  rules=run(['/usr/bin/node','-e',"const fs=require('fs'),N=require(process.argv[1]),c=JSON.parse(fs.readFileSync(process.argv[2]));process.stdout.write(N.render(c.uid,c));",str(T/'network.cjs'),str(AD/'host-approval.json')]).stdout
  assert '172.168.165.6 tcp dport 5900' in rules and 'tcp dport 80 ct' not in rules and '@approved_dvr_targets' in rules
  write(W/'apply.nft','delete table inet laplata_monitor_pilot\n'+rules);run(['nft','--check','--file',str(W/'apply.nft')]);run(['nft','--file',str(W/'apply.nft')]);write(AD/'monitor.nft',rules)
  assert v['foreign_nft']()==before['foreignNft'];doc=run(['nft','-j','-nn','list','table','inet','laplata_monitor_pilot']).stdout;write(W/'own-nft.json',doc);sha=run(['/usr/bin/node','-e',"const fs=require('fs'),n=require(process.argv[1]);process.stdout.write(n.hash(n.normalized(fs.readFileSync(process.argv[2],'utf8'))));",str(T/'network.cjs'),str(W/'own-nft.json')]).stdout.strip()
  for p in [AD/'host-approval.json',PR/'pilot.json']:
   c=json.loads(p.read_text());c['nftSha256']=sha;write(p,c,0o640 if p==PR/'pilot.json' else 0o600,988 if p==PR/'pilot.json' else 0)
  old=before['deployment'];oldManifest=json.loads((R/'manifests'/(old['id']+'.json')).read_text());entries={e['file']:e for e in oldManifest['files'] if e['file'].startswith('linux/')}
  for name in names:
   k='linux/production-6518/'+name;entries[k]={'file':k,'sha256':v['hash'](T/name)}
  for e in json.loads((W/'staged/MANIFEST.json').read_text())['files']:
   if e['file'].startswith('release/'):entries[e['file']]=e
  manifest={'id':id,'stage':'6.5.30','files':sorted(entries.values(),key=lambda e:e['file'])};write(R/'manifests'/(id+'.json'),manifest,0o644);d=dict(old);d.update(id=id,stage='6.5.30',baseDeploymentId=old['id'],sourcePackageSha256=SHA,toolingHash=hashlib.sha256('\n'.join(sorted(e['file']+':'+e['sha256'] for e in manifest['files'] if e['file'].startswith('linux/'))).encode()).hexdigest(),schemaHash=hashlib.sha256('\n'.join(sorted(e['file']+':'+e['sha256'] for e in manifest['files'] if e['file'].startswith('release/database/migrations/'))).encode()).hexdigest());write(R/'deployment.json',d);next=R/'current.6530-next';os.symlink('releases/'+id,next);os.replace(next,R/'current')
  run(['systemctl','daemon-reload']);run(['/usr/bin/node','-e',"const fs=require('fs'),C=require(process.argv[1]);C.synchronize(JSON.parse(fs.readFileSync(process.argv[2]))).then(x=>console.log(JSON.stringify(x))).catch(()=>process.exit(1));",str(T/'target-controller.cjs'),str(AD/'host-approval.json')])
  auth,health=n['start']('ETAPA_6.5.30_AUTORIZACION_DESDE_APLICACION');assert health['ready'] and health['scheduler_status']=='active'
  assert h['role_snapshot']()==before['roles'] and h['pg_io_state']()==before['pgIo'] and v['foreign_nft']()==before['foreignNft'];assert all(v['hash'](P('/var/backups/la-plata-it-monitor-pilot')/name)==sha for name,sha in before['backups'].items())
  counts=v['db']();assert counts['enabledDevices']==before['database']['enabledDevices'] and counts['enabledBranches']==before['database']['enabledBranches'] and counts['devices']==before['database']['devices']
  save('AUTHORIZATION.json',auth);result={'id':id,'health':health,'unit':v['n']['unit'](),'counts':counts,'seededDestinations':2,'existingDevicesUnchanged':True,'foreignNftRolesAndBackupsPreserved':True,'migrationsExecuted':1};save('APPLIED.json',result);print(json.dumps(result))
 except Exception:
  n['stop']();save('BLOCKED.json',{'failClosed':True});raise

def rollback():
 assert (W/'ROLLBACK.json').exists();n['stop']();rows=json.loads((W/'ROLLBACK.json').read_text())
 for e in rows:
  p=P(e['path']);assert str(p).startswith((str(T)+'/',str(PR)+'/',str(AD)+'/',str(R)+'/','/etc/systemd/system/la-plata-it-monitor-pilot-guard.service.d/'))
  if e.get('absent'):
   if p.exists():p.unlink()
  else:write(p,(W/'rollback'/e['backup']).read_bytes(),e['mode'],e['gid'])
 old=json.loads((W/'BEFORE.json').read_text())['deployment'];next=R/'current.6530-rollback';os.symlink('releases/'+old['id'],next);os.replace(next,R/'current');run(['systemctl','daemon-reload']);write(W/'rollback.nft','delete table inet laplata_monitor_pilot\n'+(AD/'monitor.nft').read_text());run(['nft','--check','--file',str(W/'rollback.nft')]);run(['nft','--file',str(W/'rollback.nft')]);auth,health=n['start']('ETAPA_6.5.30_REVERSION_CONTROLADA');assert health['ready'];save('ROLLED-BACK.json',{'health':health,'newSchemaPreserved':True});print(json.dumps({'rolledBack':True,'health':health}))


def refresh():
 assert not (W/'CHANGE-START.json').exists() and v['hash'](UP/'package-r2.zip')==SHA
 with zipfile.ZipFile(UP/'package-r2.zip') as zz:
  for e in zz.infolist():
   assert not e.is_dir() and not e.filename.startswith('/') and '\\' not in e.filename and '..' not in P(e.filename).parts
   dest=W/'staged'/e.filename;dest.parent.mkdir(parents=True,exist_ok=True);dest.write_bytes(zz.read(e));os.chmod(dest,0o644)
 manifest=json.loads((W/'staged/MANIFEST.json').read_text());assert manifest['stage']=='6.5.30'
 for e in manifest['files']:assert v['hash'](W/'staged'/e['file'])==e['sha256']
 save('PACKAGE.json',{'sha256':SHA,'files':len(manifest['files']),'migrationsUnchanged':13});print(json.dumps({'refreshed':True,'files':len(manifest['files'])}))
if __name__=='__main__':{'prepare':prepare,'refresh':refresh,'apply':apply,'rollback':rollback}[sys.argv[1]]()

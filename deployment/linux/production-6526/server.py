import pathlib,hashlib,json,subprocess,os,sys,zipfile,datetime,pwd,secrets,shutil,time,re
P=pathlib.Path;R=P('/opt/la-plata-it-monitor-pilot');W=R/'validation-6526';UP=P('/home/lpsupp/production-6526-upload');T=R/'tools/production-6518';AD=P('/etc/la-plata-it-monitor-pilot/admin');PR=AD.parent/'private';UNIT='la-plata-it-monitor-pilot.service';GT='la-plata-it-monitor-pilot-guard.timer';BT='la-plata-it-monitor-pilot-backup.timer'
b=P('/home/lpsupp/production-6525-upload/server.py').read_bytes();assert hashlib.sha256(b).hexdigest()=='b1877c266e5da44b532e6bcffcae0a40022b890000fa7db81ee9e7356957d12c';v={'__name__':'reviewed'};exec(compile(b,'reviewed6525','exec'),v);h=v['h'];run=v['run'];write=v['write'];v['W']=W
save=lambda name,data:write(W/name,data)
def event(text):v['event'](text)
def backup():
 run(['systemctl','start','la-plata-it-monitor-pilot-guard.service']);run(['systemctl','start','la-plata-it-monitor-pilot-backup.service'],timeout=120)
 for _ in range(160):
  state=run(['systemctl','show','la-plata-it-monitor-pilot-backup.service','-p','ActiveState','-p','Result','-p','ExecMainStatus']).stdout
  if 'ActiveState=inactive' in state:
   assert 'Result=success' in state and 'ExecMainStatus=0' in state;return
  if 'ActiveState=failed' in state:raise RuntimeError('backup_failed')
  time.sleep(.25)
 raise RuntimeError('backup_deadline')
def prepare():
 assert not W.exists();W.mkdir(mode=0o700);save('PLAN.json',{'stage':'6.5.26','scope':'expand exclusive monitor database and rotate administrative key; TCP pilot only DVR65:80, no HTTP credentials','enabledDevicesBeforeApply':0,'deviceTargets':1,'otherApplicationsUntouched':True});event('snapshot_before_mutations')
 before={'host':h['base_helpers']()['baseline'](),'roles':h['role_snapshot'](),'pgIo':h['pg_io_state'](),'database':v['db'](),'foreignNft':v['foreign_nft'](),'deployment':json.loads((R/'deployment.json').read_text())};assert before['database']['global'] is False and before['database']['devices']==1 and before['database']['enabledDevices']==0 and before['database']['checks']==0
 backup();before['backups']={p.name:v['hash'](p) for p in P('/var/backups/la-plata-it-monitor-pilot').glob('*.dump.cms')};save('BEFORE.json',before)
 package=UP/'package.zip';assert v['hash'](package)==PACKAGE_SHA;staged=W/'staged';staged.mkdir(mode=0o700)
 with zipfile.ZipFile(package) as z:
  assert len(z.infolist())<5000
  for e in z.infolist():
   name=e.filename;assert e.file_size<10000000 and not name.startswith('/') and '..' not in P(name).parts
   if e.is_dir() or name.startswith('/') or '\\' in name or '..' in P(name).parts:raise RuntimeError('unsafe_archive_path')
   p=staged/name;p.parent.mkdir(parents=True,exist_ok=True);write(p,z.read(e),0o644)
 m=json.loads((staged/'MANIFEST.json').read_text());assert m['stage']=='6.5.26' and len(m['files'])<5000
 for f in m['files']:assert v['hash'](staged/f['file'])==f['sha256']
 ledger=h['pgjson']('SELECT json_agg(json_build_object(\'name\',name,\'checksum\',checksum) ORDER BY name) FROM schema_migrations',db=h['DB']);assert len(ledger)==10
 for row in ledger:assert v['hash'](staged/'release/database/migrations'/row['name'])==row['checksum']
 save('MIGRATIONS-BEFORE.json',ledger);assert v['hash'](UP/'client-public.pem')=='bbb1b68859bb8b467d3b564b49ca6f3af55354a7110ae8cc18d42ba90d34ca6e';save('PACKAGE.json',{'sha256':PACKAGE_SHA,'files':len(m['files']),'originalMigrationsVerified':10});print(json.dumps({'prepared':True,'files':len(m['files']),'migrationsPending':['011_managed_connectivity.sql']}))
def apply():
 assert json.loads((W/'NATIVE.json').read_text())['passed'];assert not (W/'ROLLBACK.json').exists();assert v['db']()['global'] is False
 staged=W/'staged';m=json.loads((staged/'MANIFEST.json').read_text());before=json.loads((W/'BEFORE.json').read_text());d=before['deployment'];oldid=d['id'];oldmanifest=json.loads((R/'manifests'/(oldid+'.json')).read_text());assert len(oldmanifest['files'])==910
 rollback=W/'rollback';rollback.mkdir(mode=0o700);rows=[];paths=[T/name for name in ['entry.cjs','managed.cjs','commissioning-check.cjs','authorization.cjs','network.cjs']]+[AD/'operator.json',PR/'backend.env',AD/'host-approval.json',PR/'pilot.json',AD/'monitor.nft',R/'deployment.json']
 for i,p in enumerate(paths):
  row={'path':str(p),'exists':p.exists()}
  if p.exists():
   st=p.stat();row.update(sha256=v['hash'](p),mode=st.st_mode&0o777,uid=st.st_uid,gid=st.st_gid,backup=str(i));write(rollback/str(i),p.read_bytes())
  rows.append(row)
 save('ROLLBACK.json',rows);event('stop_only_monitor_before_schema_and_runtime_extension');run(['systemctl','stop',UNIT,GT,BT,'la-plata-it-monitor-pilot-backup.service'])
 try:
  newId=datetime.datetime.now(datetime.timezone.utc).strftime('%Y%m%dT%H%M%SZ')+'-'+secrets.token_hex(4);release=R/'releases'/newId;assert not release.exists();shutil.copytree(staged/'release',release);os.chmod(release,0o755)
  for p in release.rglob('*'):os.chmod(p,0o755 if p.is_dir() else 0o644)
  for name in ['entry.cjs','managed.cjs','commissioning-check.cjs','authorization.cjs','network.cjs']:write(T/name,(staged/'tools'/name).read_bytes(),0o644)
  sql=(release/'database/migrations/011_managed_connectivity.sql').read_text();checksum=v['hash'](release/'database/migrations/011_managed_connectivity.sql');policy=(staged/'managed-permissions.sql').read_text(encoding='utf-8-sig');
  transaction="BEGIN; SELECT pg_advisory_xact_lock(724103501); DO $$ BEGIN IF current_database()<>'laplata_monitor_pilot' THEN RAISE EXCEPTION 'Bad destination'; END IF; END $$;\n"+sql+"\nINSERT INTO schema_migrations(name,checksum) VALUES('011_managed_connectivity.sql','"+checksum+"');\n"+policy+'\nCOMMIT;'
  h['pg'](transaction,db=h['DB'],user='lp_monitor_pilot_admin',owner=True);event('migration_011_and_explicit_pilot_restriction_removal_committed_only_monitor_db')
  ledger=h['pgjson']("SELECT json_agg(json_build_object('name',name,'checksum',checksum) ORDER BY name) FROM schema_migrations",db=h['DB']);assert len(ledger)==11
  for row in ledger:assert v['hash'](release/'database/migrations'/row['name'])==row['checksum']
  save('MIGRATIONS-AFTER.json',ledger)
  host=json.loads((AD/'host-approval.json').read_text());pilot=json.loads((PR/'pilot.json').read_text());managed={'version':1,'approvalReference':'ETAPA_6.5.26','maxConcurrency':2,'defaultIntervalSeconds':900,'tcpTargets':[{'device_id':'1','ip':'172.168.165.8','port':80,'check_type':'tcp_connect','approval_reference':'ETAPA_6.5.26_PILOTO_65_TCP_SIN_CREDENCIALES'}],'isapiTargets':[]}
  for c in [host,pilot]:c['managedInventory']=managed
  write(AD/'host-approval.json',host);write(PR/'pilot.json',pilot,0o640,988)
  token=secrets.token_urlsafe(32);write(AD/'operator.json',{'token':token});environment=(PR/'backend.env').read_text();environment,n=re.subn(r'^INVENTORY_ADMIN_TOKEN_SHA256=.*$', 'INVENTORY_ADMIN_TOKEN_SHA256='+hashlib.sha256(token.encode()).hexdigest(),environment,flags=re.M);assert n==1;write(PR/'backend.env',environment,0o640,988)
  script="const fs=require('fs'),crypto=require('crypto');let s='';process.stdin.on('data',b=>s+=b);process.stdin.on('end',()=>process.stdout.write(crypto.publicEncrypt({key:fs.readFileSync(process.argv[1]),oaepHash:'sha256'},Buffer.from(s)).toString('base64')));"
  cipher=subprocess.run(['/usr/bin/node','-e',script,str(UP/'client-public.pem')],input=json.dumps({'token':token}),text=True,capture_output=True,check=True,env={'PATH':'/usr/bin:/bin'}).stdout.strip();import base64;encrypted=UP/'operator.encrypted';write(encrypted,base64.b64decode(cipher));acct=pwd.getpwnam('lpsupp');os.chown(encrypted,acct.pw_uid,acct.pw_gid)
  rules=run(['/usr/bin/node','-e',"const fs=require('fs'),n=require(process.argv[1]),c=JSON.parse(fs.readFileSync(process.argv[2]));process.stdout.write(n.render(c.uid,c));",str(T/'network.cjs'),str(AD/'host-approval.json')]).stdout
  assert 'flush' not in rules and rules.count('ip daddr 172.168.165.8 tcp dport 80')==1;write(AD/'monitor.nft',rules);write(W/'own-table.nft','delete table inet laplata_monitor_pilot\n'+rules);run(['nft','--check','--file',str(W/'own-table.nft')]);run(['nft','--file',str(W/'own-table.nft')]);assert v['foreign_nft']()==before['foreignNft'];nft=run(['nft','-j','-nn','list','table','inet','laplata_monitor_pilot']).stdout;write(W/'own-nft.json',nft)
  host['nftSha256']=run(['/usr/bin/node','-e',"const fs=require('fs'),n=require(process.argv[1]);process.stdout.write(n.hash(n.normalized(fs.readFileSync(process.argv[2],'utf8'))));",str(T/'network.cjs'),str(W/'own-nft.json')]).stdout.strip();write(AD/'host-approval.json',host)
  entries={e['file']:e for e in oldmanifest['files'] if e['file'].startswith('linux/')}
  for name in ['entry.cjs','managed.cjs','commissioning-check.cjs','authorization.cjs','network.cjs']:entries['linux/production-6518/'+name]={'file':'linux/production-6518/'+name,'sha256':v['hash'](T/name)}
  for e in m['files']:
   if e['file'].startswith('release/'):entries[e['file']]=e
  manifest={'id':newId,'stage':'6.5.26','files':sorted(entries.values(),key=lambda e:e['file'])};write(R/'manifests'/(newId+'.json'),manifest,0o644)
  d.update(id=newId,stage='6.5.26',baseDeploymentId=oldid,sourcePackageSha256=PACKAGE_SHA,toolingHash=hashlib.sha256('\n'.join(sorted(e['file']+':'+e['sha256'] for e in manifest['files'] if e['file'].startswith('linux/'))).encode()).hexdigest(),schemaHash=hashlib.sha256('\n'.join(sorted(e['file']+':'+e['sha256'] for e in manifest['files'] if e['file'].startswith('release/database/migrations/'))).encode()).hexdigest());write(R/'deployment.json',d)
  temp=R/'current.6526-next';os.symlink('releases/'+newId,temp);os.replace(temp,R/'current')
  auth=json.loads(run(['/usr/bin/node',str(T/'authorization.cjs'),'grant','--confirm=AUTHORIZE_PERSISTENT_BACKEND','--reference=ETAPA_6.5.26_GESTION_Y_PILOTO_TCP_65']).stdout);save('AUTHORIZATION.json',auth);run(['/usr/bin/node',str(T/'profile/ensure-network.cjs')]);run(['systemctl','start',UNIT]);health=v['n']['health']();assert health['scheduler_status']=='disabled';run(['systemctl','start',BT]);assert h['role_snapshot']()==before['roles'];assert h['pg_io_state']()==before['pgIo'];save('APPLIED.json',{'deploymentId':newId,'health':health,'unit':v['n']['unit'](),'files':len(manifest['files']),'schemaHash':d['schemaHash'],'operatorKeyRotated':True,'operatorKeyPrinted':False,'encryptedDeliverySha256':v['hash'](encrypted),'isapiTargets':0,'tcpTargets':1,'globalEnabled':False});event('managed_backend_started_disabled_new_key_encrypted_for_windows');print(json.dumps({'applied':True,'health':health,'encryptedDeliverySha256':v['hash'](encrypted)}))
 except Exception as error:
  run(['systemctl','stop',UNIT,GT,BT],check=False);event('fail_closed:'+str(error));raise

def queue():
 assert not (W/'PILOT-QUEUED.json').exists();c=json.loads((PR/'pilot.json').read_text());assert c['managedInventory']['tcpTargets'][0]['ip']=='172.168.165.8' and not c['managedInventory']['isapiTargets'];s=v['db']();assert s['global'] is True and s['enabledDevices']==1 and s['enabledBranches']==1
 h['pg']("BEGIN; DO $$ BEGIN IF NOT EXISTS(SELECT 1 FROM devices d JOIN branches b ON b.id=d.branch_id JOIN device_monitoring m ON m.device_id=d.id WHERE d.id=1 AND b.number=65 AND host(d.ip_address)='172.168.165.8' AND d.port=80 AND d.enabled AND b.enabled AND m.check_method='tcp_connect') THEN RAISE EXCEPTION 'Pilot not authorized'; END IF; END $$; UPDATE device_monitoring SET next_due_at=now()+interval '10 seconds' WHERE device_id=1; COMMIT;",db=h['DB'],user='lp_monitor_pilot_admin',owner=True);save('PILOT-QUEUED.json',{'deviceId':'1','source':'automatic','scope':'TCP only, no credentials','initialDueSeconds':10,'normalIntervalSeconds':900});event('explicit_first_pilot_check_queued_not_mass_dispatch');print(json.dumps({'queued':True}))
PACKAGE_SHA='8a5c2d2a097e79a25969d7e3e2a9db9c67cb53f0b257288635845902191c6baf'
if __name__=='__main__':{'prepare':prepare,'apply':apply,'queue':queue}[sys.argv[1]]()

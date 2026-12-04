import pathlib,json,hashlib,zipfile,os,shutil,datetime,secrets,sys,time
P=pathlib.Path;R=P('/opt/la-plata-it-monitor-pilot');W=R/'validation-6527';UP=P('/home/lpsupp/production-6527-upload');T=R/'tools/production-6518';AD=P('/etc/la-plata-it-monitor-pilot/admin');PR=AD.parent/'private'
b=P('/home/lpsupp/production-6526-upload/server.py').read_bytes();assert hashlib.sha256(b).hexdigest()=='bdd95f5bbbb48393926c12634dc519f06f7c84a5d6598ffe19b2eed44746b1ec';n={'__name__':'reviewed'};exec(compile(b,'reviewed6526','exec'),n);run=n['run'];h=n['h'];v=n['v'];write=n['write'];save=lambda name,data:write(W/name,data)
PACKAGE_SHA='072373c50dd92619cf5cf90b808c35839c113d239f6fd57a184def8a1ae11384'
def health():
 for _ in range(30):
  r=run(['/usr/bin/node',str(T/'health.cjs')],check=False,timeout=8)
  if r.returncode==0:
   value=json.loads(r.stdout)
   if value.get('ready'):return value
  time.sleep(.5)
 raise RuntimeError('health_not_ready')
def prepare():
 assert not W.exists();assert health()['scheduler_status']=='active';W.mkdir(mode=0o700)
 save('PLAN.json',{'stage':'6.5.27','scope':'ICMP support, no new real destinations or permissions; preserve TCP DVR65 only','automaticMonitoringAlreadyActive':True,'noDvrCredentials':True,'otherApplicationsUntouched':True})
 before={'health':health(),'database':v['db'](),'roles':h['role_snapshot'](),'pgIo':h['pg_io_state'](),'foreignNft':v['foreign_nft'](),'nft':run(['nft','-j','-nn','list','table','inet','laplata_monitor_pilot']).stdout,'deployment':json.loads((R/'deployment.json').read_text()),'backups':{p.name:v['hash'](p) for p in P('/var/backups/la-plata-it-monitor-pilot').glob('*.dump.cms')}};assert before['database']['enabledDevices']==1 and before['database']['credentials']==0
 save('BEFORE.json',before);package=UP/'package-r2.zip';assert v['hash'](package)==PACKAGE_SHA
 staged=W/'staged';staged.mkdir(mode=0o700)
 with zipfile.ZipFile(package) as z:
  assert len(z.infolist())<2000 and sum(e.file_size for e in z.infolist())<50000000
  for e in z.infolist():
   assert not e.filename.startswith('/') and '\\' not in e.filename and '..' not in P(e.filename).parts and e.file_size<10000000
   if e.is_dir():continue
   p=staged/e.filename;p.parent.mkdir(parents=True,exist_ok=True);write(p,z.read(e),0o644)
 m=json.loads((staged/'MANIFEST.json').read_text());assert m['stage']=='6.5.27'
 for f in m['files']:assert v['hash'](staged/f['file'])==f['sha256']
 ledger=h['pgjson']("SELECT json_agg(json_build_object('name',name,'checksum',checksum) ORDER BY name) FROM schema_migrations",db=h['DB']);assert len(ledger)==11
 for row in ledger:assert v['hash'](staged/'release/database/migrations'/row['name'])==row['checksum']
 save('PACKAGE.json',{'stage':'6.5.27','sha256':PACKAGE_SHA,'files':len(m['files']),'previousMigrationsVerified':11});print(json.dumps({'prepared':True,'files':len(m['files']),'pendingMigration':'012_icmp_connectivity.sql'}))
def apply():
 assert json.loads((W/'NATIVE.json').read_text())['passed'];assert not (W/'APPLIED.json').exists();before=json.loads((W/'BEFORE.json').read_text());assert h['role_snapshot']()==before['roles'];assert v['foreign_nft']()==before['foreignNft'];assert health()['ready'];n['backup']()
 staged=W/'staged';m=json.loads((staged/'MANIFEST.json').read_text());rollback=W/'rollback';assert not rollback.exists();rollback.mkdir(mode=0o700);paths=[T/name for name in ['entry.cjs','managed.cjs','network.cjs']]+[AD/'host-approval.json',PR/'pilot.json',R/'deployment.json'];rows=[]
 for i,p in enumerate(paths):
  st=p.stat();write(rollback/str(i),p.read_bytes());rows.append({'path':str(p),'backup':str(i),'mode':st.st_mode&0o777,'uid':st.st_uid,'gid':st.st_gid})
 save('ROLLBACK.json',rows);oldid=before['deployment']['id'];oldmanifest=json.loads((R/'manifests'/(oldid+'.json')).read_text());save('CHANGE-START.json',{'at':datetime.datetime.now(datetime.timezone.utc).isoformat(),'steps':['stop own monitor units','apply additive migration012 to pilot only','replace own release and three tools','renew integrity approval','start own monitor preserving global intention'],'noNetworkRuleChanges':True})
 run(['systemctl','stop',n['UNIT'],n['GT'],n['BT'],'la-plata-it-monitor-pilot-guard.service','la-plata-it-monitor-pilot-backup.service'])
 try:
  newId=datetime.datetime.now(datetime.timezone.utc).strftime('%Y%m%dT%H%M%SZ')+'-'+secrets.token_hex(4);release=R/'releases'/newId;shutil.copytree(staged/'release',release);os.chmod(release,0o755)
  for p in release.rglob('*'):os.chmod(p,0o755 if p.is_dir() else 0o644)
  sql=(release/'database/migrations/012_icmp_connectivity.sql').read_text();checksum=v['hash'](release/'database/migrations/012_icmp_connectivity.sql')
  transaction="BEGIN; SELECT pg_advisory_xact_lock(724103501); DO $$ BEGIN IF current_database()<>'laplata_monitor_pilot' OR EXISTS(SELECT 1 FROM schema_migrations WHERE name='012_icmp_connectivity.sql') THEN RAISE EXCEPTION 'Bad migration destination'; END IF; END $$;\n"+sql+"\nINSERT INTO schema_migrations(name,checksum) VALUES('012_icmp_connectivity.sql','"+checksum+"'); COMMIT;"
  h['pg'](transaction,db=h['DB'],user='lp_monitor_pilot_admin',owner=True)
  for name in ['entry.cjs','managed.cjs','network.cjs']:write(T/name,(staged/'tools'/name).read_bytes(),0o644)
  for p in [AD/'host-approval.json',PR/'pilot.json']:
   c=json.loads(p.read_text());assert len(c['managedInventory']['tcpTargets'])==1 and not c['managedInventory']['isapiTargets'];c['managedInventory']['approvalReference']='ETAPA_6.5.27';c['managedInventory']['icmpTargets']=[];write(p,c,0o640 if p==PR/'pilot.json' else 0o600,988 if p==PR/'pilot.json' else 0)
  # El render debe continuar EXACTAMENTE igual; no se autorizan destinos nuevos.
  rendered=run(['/usr/bin/node','-e',"const fs=require('fs');process.stdout.write(require(process.argv[1]).render(999,JSON.parse(fs.readFileSync(process.argv[2]))));",str(T/'network.cjs'),str(AD/'host-approval.json')]).stdout
  assert rendered==(AD/'monitor.nft').read_text(),'network_policy_changed_unexpectedly'
  entries={e['file']:e for e in oldmanifest['files'] if e['file'].startswith('linux/')}
  for name in ['entry.cjs','managed.cjs','network.cjs']:entries['linux/production-6518/'+name]={'file':'linux/production-6518/'+name,'sha256':v['hash'](T/name)}
  for e in m['files']:
   if e['file'].startswith('release/'):entries[e['file']]=e
  manifest={'id':newId,'stage':'6.5.27','files':sorted(entries.values(),key=lambda e:e['file'])};write(R/'manifests'/(newId+'.json'),manifest,0o644)
  d=before['deployment'];d.update(id=newId,stage='6.5.27',baseDeploymentId=oldid,sourcePackageSha256=PACKAGE_SHA,toolingHash=hashlib.sha256('\n'.join(sorted(e['file']+':'+e['sha256'] for e in manifest['files'] if e['file'].startswith('linux/'))).encode()).hexdigest(),schemaHash=hashlib.sha256('\n'.join(sorted(e['file']+':'+e['sha256'] for e in manifest['files'] if e['file'].startswith('release/database/migrations/'))).encode()).hexdigest());write(R/'deployment.json',d)
  temp=R/'current.6527-next';os.symlink('releases/'+newId,temp);os.replace(temp,R/'current')
  auth=json.loads(run(['/usr/bin/node',str(T/'authorization.cjs'),'grant','--confirm=AUTHORIZE_PERSISTENT_BACKEND','--reference=ETAPA_6.5.27_ICMP_PREPARADO_TCP_65']).stdout);save('AUTHORIZATION.json',auth);run(['/usr/bin/node',str(T/'profile/ensure-network.cjs')]);run(['systemctl','start',n['UNIT']]);run(['systemctl','start',n['BT']]);actual=health();assert actual['ready'] and actual['scheduler_status']=='active';assert h['role_snapshot']()==before['roles'];assert h['pg_io_state']()==before['pgIo'];assert v['foreign_nft']()==before['foreignNft'];assert run(['nft','-j','-nn','list','table','inet','laplata_monitor_pilot']).stdout==before['nft'];assert all(v['hash'](P('/var/backups/la-plata-it-monitor-pilot')/file)==sha for file,sha in before['backups'].items())
  ledger=h['pgjson']("SELECT json_agg(json_build_object('name',name,'checksum',checksum) ORDER BY name) FROM schema_migrations",db=h['DB']);assert len(ledger)==12
  for row in ledger:assert v['hash'](release/'database/migrations'/row['name'])==row['checksum']
  save('MIGRATIONS.json',ledger);save('APPLIED.json',{'deploymentId':newId,'health':actual,'state':v['db'](),'unit':v['n']['unit'](),'packageSha256':PACKAGE_SHA,'icmpTargets':0,'tcpTargets':1,'rolesOfOtherAppsUnchanged':True,'postgresIoUnchanged':True,'allNftRulesUnchanged':True,'oldBackupsUnchanged':True,'credentialsUnchanged':True});print(json.dumps({'applied':True,'deploymentId':newId,'health':actual,'realTargets':1,'icmpTargets':0}))
 except Exception:
  run(['systemctl','stop',n['UNIT'],n['GT'],n['BT']],check=False);save('BLOCKED.json',{'failedClosed':True,'pilotStopped':True,'reviewRequired':True});raise
if __name__=='__main__':{'prepare':prepare,'apply':apply}[sys.argv[1]]()
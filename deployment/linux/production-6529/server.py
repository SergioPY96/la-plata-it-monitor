import pathlib,json,hashlib,zipfile,os,shutil,datetime,secrets,sys
P=pathlib.Path;p=P('/home/lpsupp/production-6528-upload/server.py');b=p.read_bytes();assert hashlib.sha256(b).hexdigest()=='94c3336e3ad1a30a2d3bd771ff3cd64aa310b211c9820c504e1b6aad7de49e55';n={'__name__':'reviewed'};exec(compile(b,str(p),'exec'),n);R=n['R'];T=n['T'];W=R/'validation-6529';UP=P('/home/lpsupp/production-6529-upload');run=n['run'];h=n['h'];v=n['v'];write=n['write'];save=lambda name,data:write(W/name,data);SHA='2323245a689beb02c3f4994941565a3405703d3104fffa230ce61a26b3a17032'
def prepare():
 assert (W/'PRECHECK.json').exists() and not (W/'staged').exists();assert json.loads((W/'PRECHECK.json').read_text())['userApprovedSecureChannel'] is False;policy=json.loads((n['PR']/'pilot.json').read_text());assert not policy['managedInventory']['isapiTargets'];state=v['db']();assert state['credentials']==0 and state['enabledDevices']==2
 before={'health':n['a']['health'](),'unit':v['n']['unit'](),'database':state,'roles':h['role_snapshot'](),'pgIo':h['pg_io_state'](),'foreignNft':v['foreign_nft'](),'ownNft':run(['nft','-j','-nn','list','table','inet','laplata_monitor_pilot']).stdout,'deployment':json.loads((R/'deployment.json').read_text()),'backups':{p.name:v['hash'](p) for p in P('/var/backups/la-plata-it-monitor-pilot').glob('*.dump.cms')}};save('BEFORE.json',before);save('PLAN.json',{'scope':'stored diagnostic view and identity fields only; no new device requests','secureChannelApproved':False,'noCredentialsProvisioned':True,'noMigration':True,'noNetworkRuleChanges':True})
 assert v['hash'](UP/'package.zip')==SHA;staged=W/'staged';staged.mkdir(mode=0o700)
 with zipfile.ZipFile(UP/'package.zip') as z:
  assert len(z.infolist())<2000 and sum(e.file_size for e in z.infolist())<50000000
  for e in z.infolist():
   assert not e.is_dir() and not e.filename.startswith('/') and '\\' not in e.filename and '..' not in P(e.filename).parts
   dest=staged/e.filename;dest.parent.mkdir(parents=True,exist_ok=True);write(dest,z.read(e),0o644)
 m=json.loads((staged/'MANIFEST.json').read_text());assert m['stage']=='6.5.29'
 for e in m['files']:assert v['hash'](staged/e['file'])==e['sha256']
 ledger=h['pgjson']("SELECT json_agg(json_build_object('name',name,'checksum',checksum) ORDER BY name) FROM schema_migrations",db=h['DB']);assert len(ledger)==13
 for e in ledger:assert v['hash'](staged/'release/database/migrations'/e['name'])==e['checksum']
 save('PACKAGE.json',{'sha256':SHA,'files':len(m['files']),'migrationsUnchanged':13});print(json.dumps({'prepared':True,'files':len(m['files'])}))
def apply():
 assert json.loads((W/'NATIVE.json').read_text())['passed'];assert not (W/'APPLIED.json').exists();before=json.loads((W/'BEFORE.json').read_text());n['a']['n']['backup']();save('CHANGE-START.json',{'at':datetime.datetime.now(datetime.timezone.utc).isoformat(),'scope':'code-only, no migration, no destination changes'});rollback=W/'rollback';rollback.mkdir(mode=0o700);paths=[n['AD']/'host-approval.json',n['PR']/'pilot.json',R/'deployment.json'];rows=[]
 for i,p in enumerate(paths):
  st=p.stat();write(rollback/str(i),p.read_bytes());rows.append({'path':str(p),'backup':str(i),'mode':st.st_mode&0o777,'gid':st.st_gid})
 save('ROLLBACK.json',rows);n['stop']()
 try:
  id=datetime.datetime.now(datetime.timezone.utc).strftime('%Y%m%dT%H%M%SZ')+'-'+secrets.token_hex(4);release=R/'releases'/id;shutil.copytree(W/'staged/release',release);os.chmod(release,0o755)
  for p in release.rglob('*'):os.chmod(p,0o755 if p.is_dir() else 0o644)
  m=json.loads((W/'staged/MANIFEST.json').read_text());d=dict(before['deployment']);old=json.loads((R/'manifests'/(d['id']+'.json')).read_text());entries={e['file']:e for e in old['files'] if e['file'].startswith('linux/')}
  for e in m['files']:entries[e['file']]=e
  manifest={'id':id,'stage':'6.5.29','scope':'stored-only-overview','files':sorted(entries.values(),key=lambda e:e['file'])};write(R/'manifests'/(id+'.json'),manifest,0o644);d.update(id=id,stage='6.5.29',baseDeploymentId=before['deployment']['id'],sourcePackageSha256=SHA);write(R/'deployment.json',d);next=R/'current.6529-next';os.symlink('releases/'+id,next);os.replace(next,R/'current');auth,health=n['start']('ETAPA_6.5.29_VISTA_GUARDADA_SIN_ISAPI_REAL');assert health['ready'] and health['scheduler_status']=='active';assert h['role_snapshot']()==before['roles'] and h['pg_io_state']()==before['pgIo'] and v['foreign_nft']()==before['foreignNft'];assert run(['nft','-j','-nn','list','table','inet','laplata_monitor_pilot']).stdout==before['ownNft'];assert all(v['hash'](P('/var/backups/la-plata-it-monitor-pilot')/name)==sha for name,sha in before['backups'].items());save('AUTHORIZATION.json',auth);result={'id':id,'health':health,'unit':v['n']['unit'](),'state':v['db'](),'allNftRolesAndPostgresIoUnchanged':True,'migrationsExecuted':0,'isapiStillBlocked':True};save('APPLIED.json',result);print(json.dumps(result))
 except Exception:n['stop']();raise
if __name__=='__main__':{'prepare':prepare,'apply':apply}[sys.argv[1]]()
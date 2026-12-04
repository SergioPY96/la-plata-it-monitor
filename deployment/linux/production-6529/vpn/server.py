import pathlib,json,hashlib,zipfile,os,shutil,datetime,secrets,sys
P=pathlib.Path;p=P('/home/lpsupp/production-6529-upload/server.py');b=p.read_bytes();assert hashlib.sha256(b).hexdigest()=='5dfd1fe61107ef84de08501b5c922eb5010d339747c0b4fed9febd319f7ab3a5';z={'__name__':'reviewed'};exec(compile(b,str(p),'exec'),z);R=z['R'];T=z['T'];h=z['h'];v=z['v'];n=z['n'];run=z['run'];write=z['write'];AD=n['AD'];PR=n['PR'];W=R/'validation-6529-vpn';UP=P('/home/lpsupp/production-6529-vpn-upload');save=lambda name,value:write(W/name,value)
SHA='9730b75f0da928c58fe9cf2bd359c617351e7df5d01f266fbe9dcd57e500a5ad';APPROVAL_SHA='e829fbec2e53f2c0aab386c6da6dde21561c2d0f294a8c5b0494e821bea920f2'
TOOLS={'managed.cjs':'a0e86620232965c259fbfd9e400225d97d8b9b07281cbe4609960ed960bb2a2b','authorization.cjs':'8c0e97848f1d8693faed05d7ce3bade9d2b74605f10f2663f8ec872ae3a99e71'}
def prepare():
 assert not W.exists();assert n['a']['health']()['ready'];assert v['hash'](UP/'package.zip')==SHA and v['hash'](UP/'APPROVAL.json')==APPROVAL_SHA
 for name,sha in TOOLS.items():assert v['hash'](T/name)==sha
 route=json.loads(run(['ip','-j','route','get','172.168.165.8']).stdout);assert len(route)==1 and route[0]['dev']=='ens18' and route[0]['gateway']=='10.0.111.1' and route[0]['prefsrc']=='10.0.111.140'
 before={'health':n['a']['health'](),'database':v['db'](),'unit':v['n']['unit'](),'roles':h['role_snapshot'](),'pgIo':h['pg_io_state'](),'foreignNft':v['foreign_nft'](),'ownNft':run(['nft','-j','-nn','list','table','inet','laplata_monitor_pilot']).stdout,'deployment':json.loads((R/'deployment.json').read_text()),'backups':{p.name:v['hash'](p) for p in P('/var/backups/la-plata-it-monitor-pilot').glob('*.dump.cms')}};assert before['database']['credentials']==0 and before['database']['enabledDevices']==2
 W.mkdir(mode=0o700);save('BEFORE.json',before);save('PLAN.json',{'scope':'one server-approved VPN target; manual ISAPI and secure credential form','approvalSource':'explicit project-owner confirmation of end-to-end VPN','gatewayCryptoIndependentlyVerified':False,'noDeviceActivation':True,'noMigration':True,'noNftChange':True});staged=W/'staged';staged.mkdir(mode=0o700)
 with zipfile.ZipFile(UP/'package.zip') as zz:
  assert len(zz.infolist())<2000 and sum(e.file_size for e in zz.infolist())<50000000
  for e in zz.infolist():
   assert not e.is_dir() and not e.filename.startswith('/') and '\\' not in e.filename and '..' not in P(e.filename).parts
   dest=staged/e.filename;dest.parent.mkdir(parents=True,exist_ok=True);write(dest,zz.read(e),0o644)
 manifest=json.loads((staged/'MANIFEST.json').read_text());assert manifest['stage']=='6.5.29-vpn'
 for e in manifest['files']:assert v['hash'](staged/e['file'])==e['sha256']
 ledger=h['pgjson']("SELECT json_agg(json_build_object('name',name,'checksum',checksum) ORDER BY name) FROM schema_migrations",db=h['DB']);assert len(ledger)==13
 for e in ledger:assert v['hash'](staged/'release/database/migrations'/e['name'])==e['checksum']
 save('PACKAGE.json',{'sha256':SHA,'files':len(manifest['files']),'migrationsUnchanged':13});print(json.dumps({'prepared':True,'files':len(manifest['files'])}))

def apply():
 assert json.loads((W/'NATIVE.json').read_text())['passed'];assert not (W/'APPLIED.json').exists();before=json.loads((W/'BEFORE.json').read_text());n['a']['n']['backup']();rollback=W/'rollback';rollback.mkdir(mode=0o700);paths=[AD/'host-approval.json',PR/'pilot.json',PR/'backend.env',R/'deployment.json',T/'managed.cjs',T/'authorization.cjs'];rows=[]
 for i,p in enumerate(paths):
  st=p.stat();write(rollback/str(i),p.read_bytes());rows.append({'path':str(p),'backup':str(i),'mode':st.st_mode&0o777,'gid':st.st_gid})
 save('ROLLBACK.json',rows);save('CHANGE-START.json',{'at':datetime.datetime.now(datetime.timezone.utc).isoformat(),'globalSchedulerIntentPreserved':True,'noSecretsChanged':True});n['stop']()
 try:
  id=datetime.datetime.now(datetime.timezone.utc).strftime('%Y%m%dT%H%M%SZ')+'-'+secrets.token_hex(4);release=R/'releases'/id;shutil.copytree(W/'staged/release',release);os.chmod(release,0o755)
  for p in release.rglob('*'):os.chmod(p,0o755 if p.is_dir() else 0o644)
  for name in ['managed.cjs','authorization.cjs','vpn.cjs']:write(T/name,(W/'staged/tools'/name).read_bytes(),0o644)
  proof=json.loads((UP/'APPROVAL.json').read_text());assert proof['assertion']=='owner_confirmed_end_to_end';write(PR/'vpn65-approval.json',(UP/'APPROVAL.json').read_bytes(),0o640,988);approval=dict(proof,evidence_file=str(PR/'vpn65-approval.json'),evidence_sha256=APPROVAL_SHA)
  entry={'device_id':'1','ip':'172.168.165.8','port':80,'protocol':'http','allow_insecure_http':True,'transport_security':'approved_vpn','vpn_approval_reference':proof['reference'],'vpn_approval_sha256':APPROVAL_SHA,'approval_reference':proof['reference']}
  for p in [AD/'host-approval.json',PR/'pilot.json']:
   c=json.loads(p.read_text());assert c['transport']=='blocked' and not c['managedInventory']['isapiTargets'];c['managedInventory']['isapiTargets']=[entry];c['managedInventory']['vpnApproval']=approval;write(p,c,0o640 if p==PR/'pilot.json' else 0o600,988 if p==PR/'pilot.json' else 0)
  env=(PR/'backend.env').read_text().splitlines();assert len([x for x in env if x.startswith('ISAPI_ALLOWED_TARGETS=')])==1;env=["ISAPI_ALLOWED_TARGETS='"+json.dumps([entry],separators=(',',':'))+"'" if x.startswith('ISAPI_ALLOWED_TARGETS=') else x for x in env];write(PR/'backend.env','\n'.join(env)+'\n',0o640,988)
  old=before['deployment'];oldManifest=json.loads((R/'manifests'/(old['id']+'.json')).read_text());entries={e['file']:e for e in oldManifest['files'] if e['file'].startswith('linux/')}
  for name in ['managed.cjs','authorization.cjs','vpn.cjs']:
   key='linux/production-6518/'+name;entries[key]={'file':key,'sha256':v['hash'](T/name)}
  for e in json.loads((W/'staged/MANIFEST.json').read_text())['files']:
   if e['file'].startswith('release/'):entries[e['file']]=e
  manifest={'id':id,'stage':'6.5.29-vpn','files':sorted(entries.values(),key=lambda e:e['file'])};write(R/'manifests'/(id+'.json'),manifest,0o644);d=dict(old);d.update(id=id,stage='6.5.29-vpn',baseDeploymentId=old['id'],sourcePackageSha256=SHA,toolingHash=hashlib.sha256('\n'.join(sorted(e['file']+':'+e['sha256'] for e in manifest['files'] if e['file'].startswith('linux/'))).encode()).hexdigest());write(R/'deployment.json',d);next=R/'current.6529-vpn-next';os.symlink('releases/'+id,next);os.replace(next,R/'current')
  run(['runuser','-u','laplata-monitor','--','node','-e',"const fs=require('fs'),v=require(process.argv[1]),c=JSON.parse(fs.readFileSync(process.argv[2]));v.check(c,c.managedInventory.isapiTargets[0]);",str(T/'vpn.cjs'),str(PR/'pilot.json')]);auth,health=n['start']('ETAPA_6.5.29_DVR65_VPN_CONFIRMADA');assert health['ready'] and health['scheduler_status']=='active';assert h['role_snapshot']()==before['roles'] and h['pg_io_state']()==before['pgIo'] and v['foreign_nft']()==before['foreignNft'];assert run(['nft','-j','-nn','list','table','inet','laplata_monitor_pilot']).stdout==before['ownNft'];assert all(v['hash'](P('/var/backups/la-plata-it-monitor-pilot')/name)==sha for name,sha in before['backups'].items());save('AUTHORIZATION.json',auth);result={'id':id,'health':health,'unit':v['n']['unit'](),'state':v['db'](),'allNftRolesPostgresIoAndBackupsUnchanged':True,'migrationsExecuted':0,'vpnOwnerApprovalRecorded':True,'automaticMethodUnchanged':True};save('APPLIED.json',result);print(json.dumps(result))
 except Exception:
  n['stop']();save('BLOCKED.json',{'failClosed':True});raise
if __name__=='__main__':{'prepare':prepare,'apply':apply}[sys.argv[1]]()
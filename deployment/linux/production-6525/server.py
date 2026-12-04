import pathlib,hashlib,json,subprocess,os,sys,time,datetime,pwd,zipfile
P=pathlib.Path;R=P('/opt/la-plata-it-monitor-pilot');W=R/'validation-6525';UP=P('/home/lpsupp/production-6525-upload');T=R/'tools/production-6518';AD=P('/etc/la-plata-it-monitor-pilot/admin');PR=AD.parent/'private';UNIT='la-plata-it-monitor-pilot.service';GT='la-plata-it-monitor-pilot-guard.timer';BT='la-plata-it-monitor-pilot-backup.timer'
b=(R/'run-6523-reviewed.py').read_bytes();assert hashlib.sha256(b).hexdigest()=='91fc5202f9d28d593d1e1becb0a266079acefda1e7be15b432f6f4adc21b7098';n={'__name__':'reviewed'};exec(compile(b,'helper','exec'),n);h=n['helper']()
def hash(p):return hashlib.sha256(P(p).read_bytes()).hexdigest()
def run(args,check=True,timeout=60):
 r=subprocess.run(args,text=True,capture_output=True,timeout=timeout,env={'PATH':'/usr/sbin:/usr/bin:/sbin:/bin','LANG':'C.UTF-8','SUDO_USER':'lpsupp','SYSTEMD_PAGER':'cat'})
 if check and r.returncode:raise RuntimeError('command_failed:'+args[0]+':'+str(r.returncode))
 return r

def write(p,v,mode=0o600,gid=0):
 p=P(p);data=v if isinstance(v,bytes) else v.encode() if isinstance(v,str) else json.dumps(v,indent=2).encode();temp=p.with_name(p.name+'.6525-next');fd=os.open(temp,os.O_WRONLY|os.O_CREAT|os.O_EXCL|os.O_NOFOLLOW,mode)
 with os.fdopen(fd,'wb') as f:f.write(data);f.flush();os.fsync(f.fileno())
 os.chmod(temp,mode);os.chown(temp,0,gid);temp.replace(p)
def save(name,v):write(W/name,v)
def event(v):
 with open(W/'events.jsonl','a') as f:f.write(json.dumps({'at':datetime.datetime.now(datetime.timezone.utc).isoformat(),'event':v})+'\n');f.flush();os.fsync(f.fileno())
def db():return h['pgjson']("SELECT json_build_object('global',(SELECT enabled FROM monitoring_control WHERE id=1),'devices',(SELECT count(*) FROM devices),'enabledDevices',(SELECT count(*) FROM devices WHERE enabled),'enabledBranches',(SELECT count(*) FROM branches WHERE enabled),'checks',(SELECT count(*) FROM checks),'credentials',(SELECT count(*) FROM device_credentials),'targets',(SELECT count(*) FROM device_manual_isapi_targets WHERE revoked_at IS NULL),'leases',(SELECT count(*) FROM device_monitoring WHERE lease_until>now()))",db=h['DB'],user='lp_monitor_pilot_runtime')
def foreign_nft():
 doc=json.loads(run(['nft','-j','list','ruleset']).stdout)
 rows=[row for row in doc['nftables'] if not any(k=='metainfo' or k=='table' and v.get('name')=='laplata_monitor_pilot' or isinstance(v,dict) and v.get('table')=='laplata_monitor_pilot' for k,v in row.items())]
 def clean(x):return {k:clean(v) for k,v in x.items() if k not in ['handle','packets','bytes']} if isinstance(x,dict) else [clean(v) for v in x] if isinstance(x,list) else x
 return hashlib.sha256(json.dumps(clean(rows),sort_keys=True,separators=(',',':')).encode()).hexdigest()
def prepare():
 assert not W.exists();W.mkdir(mode=0o700);save('PLAN.json',{'scope':'HTTPS IP 10.0.111.140:9443 only client 192.168.12.41; no monitoring or DVR','rollbackBeforeReplacement':True,'privateKeysExported':False})
 before={'host':h['base_helpers']()['baseline'](),'roles':h['role_snapshot'](),'pgIo':h['pg_io_state'](),'db':db(),'foreignNft':foreign_nft(),'backups':{p.name:hash(p) for p in P('/var/backups/la-plata-it-monitor-pilot').glob('*.dump.cms')}}
 assert before['db']=={'global':False,'devices':1,'enabledDevices':0,'enabledBranches':0,'checks':0,'credentials':0,'targets':0,'leases':0};assert n['unit']()['ActiveState']=='active';assert n['health']()['ready'];save('BEFORE.json',before)
 current=json.loads((PR/'pilot.json').read_text());assert current['version']==2 and current['transport']=='blocked' and 'clientAccess' not in current
 run(['/usr/bin/node','-e',"const fs=require('fs'),a=require(process.argv[1]);a.verifyHost(JSON.parse(fs.readFileSync(process.argv[2])));",str(T/'authorization.cjs'),str(AD/'host-approval.json')])
 leaf=W/'tls';leaf.mkdir(mode=0o700);write(leaf/'extensions.cnf','[server]\nbasicConstraints=critical,CA:FALSE\nkeyUsage=critical,digitalSignature,keyEncipherment\nextendedKeyUsage=serverAuth\nsubjectAltName=IP:10.0.111.140,IP:127.0.0.1\nsubjectKeyIdentifier=hash\nauthorityKeyIdentifier=keyid,issuer\n')
 event('generate_new_server_key_and_IP_certificate_keep_old_material_unchanged')
 run(['openssl','req','-new','-newkey','rsa:3072','-nodes','-keyout',str(leaf/'server-key.pem'),'-out',str(leaf/'server.csr'),'-subj','/O=La Plata/OU=Soporte IT/CN=10.0.111.140'],timeout=60);os.chmod(leaf/'server-key.pem',0o600)
 run(['openssl','x509','-req','-in',str(leaf/'server.csr'),'-CA',str(PR/'backend-ca.pem'),'-CAkey',str(AD/'pilot-ca.key'),'-set_serial','0x'+os.urandom(16).hex(),'-days','90','-sha256','-extfile',str(leaf/'extensions.cnf'),'-extensions','server','-out',str(leaf/'server-cert.pem')])
 run(['openssl','verify','-CAfile',str(PR/'backend-ca.pem'),'-purpose','sslserver','-verify_ip','10.0.111.140',str(leaf/'server-cert.pem')]);run(['openssl','x509','-in',str(leaf/'server-cert.pem'),'-noout','-checkend','5184000'])
 cert=run(['openssl','x509','-in',str(leaf/'server-cert.pem'),'-noout','-serial','-dates','-ext','subjectAltName','-fingerprint','-sha256']).stdout
 public=UP/'monitor-ca.cer';run(['openssl','x509','-in',str(PR/'backend-ca.pem'),'-outform','DER','-out',str(public)]);assert hash(public)=='bd27f86b218605a23a48d9a78f7c0af537b63ff32570989d0ed5f1c38a550ebd';account=pwd.getpwnam('lpsupp');os.chown(public,account.pw_uid,account.pw_gid);os.chmod(public,0o644)
 run(['openssl','x509','-in',str(leaf/'server-cert.pem'),'-outform','DER','-out',str(UP/'server-cert.cer')]);os.chown(UP/'server-cert.cer',account.pw_uid,account.pw_gid);os.chmod(UP/'server-cert.cer',0o644)
 save('CERTIFICATE.json',{'certificate':cert,'publicCaDerSha256':hash(public),'serverCertificateDerSha256':hash(UP/'server-cert.cer'),'caPrivateKeyExported':False,'oldCertificatesPreserved':True,'renewalThresholdDays':30});print(json.dumps({'prepared':True,'certificate':cert,'caSha256':hash(public)}))
def apply():
 assert (W/'BEFORE.json').exists() and not (W/'ROLLBACK.json').exists()
 z=UP/'payload.zip';assert hash(z)==PAYLOAD_SHA
 expected=json.loads((UP/'PAYLOAD.json').read_text());assert len(expected)==7
 with zipfile.ZipFile(z) as archive:
  assert set(archive.namelist())=={r['file'] for r in expected};contents={r['file']:archive.read(r['file']) for r in expected}
 for row in expected:assert hashlib.sha256(contents[row['file']]).hexdigest()==row['sha256'] and row['file'] in ['client-access.cjs','authorization.cjs','manual.cjs','entry.cjs','health.cjs','network.cjs','profile/guard.cjs']
 d=json.loads((R/'deployment.json').read_text());mf=R/'manifests'/(d['id']+'.json');manifest=json.loads(mf.read_text());assert len(manifest['files'])==909
 copies=W/'rollback';copies.mkdir(mode=0o700);inventory=[]
 destinations=[T/name for name in contents]+[PR/'server-cert.pem',PR/'server-key.pem',PR/'backend.env',PR/'pilot.json',AD/'host-approval.json',AD/'monitor.nft',R/'deployment.json',mf]
 for i,p in enumerate(destinations):
  row={'path':str(p),'exists':p.exists()}
  if p.exists():
   st=p.stat();row.update(sha256=hash(p),mode=st.st_mode&0o777,uid=st.st_uid,gid=st.st_gid,backup=str(i));write(copies/str(i),p.read_bytes())
  inventory.append(row)
 save('ROLLBACK.json',inventory);event('maintenance_stop_only_monitor_backend_guard_backup_timer')
 run(['systemctl','stop',UNIT,GT,BT,'la-plata-it-monitor-pilot-backup.service']);assert n['unit']()['ActiveState']=='inactive'
 try:
  for name,data in contents.items():write(T/name,data,0o644)
  for name in ['server-cert.pem','server-key.pem']:write(PR/name,(W/'tls'/name).read_bytes(),0o640,988)
  environment=(PR/'backend.env').read_text();assert environment.count('\nHOST=127.0.0.1\n')==1;environment=environment.replace('\nHOST=127.0.0.1\n','\nHOST=10.0.111.140\n');write(PR/'backend.env',environment,0o640,988)
  host=json.loads((AD/'host-approval.json').read_text());pilot=json.loads((PR/'pilot.json').read_text());client={'version':1,'bindAddress':'10.0.111.140','port':9443,'interface':'ens18','clients':['192.168.12.41'],'dashboardReadOnly':True,'approvalReference':'ETAPA_6.5.25_CLIENTE_UNICO_APROBADO'}
  for c in [host,pilot]:c['clientAccess']=client
  write(PR/'pilot.json',pilot,0o640,988);write(AD/'host-approval.json',host)
  rules=run(['/usr/bin/node','-e',"const fs=require('fs'),n=require(process.argv[1]),c=JSON.parse(fs.readFileSync(process.argv[2]));process.stdout.write(n.render(c.uid,c));",str(T/'network.cjs'),str(AD/'host-approval.json')]).stdout
  assert 'flush' not in rules and 'dport 22' not in rules and rules.count('tcp dport 9443 drop')==1;write(AD/'monitor.nft',rules);write(W/'replace-own-table.nft','delete table inet laplata_monitor_pilot\n'+rules)
  run(['nft','--check','--file',str(W/'replace-own-table.nft')]);event('atomic_replace_only_own_nft_table_exact_IP_9443_not_SSH_or_global_rules');run(['nft','--file',str(W/'replace-own-table.nft')]);assert foreign_nft()==json.loads((W/'BEFORE.json').read_text())['foreignNft']
  nft=run(['nft','-j','-nn','list','table','inet','laplata_monitor_pilot']).stdout;write(W/'own-nft.json',nft)
  host['nftSha256']=run(['/usr/bin/node','-e',"const fs=require('fs'),n=require(process.argv[1]);process.stdout.write(n.hash(n.normalized(fs.readFileSync(process.argv[2],'utf8'))));",str(T/'network.cjs'),str(W/'own-nft.json')]).stdout.strip();write(AD/'host-approval.json',host)
  entries={r['file']:r for r in manifest['files']}
  for name,data in contents.items():entries['linux/production-6518/'+name]={'file':'linux/production-6518/'+name,'sha256':hashlib.sha256(data).hexdigest()}
  manifest['files']=sorted(entries.values(),key=lambda r:r['file']);assert len(manifest['files'])==910
  d['toolingHash']=hashlib.sha256('\n'.join(sorted(r['file']+':'+r['sha256'] for r in manifest['files'] if r['file'].startswith('linux/'))).encode()).hexdigest();write(mf,manifest,0o644);write(R/'deployment.json',d)
  granted=json.loads(run(['/usr/bin/node',str(T/'authorization.cjs'),'grant','--confirm=AUTHORIZE_PERSISTENT_BACKEND','--reference=ETAPA_6.5.25_HTTPS_IP_Y_CLIENTE_192_168_12_41']).stdout);save('AUTHORIZATION.json',granted)
  network=json.loads(run(['/usr/bin/node',str(T/'profile/ensure-network.cjs')]).stdout);save('NETWORK.json',{'validation':network,'nftHash':host['nftSha256'],'foreignRulesUnchanged':True,'allowedClients':client['clients'],'bindAddress':client['bindAddress'],'port':9443})
  run(['systemctl','start',UNIT]);health=n['health']();assert health['ready'];assert db()==json.loads((W/'BEFORE.json').read_text())['db'];run(['systemctl','start',BT]);save('APPLIED.json',{'health':health,'unit':n['unit'](),'manifestFiles':910,'automaticMonitoring':False,'privateKeysExported':False});event('HTTPS_IP_started_no_devices_activated');print(json.dumps({'applied':True,'health':health,'unit':n['unit']()}))
 except Exception as error:
  run(['systemctl','stop',UNIT,GT,BT],check=False);event('fail_closed_pilot_stopped:'+str(error));raise

def rollback():
 assert sys.argv[2:] == ['--confirm=RESTORE_6524_ONLY_MONITOR'];run(['systemctl','stop',UNIT,GT,BT,'la-plata-it-monitor-pilot-backup.service']);rows=json.loads((W/'ROLLBACK.json').read_text());allowed=[str(T)+'/',str(PR)+'/',str(AD)+'/',str(R/'manifests')+'/'];event('explicit_rollback_restore_only_inventoried_files_preserve_backups')
 for row in rows:
  p=P(row['path']);assert str(p).startswith(tuple(allowed)) or p==R/'deployment.json';assert not p.is_symlink()
  if row['exists']:
   data=(W/'rollback'/row['backup']).read_bytes();assert hashlib.sha256(data).hexdigest()==row['sha256'];write(p,data,row['mode'],row['gid']);os.chown(p,row['uid'],row['gid'])
  elif p.exists():p.unlink()
 old=(AD/'monitor.nft').read_text();write(W/'rollback-own-table.nft','delete table inet laplata_monitor_pilot\n'+old);run(['nft','--check','--file',str(W/'rollback-own-table.nft')]);run(['nft','--file',str(W/'rollback-own-table.nft')]);assert foreign_nft()==json.loads((W/'BEFORE.json').read_text())['foreignNft']
 run(['/usr/bin/node',str(T/'profile/ensure-network.cjs')]);run(['systemctl','start',UNIT,BT]);print(json.dumps({'rolledBack':True,'health':n['health'](),'certificatesAndBackupsPreserved':True}))

PAYLOAD_SHA='00574e12273a70359d1550bf1f38a7050f95c20de4441005b56fd6858a292345'
if __name__=='__main__':{'prepare':prepare,'apply':apply,'rollback':rollback}[sys.argv[1]]()

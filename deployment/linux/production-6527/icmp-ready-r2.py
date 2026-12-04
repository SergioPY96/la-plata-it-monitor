import pathlib,json,hashlib,zipfile,os,shutil,datetime,secrets,sys
P=pathlib.Path;p=P('/home/lpsupp/production-6527-upload/server.py');b=p.read_bytes();assert hashlib.sha256(b).hexdigest()=='3179cac6e3d7135468afe342e7d34cf8f7ef1406ab502133880c5be1a13888e8';n={'__name__':'reviewed'};exec(compile(b,str(p),'exec'),n);R=n['R'];W=n['W'];T=n['T'];run=n['run'];write=n['write'];save=n['save'];v=n['v'];h=n['h'];UP=n['UP'];AD=n['AD'];PR=n['PR'];STAGED=W/'staged-r3';SHA='66c9d8351fcb920a01af8aa62bc4b1600ab4ba633e649edc83cf1739f31ad840';PING_SHA='2369424506d87f336f41e6df9ebb07cee14e93dfff9b526f04c55bd1aebc937f'
def native():
 assert not STAGED.exists();assert v['hash'](UP/'package-r3.zip')==SHA;STAGED.mkdir(mode=0o700)
 with zipfile.ZipFile(UP/'package-r3.zip') as z:
  assert len(z.infolist())<2000 and sum(e.file_size for e in z.infolist())<50000000
  for e in z.infolist():
   assert not e.is_dir() and not e.filename.startswith('/') and '\\' not in e.filename and '..' not in P(e.filename).parts
   dest=STAGED/e.filename;dest.parent.mkdir(parents=True,exist_ok=True);write(dest,z.read(e),0o644)
 m=json.loads((STAGED/'MANIFEST.json').read_text());assert m['stage']=='6.5.27' and m['revision']==3
 for e in m['files']:assert v['hash'](STAGED/e['file'])==e['sha256']
 assert v['hash'](P('/usr/bin/ping'))==PING_SHA
 base=P('/var/lib/la-plata-it-monitor-pilot/icmp-native-6527');assert not base.exists();base.mkdir(mode=0o700);os.chown(base,999,988);helper=base/'icmp-ping';shutil.copyfile('/usr/bin/ping',helper);os.chmod(helper,0o555);assert not run(['/usr/sbin/getcap',str(helper)]).stdout.strip()
 app=base/'app'
 for relative in ['monitoring/icmp-probe.js','monitoring/light-probes.js','diagnostics/errors.js']:
  dest=app/relative;dest.parent.mkdir(parents=True,exist_ok=True);write(dest,(STAGED/'release/backend/src'/relative).read_bytes(),0o644)
 write(app/'package.json',{'type':'module'},0o644)
 for d in [app,*[x for x in app.rglob('*') if x.is_dir()]]:os.chmod(d,0o755)
 script="import {spawn} from 'node:child_process';import {runRegisteredIcmpProbe} from './monitoring/icmp-probe.js';const d={id:'65',device_type:'gateway',lifecycle_status:'active',enabled:true,ip_address:'192.0.2.65',port:null,protocol:null},a=[{device_id:'65',ip:d.ip_address,check_type:'icmp_echo',approval_reference:'ISOLATED_6527_ONLY'}];const result=await runRegisteredIcmpProbe(d,a,{timeout_ms:1000},{pingBinary:'/opt/la-plata-it-monitor-pilot/tools/production-6518/icmp-ping',start:(file,args,options)=>spawn('"+str(helper)+"',args,options)});if(result.state!=='reachable'||result.category!=='icmp_reply'||result.credentials_sent||result.echo_requests!==1)throw Error('Isolated ICMP failed');console.log(JSON.stringify(result));"
 write(app/'test.mjs',script,0o644);hostRange=P('/proc/sys/net/ipv4/ping_group_range').read_text();hostRoutes=run(['ip','route','show','table','all']).stdout
 unit='laplata-6527-icmp-namespace';props=['--property=User=laplata-monitor','--property=Group=laplata-monitor','--property=PrivateNetwork=yes','--property=NoNewPrivileges=yes','--property=CapabilityBoundingSet=','--property=ProtectSystem=strict','--property=ProtectHome=yes','--property=CPUQuota=5%','--property=MemoryMax=96M','--property=TasksMax=16','--property=RuntimeMaxSec=120']
 try:
  run(['systemd-run','--quiet','--collect','--unit='+unit,*props,'/usr/bin/sleep','120']);pid=run(['systemctl','show',unit,'--property=MainPID','--value']).stdout.strip();assert pid.isdigit() and int(pid)>1
  ns=P('/proc/'+pid+'/ns/net');assert ns.readlink()!=P('/proc/1/ns/net').readlink(),'host_namespace_forbidden'
  run(['nsenter','--target',pid,'--net','/usr/sbin/sysctl','-w','net.ipv4.ping_group_range=988 988']);run(['nsenter','--target',pid,'--net','/usr/sbin/ip','addr','add','192.0.2.65/32','dev','lo'])
  reply=run(['systemd-run','--quiet','--wait','--pipe','--collect','--unit=laplata-6527-icmp-test',*props,'--property=JoinsNamespaceOf='+unit+'.service','/usr/bin/node',str(app/'test.mjs')],timeout=15);result=json.loads(reply.stdout.strip());assert P('/proc/sys/net/ipv4/ping_group_range').read_text()==hostRange and run(['ip','route','show','table','all']).stdout==hostRoutes
  save('ICMP-NATIVE.json',{'passed':True,'realIcmpEcho':True,'target':'192.0.2.65','networkNamespacePrivate':True,'hostPingPermissionAndRoutesUnchanged':True,'helperFileCapabilities':False,'backendCapabilitiesEmpty':True,'noRealDvrTraffic':True,'probe':result,'approvedHelperSha256':PING_SHA})
 finally:
  run(['systemctl','stop','laplata-6527-icmp-test.service',unit+'.service'],check=False);assert base.parent==P('/var/lib/la-plata-it-monitor-pilot') and not base.is_symlink();shutil.rmtree(base)
 result=json.loads((W/'ICMP-NATIVE.json').read_text());result['temporaryResourcesCleaned']=True;save('ICMP-NATIVE.json',result);print(json.dumps(result))
def apply():
 assert json.loads((W/'ICMP-NATIVE.json').read_text())['passed'];assert not (W/'APPLIED-R3.json').exists();m=json.loads((STAGED/'MANIFEST.json').read_text())
 for e in m['files']:assert v['hash'](STAGED/e['file'])==e['sha256']
 d=json.loads((R/'deployment.json').read_text());oldId=d['id'];old=json.loads((R/'manifests'/(oldId+'.json')).read_text());roles=h['role_snapshot']();io=h['pg_io_state']();rules=run(['nft','-j','-nn','list','ruleset']).stdout
 ledger=h['pgjson']("SELECT json_agg(json_build_object('name',name,'checksum',checksum) ORDER BY name) FROM schema_migrations",db=h['DB']);assert len(ledger)==12
 for e in ledger:assert v['hash'](STAGED/'release/database/migrations'/e['name'])==e['checksum']
 rollback=W/'rollback-r3';assert not rollback.exists();rollback.mkdir(mode=0o700);paths=[T/'managed.cjs',T/'entry.cjs',AD/'host-approval.json',PR/'pilot.json',R/'deployment.json'];rows=[]
 for i,p in enumerate(paths):
  st=p.stat();write(rollback/str(i),p.read_bytes());rows.append({'path':str(p),'backup':str(i),'mode':st.st_mode&0o777,'uid':st.st_uid,'gid':st.st_gid})
 save('ROLLBACK-R3.json',rows);save('CHANGE-R3.json',{'steps':['stop monitor only','new immutable release and root-owned helper without file capabilities','bind helper integrity approval','restart preserving TCP-only targets'],'noHostSysctlChanges':True,'noNetworkChanges':True,'noMigration':True})
 run(['systemctl','stop',n['n']['UNIT'],n['n']['GT'],n['n']['BT'],'la-plata-it-monitor-pilot-guard.service','la-plata-it-monitor-pilot-backup.service'])
 try:
  id=datetime.datetime.now(datetime.timezone.utc).strftime('%Y%m%dT%H%M%SZ')+'-'+secrets.token_hex(4);release=R/'releases'/id;shutil.copytree(STAGED/'release',release);os.chmod(release,0o755)
  for p in release.rglob('*'):os.chmod(p,0o755 if p.is_dir() else 0o644)
  for name in ['managed.cjs','entry.cjs']:write(T/name,(STAGED/'tools'/name).read_bytes(),0o644)
  helper=T/'icmp-ping';assert not helper.exists() and v['hash'](P('/usr/bin/ping'))==PING_SHA;shutil.copyfile('/usr/bin/ping',helper);os.chmod(helper,0o555);assert not run(['/usr/sbin/getcap',str(helper)]).stdout.strip();assert v['hash'](helper)==PING_SHA
  for p in [AD/'host-approval.json',PR/'pilot.json']:
   c=json.loads(p.read_text());assert c['managedInventory']['icmpTargets']==[];c['managedInventory']['icmpExecution']={'binary':str(helper),'sha256':PING_SHA,'groupId':988};write(p,c,0o640 if p==PR/'pilot.json' else 0o600,988 if p==PR/'pilot.json' else 0)
  entries={e['file']:e for e in old['files'] if e['file'].startswith('linux/')}
  for name in ['managed.cjs','entry.cjs','icmp-ping']:entries['linux/production-6518/'+name]={'file':'linux/production-6518/'+name,'sha256':v['hash'](T/name)}
  for e in m['files']:
   if e['file'].startswith('release/'):entries[e['file']]=e
  manifest={'id':id,'stage':'6.5.27','revision':3,'files':sorted(entries.values(),key=lambda e:e['file'])};write(R/'manifests'/(id+'.json'),manifest,0o644);d.update(id=id,stage='6.5.27',revision=3,baseDeploymentId=oldId,sourcePackageSha256=SHA,toolingHash=hashlib.sha256('\n'.join(sorted(e['file']+':'+e['sha256'] for e in manifest['files'] if e['file'].startswith('linux/'))).encode()).hexdigest());write(R/'deployment.json',d)
  temp=R/'current.6527-r3-next';os.symlink('releases/'+id,temp);os.replace(temp,R/'current');authorization=json.loads(run(['/usr/bin/node',str(T/'authorization.cjs'),'grant','--confirm=AUTHORIZE_PERSISTENT_BACKEND','--reference=ETAPA_6.5.27_HELPER_ICMP_SIN_CAPACIDADES']).stdout);save('AUTHORIZATION-R3.json',authorization);run(['systemctl','start',n['n']['UNIT']]);run(['systemctl','start',n['n']['BT']]);health=n['health']();assert health['scheduler_status']=='active' and h['role_snapshot']()==roles and h['pg_io_state']()==io and run(['nft','-j','-nn','list','ruleset']).stdout==rules
  save('APPLIED-R3.json',{'deploymentId':id,'health':health,'unit':v['n']['unit'](),'packageSha256':SHA,'nativeIcmpIsolatedPassed':True,'icmpTargets':0,'tcpTargets':1,'hostPingGroupRange':P('/proc/sys/net/ipv4/ping_group_range').read_text().strip(),'systemPingUnchanged':v['hash'](P('/usr/bin/ping'))==PING_SHA,'helperNoCapabilities':True,'nftAndOtherAppsUnchanged':True});print(json.dumps({'applied':True,'id':id,'icmpRealTargets':0,'health':health}))
 except Exception:
  run(['systemctl','stop',n['n']['UNIT'],n['n']['GT'],n['n']['BT']],check=False);raise
if __name__=='__main__':{'native':native,'apply':apply}[sys.argv[1]]()
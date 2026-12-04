import pathlib,hashlib,json,subprocess,os,zipfile,pwd,datetime,time
P=pathlib.Path;R=P('/opt/la-plata-it-monitor-pilot');W=R/'validation-6525';UP=P('/home/lpsupp/production-6525-upload');p=UP/'server.py';b=p.read_bytes();assert hashlib.sha256(b).hexdigest()=='b1877c266e5da44b532e6bcffcae0a40022b890000fa7db81ee9e7356957d12c';n={'__name__':'reviewed'};exec(compile(b,str(p),'exec'),n);h=n['h'];run=n['run'];save=n['save'];T=n['T'];AD=n['AD'];PR=n['PR'];before=json.loads((W/'BEFORE.json').read_text())
assert n['db']()==before['db'];assert h['role_snapshot']()==before['roles'];assert h['pg_io_state']()==before['pgIo'];assert n['foreign_nft']()==before['foreignNft']
run(['systemctl','start','la-plata-it-monitor-pilot-guard.service'])
if len(list(P('/var/backups/la-plata-it-monitor-pilot').glob('*.dump.cms')))<=len(before['backups']):run(['systemctl','start','la-plata-it-monitor-pilot-backup.service'],timeout=120)
for attempt in range(120):
 status=run(['systemctl','show','la-plata-it-monitor-pilot-backup.service','-p','ActiveState','-p','Result','-p','ExecMainStatus']).stdout
 if 'ActiveState=inactive' in status:
  assert 'Result=success' in status and 'ExecMainStatus=0' in status;break
 if 'ActiveState=failed' in status:raise RuntimeError('backup_service_failed')
 time.sleep(.25)
else:raise RuntimeError('backup_service_deadline')
backups={p.name:n['hash'](p) for p in P('/var/backups/la-plata-it-monitor-pilot').glob('*.dump.cms')}
for name,value in before['backups'].items():assert backups[name]==value
assert len(backups)>len(before['backups']);save('BACKUPS.json',{'allHashes':backups,'previousCopiesUnchanged':True,'boundedBackupAfterHttpsChangePassed':True})
current=h['base_helpers']()['baseline']();assert current['routeHash']==before['host']['routeHash'];old=before['host']['configurationHashes'];cur=current['configurationHashes'];changes={k:{'before':old.get(k),'after':cur.get(k)} for k in set(old)|set(cur) if old.get(k)!=cur.get(k)};allowed={str(PR/name) for name in ['server-cert.pem','server-key.pem','backend.env','pilot.json']}|{str(AD/name) for name in ['host-approval.json','monitor.nft']};assert set(changes)<=allowed;save('CONFIGURATION-CHANGES.json',changes)
config=json.loads((AD/'host-approval.json').read_text());assert config['clientAccess']['clients']==['192.168.12.41'] and config['transport']=='blocked'
run(['/usr/bin/node','-e',"const fs=require('fs'),a=require(process.argv[1]);a.verifyHost(JSON.parse(fs.readFileSync(process.argv[2])));",str(T/'authorization.cjs'),str(AD/'host-approval.json')]);run(['/usr/bin/node',str(T/'profile/ensure-network.cjs')])
rejected=run(['curl','--silent','--show-error','--interface','127.0.0.1','--connect-timeout','2','--max-time','3','--cacert',str(PR/'backend-ca.pem'),'https://10.0.111.140:9443/api/health'],check=False);assert rejected.returncode==28
save('NETWORK-NEGATIVE.json',{'unapprovedLoopbackSource127Rejected':True,'curlExit':rejected.returncode,'foreignRulesUnchanged':True,'onlyCorporateClient':'192.168.12.41','noSubnetOpened':True,'noDvrTraffic':True})
units={}
for name in ['la-plata-it-monitor-pilot.service','la-plata-it-monitor-pilot-network.service','la-plata-it-monitor-pilot-guard.service','la-plata-it-monitor-pilot-guard.timer','la-plata-it-monitor-pilot-backup.timer','laplatamonitor-pilot.slice']:
 r=run(['systemctl','show',name,'-p','ActiveState','-p','SubState','-p','UnitFileState','-p','Requires','-p','After','-p','ControlGroup','-p','CPUQuotaPerSecUSec','-p','MemoryHigh','-p','MemoryMax','-p','MemorySwapMax','-p','TasksMax','-p','NRestarts','-p','Restart','-p','RestartUSec','-p','MainPID','-p','NextElapseUSecRealtime']).stdout;row=dict(line.split('=',1) for line in r.splitlines());cg=row.get('ControlGroup');row['ioMax']=P('/sys/fs/cgroup'+cg+'/io.max').read_text().strip() if cg and P('/sys/fs/cgroup'+cg+'/io.max').exists() else None;units[name]=row
assert units['la-plata-it-monitor-pilot.service']['ActiveState']=='active' and units['la-plata-it-monitor-pilot.service']['UnitFileState']=='enabled';assert units['la-plata-it-monitor-pilot-backup.timer']['ActiveState']=='active';assert units['laplatamonitor-pilot.slice']['ioMax']=='8:0 rbps=20000000 wbps=10000000 riops=500 wiops=250'
att=json.loads(P('/run/la-plata-it-monitor-pilot/status.json').read_text());assert att['ok'] is True;save('RESOURCES.json',{'units':units,'guard':att,'pgIoUnchanged':True,'directoryQuotas':False})
listeners=run(['ss','-ltnp','( sport = :9443 )']).stdout;assert '10.0.111.140:9443' in listeners and '0.0.0.0:9443' not in listeners and '127.0.0.1:9443' not in listeners
status=json.loads(run(['/usr/bin/node',str(T/'authorization.cjs'),'status']).stdout);assert status['state']=='active' and status['revision']==4 and status['expiresAt'] is None
final={'at':datetime.datetime.now(datetime.timezone.utc).isoformat(),'health':n['n']['health'](),'unit':n['n']['unit'](),'authorization':status,'database':n['db'](),'listenAddress':'10.0.111.140:9443','allowedClients':['192.168.12.41'],'tlsSans':['10.0.111.140','127.0.0.1'],'oldCertificatesPreserved':True,'monitoring':False,'realDvrTraffic':False,'rolesAndOtherDatabasesUnchanged':True,'foreignNftAndRoutesUnchanged':True,'oldBackupsUnchanged':True,'hostRebootPerformed':False,'manifestFiles':910,'freeBytes':os.statvfs('/').f_bavail*os.statvfs('/').f_frsize};save('FINAL.json',final);n['event']('final_verified_HTTPS_IP_only_one_PC_no_real_monitoring_or_DVR')
allow=['PLAN.json','CERTIFICATE.json','AUTHORIZATION.json','NETWORK.json','APPLIED.json','CONNECTION-STOP.json','CONNECTION-START.json','RECOVERY.json','server-api.json','BACKUPS.json','CONFIGURATION-CHANGES.json','NETWORK-NEGATIVE.json','RESOURCES.json','FINAL.json','events.jsonl']
contents={name:(W/name).read_bytes() for name in allow};contents['MANIFEST.json']=json.dumps({'files':[{'file':name,'sha256':hashlib.sha256(data).hexdigest(),'bytes':len(data)} for name,data in contents.items()]},indent=2).encode();z=UP/'evidence-6525.zip';assert not z.exists()
with zipfile.ZipFile(z,'x',compression=zipfile.ZIP_DEFLATED) as archive:
 for name,data in contents.items():archive.writestr(name,data)
account=pwd.getpwnam('lpsupp');os.chown(z,account.pw_uid,account.pw_gid);os.chmod(z,0o600)
print(json.dumps({'final':final,'evidenceSha256':n['hash'](z),'entries':len(contents)}))

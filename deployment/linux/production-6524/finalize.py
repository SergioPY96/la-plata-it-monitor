import pathlib,hashlib,json,sys,os,datetime,subprocess
P=pathlib.Path;R=P('/opt/la-plata-it-monitor-pilot');W=R/'validation-6524';p=P('/home/lpsupp/production-6524-upload/operations.py');b=p.read_bytes();assert hashlib.sha256(b).hexdigest()=='3024fdc550fe9492c37b855064911a6d7a8510bc85433b3cfcb1d82d7b47e975';n={'__name__':'reviewed'};exec(compile(b.decode('utf-8-sig'),str(p),'exec'),n)
after=n['baseline']();before=json.loads((W/'BEFORE.json').read_text());assert after['roles']==before['roles'];assert after['pgIo']==before['pgIo'];assert after['db']==before['db'];assert after['host']['nftHash']==before['host']['nftHash'];assert after['host']['routeHash']==before['host']['routeHash']
for name,value in before['backups'].items():assert after['backups'][name]==value
assert len(after['backups'])>len(before['backups'])
old=before['host']['configurationHashes'];cur=after['host']['configurationHashes'];changes={k:{'before':old.get(k),'after':cur.get(k)} for k in set(old)|set(cur) if old.get(k)!=cur.get(k)}
allowed={'/etc/systemd/system/la-plata-it-monitor-pilot-block.service':('48758fa2e6ebc04e3b6b86024bb6870357d60c0cae2cf385b9d2621f599d1d0f','c3e354e7be416680ae00a0f4d0a574a166995b657b8f1dc84ba0a8b36c790363'),'/etc/systemd/system/la-plata-it-monitor-pilot-backup.timer':(None,'5ef386de82c142939b30adfeb2085d100ca5ee33d80ef2231d5a632d0c03711e'),'/etc/systemd/system/timers.target.wants/la-plata-it-monitor-pilot-backup.timer':(None,'link:/etc/systemd/system/la-plata-it-monitor-pilot-backup.timer')}
assert set(changes)==set(allowed)
for file,pair in allowed.items():assert changes[file]==dict(zip(['before','after'],pair))
n['save']('AFTER.json',after);n['save']('CONFIGURATION-CHANGES.json',changes)
unit=n['n']['unit']();assert unit['ActiveState']=='active' and unit['UnitFileState']=='enabled'
units={}
for name in ['la-plata-it-monitor-pilot.service','la-plata-it-monitor-pilot-guard.service','la-plata-it-monitor-pilot-guard.timer','la-plata-it-monitor-pilot-network.service','la-plata-it-monitor-pilot-backup.service','la-plata-it-monitor-pilot-backup.timer','laplatamonitor-pilot.slice']:
 args=['systemctl','show',name,'-p','ActiveState','-p','SubState','-p','UnitFileState','-p','CPUQuotaPerSecUSec','-p','MemoryHigh','-p','MemoryMax','-p','MemorySwapMax','-p','TasksMax','-p','ControlGroup','-p','NRestarts','-p','Restart','-p','RestartUSec','-p','NextElapseUSecRealtime','-p','LastTriggerUSec']
 props=n['run'](args).stdout.strip();row=dict(x.split('=',1) for x in props.splitlines());cg=row.get('ControlGroup');row['cgroupIo']=P('/sys/fs/cgroup'+cg+'/io.max').read_text().strip() if cg and P('/sys/fs/cgroup'+cg+'/io.max').exists() else None;units[name]=row
assert units['la-plata-it-monitor-pilot-backup.timer']['ActiveState']=='active' and units['la-plata-it-monitor-pilot-backup.timer']['UnitFileState']=='enabled'
assert units['la-plata-it-monitor-pilot-guard.timer']['ActiveState']=='active'
assert units['laplatamonitor-pilot.slice']['cgroupIo']=='8:0 rbps=20000000 wbps=10000000 riops=500 wiops=250'
status=json.loads(P('/run/la-plata-it-monitor-pilot/status.json').read_text());assert status['ok'] is True
assert datetime.datetime.now().timestamp()-P('/run/la-plata-it-monitor-pilot/status.json').stat().st_mtime<120
n['save']('RESOURCES.json',{'units':units,'guardAttestation':status,'freeSpaceBytes':os.statvfs('/').f_bavail*os.statvfs('/').f_frsize,'pgIoUnchanged':True})
backups=[]
for file in sorted(P('/var/backups/la-plata-it-monitor-pilot').glob('*.dump.cms')):
 cat=P(str(file)+'.json');backups.append({'name':file.name,'bytes':file.stat().st_size,'sha256':hashlib.sha256(file.read_bytes()).hexdigest(),'catalogExists':cat.exists()})
n['save']('BACKUPS.json',{'copies':backups,'oldCopiesUnchanged':True,'restoreProvenStage':'6.5.22','custodyProvenStage':'6.5.23','automaticDeletion':False})
assert n['auth']('status',None)['state']=='active'
final={'at':datetime.datetime.now(datetime.timezone.utc).isoformat(),'health':n['health'](),'authorization':n['auth']('status',None),'unit':unit,'database':after['db'],'backupCount':len(after['backups']),'oldBackupsPreserved':True,'backupTimer':units['la-plata-it-monitor-pilot-backup.timer'],'otherRolesACLsAndPgIoUnchanged':True,'nftRoutesAndUnrelatedConfigurationUnchanged':True,'expectedOwnConfigurationChanges':len(changes),'hostRebootPerformed':False,'realDvrTraffic':False,'automaticMonitoring':False}
n['save']('FINAL.json',final);n['event']('final_verified_only_three_expected_own_unit_changes_no_real_device_queries')
print(json.dumps(final))

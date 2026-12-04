from pathlib import Path
import json,os,hashlib,subprocess,time,re,zipfile,pwd
R=Path('/opt/la-plata-it-monitor-pilot');W=R/'validation-6522';p=R/'run-6522-reviewed.py';b=p.read_bytes();assert hashlib.sha256(b).hexdigest()=='46d0291b6ad40f7f7c9290defb2045e7d32fba9303c888ba77a282e31b89ccf0';n={'__name__':'verified'};exec(compile(b,str(p),'exec'),n);h=n['helper']();s=n['state']();n['event']('final_evidence_and_orderly_close_temporary_backend_keep_own_network_persistence')
assert all(x in s['phases'] for x in ['preflight','restore','io','network','persistence','start'])
health=json.loads(n['ok'](['/usr/bin/node',str(R/'tools/production-6518/health.cjs')],'final_health'));assert health['ready'] and health['scheduler_status']=='disabled'
api=json.loads((W/'server-api.json').read_bytes());assert api['pass']==8 and api['fail']==0
native=json.loads((W/'native-simulation.json').read_bytes());assert native['passed'] and native['temporaryResourcesRemoved']
tap=(W/'native-simulation.tap').read_text();counts={k:int(re.search(r'^# '+k+r' (\d+)$',tap,re.M).group(1)) for k in ['tests','pass','fail','skipped']};assert counts['pass']==30 and counts['fail']==counts['skipped']==0
policy=json.loads((R/'tools/production-6518/profile/policy.json').read_bytes());groups={};base='/laplatamonitor.slice/laplatamonitor-pilot.slice'
for unit in ['laplatamonitor-pilot.slice','la-plata-it-monitor-pilot.service','systemd-journald@la-plata-it-monitor-pilot.service']:
 group=base+('' if unit.endswith('.slice') else '/'+unit);v={'path':group}
 for key in ['cpu.max','memory.high','memory.max','memory.swap.max','pids.max','io.max']:v[key]=Path('/sys/fs/cgroup'+group+'/'+key).read_text().strip()
 lim=policy['units'][unit];q,period=map(int,v['cpu.max'].split());assert q>0 and q/period<=lim['cpuPercent']/100;assert v['memory.swap.max']=='0'
 for key,maximum in [('memory.high',lim['memoryHighMiB']*2**20),('memory.max',lim['memoryMaxMiB']*2**20),('pids.max',lim['tasksMax'])]:assert 0<int(v[key])<=maximum
 groups[unit]=v
assert '8:0 rbps=20000000 wbps=10000000 riops=500 wiops=250' in groups['laplatamonitor-pilot.slice']['io.max'];assert h['pg_io_state']()==s['phases']['io']['postgresBefore']
listen=[line for line in n['ok'](['ss','-H','-ltn'],'listeners').splitlines() if ':9443 ' in line];assert len(listen)==1 and '127.0.0.1:9443' in listen[0]
runtime=h['pgjson']("SELECT json_build_object('global',(SELECT enabled FROM monitoring_control WHERE id=1),'devices',(SELECT count(*) FROM devices),'enabledDevices',(SELECT count(*) FROM devices WHERE enabled),'enabledBranches',(SELECT count(*) FROM branches WHERE enabled),'checks',(SELECT count(*) FROM checks),'credentials',(SELECT count(*) FROM device_credentials),'targets',(SELECT count(*) FROM device_manual_isapi_targets WHERE revoked_at IS NULL),'leases',(SELECT count(*) FROM device_monitoring WHERE lease_until>now()))",db=h['DB'],user='lp_monitor_pilot_runtime');assert runtime==s['phases']['preflight']['database']
backups=s['phases']['preflight']['backups']
for v in backups:assert hashlib.sha256(Path(v['file']).read_bytes()).hexdigest()==v['sha256']
# All diagnostic tests were simulated in a separate cluster. Close only the temporary backend and guard timer.
n['ok'](['systemctl','stop','la-plata-it-monitor-pilot.service','la-plata-it-monitor-pilot-guard.timer','la-plata-it-monitor-pilot-guard.service','la-plata-it-monitor-pilot-backup.service','la-plata-it-monitor-pilot-block.service'],'close_temporary_backend',timeout=75)
units={}
for unit in ['la-plata-it-monitor-pilot.service','la-plata-it-monitor-pilot-guard.timer','la-plata-it-monitor-pilot-guard.service','la-plata-it-monitor-pilot-backup.service','la-plata-it-monitor-pilot-block.service','la-plata-it-monitor-pilot-network.service','systemd-journald@la-plata-it-monitor-pilot.service','laplatamonitor-pilot.slice']:
 v=dict(line.split('=',1) for line in n['ok'](['systemctl','show',unit,'-p','ActiveState','-p','SubState','-p','UnitFileState'],'final_unit').splitlines() if '=' in line);units[unit]=v
 if unit in ['la-plata-it-monitor-pilot.service','la-plata-it-monitor-pilot-guard.timer']:assert v['ActiveState']=='inactive' and v['UnitFileState']=='disabled'
 if unit=='la-plata-it-monitor-pilot-network.service':assert v['ActiveState']=='active' and v['SubState']=='exited' and v['UnitFileState']=='enabled'
assert ':9443 ' not in n['ok'](['ss','-H','-ltn'],'closed_listener');assert n['run'](['pgrep','-u','999'])['code']==1
journal=n['ok'](['journalctl','--namespace=la-plata-it-monitor-pilot','-u','la-plata-it-monitor-pilot.service','-u','la-plata-it-monitor-pilot-guard.service','--since',__import__('datetime').datetime.fromisoformat(s['at']).strftime('%Y-%m-%d %H:%M:%S UTC'),'--no-pager','-o','cat'],'own_logs');assert 'service_stopped' in journal and 'service_stop_timeout' not in journal;n['write'](W/'own-journal.txt',journal)
after=h['base_helpers']()['baseline']();before=s['baseline'];changed=[key for key in set(before['configurationHashes'])|set(after['configurationHashes']) if before['configurationHashes'].get(key)!=after['configurationHashes'].get(key)];allowed='/etc/systemd/system/multi-user.target.wants/la-plata-it-monitor-pilot-network.service';assert changed==[allowed] or set(changed)=={allowed};assert h['role_snapshot']()==s['oldSql'];assert after['routeHash']==before['routeHash']
for unit in ['nginx.service','postgresql.service','ssh.service','lp-soporte-backend.service']:assert after['services'][unit]==before['services'][unit]
# The initial global ruleset was empty. Only the pilot-owned table may have been added.
assert before['nftHash']=='dc51ddbdcfa6c74b932a15527bc2494f1ee53a01ee5945c77af17227e418c238'
raw=json.loads(n['ok'](['nft','-j','-nn','list','ruleset'],'final_nft'));objects=[(kind,value) for row in raw['nftables'] for kind,value in row.items() if kind!='metainfo'];assert objects and all(value.get('table')=='laplata_monitor_pilot' or kind=='table' and value.get('name')=='laplata_monitor_pilot' for kind,value in objects)
assert all(not Path('/var/lib/la-plata-it-monitor-pilot',v).exists() for v in ['restore-6522','sim-6522','validation-6522'])
client=Path('/home/lpsupp/pilot-client-6522');assert client.resolve()==client and not client.is_symlink();assert set(x.name for x in client.iterdir())=={'operator.encrypted','backend-ca.pem'}
for f in client.iterdir():f.unlink()
client.rmdir()
result={'at':n['stamp'](),'kernel':os.uname().release,'healthWhileRunning':health,'liveListenerBeforeStop':listen,'databaseUnchanged':runtime,'nativeTests':counts,'serverApiTests':api,'resources':groups,'postgresIoUnchanged':True,'finalUnits':units,'backendStoppedAfterTemporaryTest':True,'automaticMonitoring':False,'realDvrRequests':0,'finalListener9443':False,'networkPersistent':True,'ownNetworkBootLink':allowed,'ownTablePresent':True,'onlyOwnNftTableAdded':True,'existingRolesAndDatabaseAclsUnchanged':True,'existingServiceStatesUnchanged':True,'routesUnchanged':True,'onlyOwnSystemdLinkChanged':changed,'backupsUnchanged':backups,'temporaryResourcesRemoved':True,'encryptedClientRemovedFromServer':True,'externalKeyCustodyVerified':False,'noOsRebootPerformed':True}
n['write'](W/'FINAL.json',result);s['phases']['finish']=result;n['store'](s);n['event']('completed_controlled_test_backend_disabled_network_only_enabled')
export=Path('/home/lpsupp/evidence-6522.zip');assert not export.exists();names=['PLAN.json','STATE.json','events.jsonl','FINAL.json','native-simulation.json','native-simulation.tap','native-simulation-stderr.txt','server-api.json','own-journal.txt']
with zipfile.ZipFile(export,'x',compression=zipfile.ZIP_DEFLATED) as z:
 for name in names:z.writestr(name,(W/name).read_bytes())
 for f in W.glob('network-probes-*.json'):z.writestr(f.name,f.read_bytes())
os.chmod(export,0o600);u=pwd.getpwnam('lpsupp');os.chown(export,u.pw_uid,u.pw_gid)
print(json.dumps({'finished':True,'backend':'inactive/disabled','monitoring':False,'network':'active/exited enabled','nativeTests':counts,'serverApiTestsPassed':api['pass'],'exportSha256':hashlib.sha256(export.read_bytes()).hexdigest()}))

from pathlib import Path
import os,json,hashlib,time,subprocess,socket,ssl,re,zipfile,pwd
R=Path('/opt/la-plata-it-monitor-pilot');W=R/'validation-6521';p=R/'run-6521-probes2-reviewed.py';b=p.read_bytes();assert hashlib.sha256(b).hexdigest()=='f27911d7f9cbd2d8e7de49c2d34d6fabdf0a699ce81d80ef9299cb6d6c923181';n={'__name__':'verified'};exec(compile(b,str(p),'exec'),n);h=n['helper']();s=n['state']();n['event']('final_runtime_resources_sql_connectivity_and_orderly_stop')
health=json.loads(n['ok'](['/usr/bin/node',str(R/'tools/production-6518/health.cjs')],'final_health'))
assert health['ready'] and health['scheduler_status']=='disabled'
policy=json.loads((R/'tools/production-6518/profile/policy.json').read_bytes());groups={}
base='/laplatamonitor.slice/laplatamonitor-pilot.slice'
for unit in ['laplatamonitor-pilot.slice','la-plata-it-monitor-pilot.service','systemd-journald@la-plata-it-monitor-pilot.service']:
 group=base+('' if unit.endswith('.slice') else '/'+unit);v={'path':group}
 for k in ['cpu.max','memory.high','memory.max','memory.swap.max','pids.max','io.max']:v[k]=Path('/sys/fs/cgroup'+group+'/'+k).read_text().strip()
 lim=policy['units'][unit];q,period=map(int,v['cpu.max'].split());assert q>0 and q/period<=lim['cpuPercent']/100
 assert v['memory.swap.max']=='0'
 for key,maximum in [('memory.high',lim['memoryHighMiB']*2**20),('memory.max',lim['memoryMaxMiB']*2**20),('pids.max',lim['tasksMax'])]:assert 0<int(v[key])<=maximum
 groups[unit]=v
assert '8:0 rbps=20000000 wbps=10000000 riops=500 wiops=250' in groups['laplatamonitor-pilot.slice']['io.max']
pgLimit=h['pg_io_state']();assert pgLimit==h['state']()['phases']['io']['postgresAfter']
runtime=h['pgjson']("SELECT json_build_object('global',(SELECT enabled FROM monitoring_control WHERE id=1),'devices',(SELECT count(*) FROM devices),'enabledDevices',(SELECT count(*) FROM devices WHERE enabled),'enabledBranches',(SELECT count(*) FROM branches WHERE enabled),'checks',(SELECT count(*) FROM checks),'credentials',(SELECT count(*) FROM device_credentials),'targets',(SELECT count(*) FROM device_manual_isapi_targets WHERE revoked_at IS NULL),'leases',(SELECT count(*) FROM device_monitoring WHERE lease_until>now()))",db=h['DB'])
assert runtime=={'global':False,'devices':1,'enabledDevices':0,'enabledBranches':0,'checks':0,'credentials':0,'targets':0,'leases':0}
listeners=n['ok'](['ss','-H','-ltn'],'listeners');selected=[line.strip() for line in listeners.splitlines() if ':9443 ' in line];assert len(selected)==1 and '127.0.0.1:9443' in selected[0]
# Authorized low-impact connectivity: two TCP handshakes, no HTTP/ISAPI or credentials.
route=n['ok'](['ip','route','get','172.168.165.8'],'dvr_route');connectivity={}
for port in [80,443]:
 sock=socket.socket();sock.settimeout(2);start=time.monotonic();code=sock.connect_ex(('172.168.165.8',port));elapsed=(time.monotonic()-start)*1000;sock.close();connectivity[str(port)]={'code':code,'milliseconds':round(elapsed,2)}
# No approved CA/channel/credentials exists; do not perform authenticated ISAPI.
backups=[]
for f in Path('/var/backups/la-plata-it-monitor-pilot').glob('*.dump.cms'):
 backups.append({'file':str(f),'bytes':f.stat().st_size,'sha256':hashlib.sha256(f.read_bytes()).hexdigest()})
assert len(backups)==2 and any(f['bytes']==76371 for f in backups)
tap=(W/'native-simulation.tap').read_text();nativeSummary={k:int(re.search(r'^# '+k+r' (\d+)$',tap,re.M).group(1)) for k in ['tests','pass','fail','skipped']};assert nativeSummary['fail']==0 and nativeSummary['skipped']==0
journal=n['ok'](['journalctl','--namespace=la-plata-it-monitor-pilot','-u','la-plata-it-monitor-pilot.service','-u','la-plata-it-monitor-pilot-guard.service','-u','la-plata-it-monitor-pilot-backup.service','--since','2026-11-04 13:30:00 UTC','--no-pager','-o','cat'],'own_journal');n['write'](W/'own-journal.txt',journal)
# Stop only pilot units. Keep all data, immutable packages and exclusive deny table.
n['ok'](['systemctl','stop','la-plata-it-monitor-pilot.service','la-plata-it-monitor-pilot-guard.timer'],'final_backend_stop',timeout=70)
stop=['la-plata-it-monitor-pilot-guard.service','la-plata-it-monitor-pilot-backup.service','la-plata-it-monitor-pilot-network.service','la-plata-it-monitor-pilot-block.service','systemd-journald@la-plata-it-monitor-pilot.service','laplatamonitor-pilot.slice']
n['ok'](['systemctl','stop',*stop],'final_own_dependencies_stop',timeout=70)
units={}
for unit in ['la-plata-it-monitor-pilot.service','la-plata-it-monitor-pilot-guard.timer',*stop]:
 v=dict(line.split('=',1) for line in n['ok'](['systemctl','show',unit,'-p','ActiveState','-p','SubState','-p','UnitFileState','-p','Result'],'unit_state').splitlines() if '=' in line)
 assert v['ActiveState']=='inactive'
 if unit in ['la-plata-it-monitor-pilot.service','la-plata-it-monitor-pilot-guard.timer']:assert v['UnitFileState']=='disabled'
 units[unit]=v
assert ':9443 ' not in n['ok'](['ss','-H','-ltn'],'final_listeners')
after=h['base_helpers']()['baseline']();assert after['routeHash']==s['baseline']['routeHash'];assert after['configurationHashes']==s['baseline']['configurationHashes'];assert h['role_snapshot']()==s['oldSql']
for unit in ['nginx.service','postgresql.service','ssh.service','lp-soporte-backend.service']:assert after['services'][unit]==s['baseline']['services'][unit]
# Compare nft objects excluding exclusively the newly authorized pilot table.
rule=json.loads(n['ok'](['nft','-j','-nn','list','ruleset'],'final_nft'));own=[];foreign=[]
for row in rule['nftables']:
 if 'metainfo' in row:continue
 obj=next(iter(row.values()));isown=isinstance(obj,dict) and (obj.get('table')=='laplata_monitor_pilot' or next(iter(row))=='table' and obj.get('name')=='laplata_monitor_pilot')
 (own if isown else foreign).append(row)
# Preflight ruleset hash was the empty nft listing on this host; verify no foreign objects appeared.
assert not foreign,'foreign_rules_changed_or_unknown_baseline'
assert own,'pilot_firewall_missing'
# Remove only encrypted transient client delivery, never operational secrets.
client=Path('/home/lpsupp/pilot-client-6521');assert client.resolve()==client and not client.is_symlink()
assert set(x.name for x in client.iterdir())=={'operator.encrypted','backend-ca.pem'}
for file in client.iterdir():file.unlink()
client.rmdir()
result={'at':n['stamp'](),'temporaryStartVerified':True,'health':health,'resources':groups,'postgresIoUnchanged':pgLimit,'database':runtime,'nativeTests':nativeSummary,'guardRecovery':json.loads((W/'guard-recovery.json').read_bytes()),'backups':backups,'liveListenerBeforeStop':selected,'dvrConnectivity':{'route':route,'tcp':connectivity,'authenticatedIsapi':False,'transportApproved':False},'finalUnits':units,'finalListener9443':False,'nginxSshPgAndSoporteStatesUnchanged':True,'configurationHashesUnchanged':True,'existingRoleDatabaseAclsUnchanged':True,'routesUnchanged':True,'onlyOwnNftTablePresent':True,'temporaryPgClustersRemoved':not any(Path('/var/lib/la-plata-it-monitor-pilot',x).exists() for x in ['sim-6521','restore-6521']),'clientDeliveryRemoved':True,'externalKeyCustodyVerified':False,'automaticMonitoring':False,'backendLeftRunning':False}
s['phases']['runtime']=result;n['store'](s);n['event']('validated_pilot_stopped_preserved_data_and_denial_policy');n['write'](W/'FINAL.json',result)
# Only an allowlist of non-secret evidence is exported. Configuration backups stay root-only.
allowed=['PLAN.json','STATE.json','events.jsonl','FINAL.json','native-simulation.json','native-simulation.tap','native-simulation-stderr.txt','guard-recovery.json','own-journal.txt']
export=Path('/home/lpsupp/evidence-6521.zip');assert not export.exists()
with zipfile.ZipFile(export,'x',compression=zipfile.ZIP_DEFLATED) as z:
 for name in allowed:z.writestr(name,(W/name).read_bytes())
 for f in W.glob('network-probes-*.json'):z.writestr(f.name,f.read_bytes())
os.chmod(export,0o600);u=pwd.getpwnam('lpsupp');os.chown(export,u.pw_uid,u.pw_gid)
print(json.dumps({'finished':True,'finalSummary':{'backend':'inactive/disabled','monitoring':False,'unitsStopped':len(units),'nativeTests':nativeSummary,'realIsapi':False,'dvrTcp':connectivity},'exportSha256':hashlib.sha256(export.read_bytes()).hexdigest()}))

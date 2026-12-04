from pathlib import Path
import json,os,hashlib,datetime,subprocess,zipfile,pwd,platform
R=Path('/opt/la-plata-it-monitor-pilot');W=R/'validation-6521';b=(R/'run-6521-probes2-reviewed.py').read_bytes();assert hashlib.sha256(b).hexdigest()=='f27911d7f9cbd2d8e7de49c2d34d6fabdf0a699ce81d80ef9299cb6d6c923181';n={'__name__':'verified'};exec(compile(b,'verified6521','exec'),n);h=n['helper']();old=json.loads((W/'FINAL.json').read_bytes());state=n['state']()
def sha(p):return hashlib.sha256(Path(p).read_bytes()).hexdigest()
archive=Path('/home/lpsupp/evidence-6521.zip');assert sha(archive)=='09697630b56fd36825d8bc12b133b5094a36f2ee85d042663380ebfd50c2ec49'
units={}
for unit in old['finalUnits']:
 text=n['ok'](['systemctl','show',unit,'-p','ActiveState','-p','SubState','-p','UnitFileState'],'read_unit');v=dict(line.split('=',1) for line in text.splitlines() if '=' in line);assert v['ActiveState']=='inactive'
 if unit in ['la-plata-it-monitor-pilot.service','la-plata-it-monitor-pilot-guard.timer']:assert v['UnitFileState']=='disabled'
 units[unit]=v
assert n['run'](['pgrep','-u','999'])['code']==1
assert ':9443 ' not in n['ok'](['ss','-H','-ltn'],'listeners')
ledger=h['pgjson']("SELECT json_agg(json_build_object('name',name,'checksum',checksum) ORDER BY name) FROM schema_migrations",db=h['DB']);assert ledger==h['state']()['phases']['database']['ledger']
sql=h['pgjson']("SELECT json_build_object('database',current_database(),'role',current_user,'global',(SELECT enabled FROM monitoring_control WHERE id=1),'devices',(SELECT count(*) FROM devices),'enabledDevices',(SELECT count(*) FROM devices WHERE enabled),'enabledBranches',(SELECT count(*) FROM branches WHERE enabled),'checks',(SELECT count(*) FROM checks),'credentials',(SELECT count(*) FROM device_credentials),'targets',(SELECT count(*) FROM device_manual_isapi_targets WHERE revoked_at IS NULL),'leases',(SELECT count(*) FROM device_monitoring WHERE lease_until>now()))",db=h['DB'],user='lp_monitor_pilot_runtime');assert sql['global'] is False and sql['devices']==1 and all(sql[k]==0 for k in ['enabledDevices','enabledBranches','checks','credentials','targets','leases'])
assert h['role_snapshot']()==state['oldSql']
d=json.loads((R/'deployment.json').read_bytes());m=json.loads((R/'manifests'/(d['id']+'.json')).read_bytes());count=0
for f in m['files']:
 name=f['file'];parts=Path(name).parts;assert '..' not in parts
 if name.startswith('linux/'):target=R/'tools'/name[len('linux/'):]
 elif name.startswith('release/'):target=(R/'current').resolve()/name[len('release/'):]
 else:raise RuntimeError('manifest_path')
 assert sha(target)==f['sha256'],'deployed_file_changed';count+=1
assert d['toolingHash']==hashlib.sha256('\n'.join(sorted(f['file']+':'+f['sha256'] for f in m['files'] if f['file'].startswith('linux/'))).encode()).hexdigest()
A=Path('/etc/la-plata-it-monitor-pilot/admin');P=A.parent/'private';approval=json.loads((A/'host-approval.json').read_bytes());assert approval['transport']=='blocked' and sha('/usr/bin/node')==approval['nodeSha256']
for folder in [A,P]:
 for f in folder.iterdir():
  if f.is_file():
   st=f.stat();assert st.st_uid==0 and not st.st_mode&0o022 and not st.st_mode&0o007
   if folder==A:assert not st.st_mode&0o077
account=pwd.getpwnam('laplata-monitor');assert account.pw_shell=='/usr/sbin/nologin' and account.pw_uid==999
locked=n['ok'](['passwd','-S','laplata-monitor'],'account_status').split()[1]=='L';assert locked
n['ok'](['openssl','verify','-CAfile',str(P/'backend-ca.pem'),'-verify_ip','127.0.0.1',str(P/'server-cert.pem')],'tls_verify');n['ok'](['openssl','x509','-in',str(P/'server-cert.pem'),'-noout','-checkend','86400'],'tls_lifetime')
backups=[]
for expected in old['backups']:
 f=Path(expected['file']);assert sha(f)==expected['sha256'];meta=json.loads(Path(str(f)+'.json').read_bytes());assert meta['sha256']==expected['sha256']
 dec=subprocess.Popen(['openssl','cms','-decrypt','-binary','-inform','DER','-in',str(f),'-recip',str(A/'backup-recipient.pem'),'-inkey',str(A/'backup-restore.key')],stdout=subprocess.PIPE,stderr=subprocess.PIPE)
 cat=subprocess.Popen(['/usr/lib/postgresql/16/bin/pg_restore','--list'],stdin=dec.stdout,stdout=subprocess.PIPE,stderr=subprocess.PIPE);dec.stdout.close();out,err=cat.communicate(timeout=30);dec.wait(timeout=10);assert cat.returncode==0 and dec.returncode==0 and b'schema_migrations' in out
 backups.append({**expected,'hashVerified':True,'catalogVerified':True,'catalogEntries':len([l for l in out.splitlines() if l and not l.startswith(b';')])})
current=h['base_helpers']()['baseline']();changes=[k for k,v in state['baseline']['configurationHashes'].items() if current['configurationHashes'].get(k)!=v]
assert not changes,'existing_config_changed'
for unit in ['nginx.service','postgresql.service','ssh.service','lp-soporte-backend.service']:assert current['services'][unit]==state['baseline']['services'][unit]
assert current['routeHash']==state['baseline']['routeHash']
nft=n['run'](['nft','-j','-nn','list','table','inet','laplata_monitor_pilot']);controllers=Path('/sys/fs/cgroup/cgroup.controllers').read_text().split();assert all(k in controllers for k in ['cpu','memory','pids','io'])
result={'at':n['stamp'](),'sshIdentityPinned':True,'kernel':platform.release(),'previousTestKernel':'7.0.0-28-generic','kernelChanged':platform.release()!='7.0.0-28-generic','units':units,'listener9443':False,'technicalUidProcesses':0,'database':sql,'migrationChecksumsVerified':len(ledger),'deployedFilesVerified':count,'toolingManifestVerified':True,'existingRolesAndDatabaseAclsUnchanged':True,'existingConfigChanges':changes,'existingServiceStatesUnchanged':True,'routesUnchanged':True,'nodeSha256Verified':True,'accountLocked':locked,'accountShell':account.pw_shell,'tlsCertificateVerified':True,'approvalExpiresAt':approval['expiresAt'],'transport':'blocked','backups':backups,'cgroupV2Controllers':controllers,'ioDevicePresent':Path('/dev/block/8:0').exists(),'effectivePilotLimitsAfterRebootRetested':False,'pilotNftTablePresent':nft['code']==0,'nftRulesAppliedInThisCheck':False,'servicesStarted':False,'dvrRequests':0,'externalKeyCustodyVerified':False,'temporaryClustersAbsent':all(not Path('/var/lib/la-plata-it-monitor-pilot',v).exists() for v in ['sim-6521','restore-6521'])}
n['write'](W/'POST-RESTART.json',result);n['event']('post_restart_readonly_verification_passed_no_service_or_firewall_started')
export=Path('/home/lpsupp/evidence-6521-post-restart.zip');assert not export.exists()
with zipfile.ZipFile(export,'x',compression=zipfile.ZIP_DEFLATED) as z:
 for file in ['POST-RESTART.json','events.jsonl']:z.writestr(file,(W/file).read_bytes())
os.chmod(export,0o600);u=pwd.getpwnam('lpsupp');os.chown(export,u.pw_uid,u.pw_gid)
print(json.dumps({'postRestartVerified':True,'kernel':result['kernel'],'unitsInactive':len(units),'database':sql,'deployedFilesVerified':count,'backupsVerified':len(backups),'pilotNftTablePresent':result['pilotNftTablePresent'],'evidenceSha256':sha(export),'servicesStarted':False}))

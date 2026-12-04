"""Reset between test cases ONLY. Never a production rollback procedure."""
import os,socket,pathlib,json,subprocess,hashlib
P=pathlib.Path
assert os.getuid()==0 and socket.gethostname()=='monitor-phase11-lab'
R=P('/opt/la-plata-it-monitor-pilot');W=P('/var/lib/la-plata-it-monitor-pilot/monitoring-update-019-020');A=P('/etc/la-plata-it-monitor-pilot/admin');T=R/'tools/production-6518'
before=json.loads((W/'BEFORE.json').read_text());proof=P('/var/lib/la-plata-it-monitor-pilot/updater-native-results/NATIVE-VERIFIED.json');assert proof.exists() and json.loads(proof.read_text())['passed']
def run(a,stdin=None):
 r=subprocess.run(list(map(str,a)),input=stdin,text=True,capture_output=True,timeout=120)
 if r.returncode:raise RuntimeError('fixture_reset_command_failed:'+P(a[0]).name)
 return r.stdout.strip()
def sql(q,db='postgres'):return run(['/usr/sbin/runuser','-u','postgres','--','/usr/bin/psql','-X','-qAt','-v','ON_ERROR_STOP=1','-d',db],q)
assert sql("SELECT count(*) FROM devices WHERE model='FIXTURE'",'laplata_monitor_pilot')=='63'
run(['/usr/bin/systemctl','stop','la-plata-it-monitor-pilot.service','la-plata-it-monitor-pilot-guard.timer','la-plata-it-monitor-pilot-backup.timer','la-plata-it-monitor-pilot-backup.service','la-plata-it-monitor-pilot-guard.service'])
assert sql("SELECT count(*) FROM pg_stat_activity WHERE datname='laplata_monitor_pilot'")=='0'
b=P(before['backup']['file']);assert hashlib.sha256(b.read_bytes()).hexdigest()==before['backup']['sha256']
assert before['settings']['migrations'][-1]['name'].startswith('019_')
sql('DROP DATABASE laplata_monitor_pilot');sql('CREATE DATABASE laplata_monitor_pilot OWNER lp_monitor_pilot_owner;')
sql('REVOKE ALL ON DATABASE laplata_monitor_pilot FROM PUBLIC; GRANT CONNECT ON DATABASE laplata_monitor_pilot TO lp_monitor_pilot_runtime,lp_monitor_pilot_backup,lp_monitor_pilot_admin,lp_monitor_pilot_migrator;')
decrypt=subprocess.Popen(['/usr/bin/openssl','cms','-decrypt','-binary','-inform','DER','-in',str(b),'-recip',str(A/'backup-recipient.pem'),'-inkey',str(A/'backup-restore.key')],stdout=subprocess.PIPE,stderr=subprocess.PIPE)
restore=subprocess.Popen(['/usr/sbin/runuser','-u','postgres','--','/usr/lib/postgresql/16/bin/pg_restore','-d','laplata_monitor_pilot','--role=lp_monitor_pilot_owner','--single-transaction','--exit-on-error','--no-owner','--no-privileges'],stdin=decrypt.stdout,stdout=subprocess.DEVNULL,stderr=subprocess.PIPE);decrypt.stdout.close()
try:
 restore.communicate(timeout=120);decrypt.communicate(timeout=10);assert restore.returncode==decrypt.returncode==0
finally:
 for child in [restore,decrypt]:
  if child.poll() is None:child.kill();child.wait(timeout=10)
sql((T/'postgresql/02-policy.sql').read_text(),'laplata_monitor_pilot')
sql('GRANT USAGE ON SCHEMA public TO lp_monitor_pilot_target_control; GRANT SELECT ON ALL TABLES IN SCHEMA public TO lp_monitor_pilot_target_control; GRANT INSERT,UPDATE ON device_target_requests,device_target_permissions,device_target_audit TO lp_monitor_pilot_target_control; GRANT USAGE,SELECT ON ALL SEQUENCES IN SCHEMA public TO lp_monitor_pilot_target_control;','laplata_monitor_pilot')
assert sql('SELECT count(*) FROM schema_migrations','laplata_monitor_pilot')=='19'
assert sql('SELECT count(*) FROM checks','laplata_monitor_pilot')=='1206300'
assert sql('SELECT count(*) FROM device_credentials','laplata_monitor_pilot')=='63'
original=json.loads(P('/home/lab/updater-input/deployment.json').read_text());assert original['id']==before['deployment']['id'];(R/'deployment.json').write_text(json.dumps(original,indent=2)+'\n');os.chmod(R/'deployment.json',0o600)
selector=R/'current.fixture-reset';assert not selector.exists();selector.symlink_to('releases/'+original['id']);os.replace(selector,R/'current')
archive=W.with_name(W.name+'.completed-r4-before-wide-r5');assert not archive.exists();W.rename(archive)
run(['/usr/bin/systemctl','reset-failed','la-plata-it-monitor-pilot.service','la-plata-it-monitor-pilot-guard.service'])
run(['/usr/bin/node',T/'authorization.cjs','grant','--confirm=AUTHORIZE_PERSISTENT_BACKEND','--reference=ISOLATED_FIXTURE_RESET_FOR_CLI_REHEARSAL'])
run(['/usr/bin/systemctl','start','la-plata-it-monitor-pilot.service']);run(['/usr/bin/systemctl','start','la-plata-it-monitor-pilot-guard.timer','la-plata-it-monitor-pilot-backup.timer'])
print(json.dumps({'fixtureReset':True,'schema':19,'fictitiousDataOnly':True,'productionChanged':False,'firstTrialAndBackupPreserved':True}))

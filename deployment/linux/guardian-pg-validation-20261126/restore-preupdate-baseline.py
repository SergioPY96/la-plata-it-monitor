"""Restores ONLY this disposable guest's fictitious snapshot. Not production evidence."""
import os,pathlib,socket,subprocess,json,hashlib,secrets,pwd,time,shutil
P=pathlib.Path
def need(ok,why):
 if not ok:raise RuntimeError(why)
need(os.getuid()==0 and socket.gethostname()=='monitor-phase11-lab','isolated_guest_required')
root=P('/var/lib/la-plata-it-monitor-pilot');result=root/'guardian-validation-results';result.mkdir(mode=0o700,exist_ok=True);ad=P('/etc/la-plata-it-monitor-pilot/admin');pg='/usr/lib/postgresql/16/bin/'
env={'PATH':'/usr/sbin:/usr/bin:/sbin:/bin','LANG':'C.UTF-8'}
def run(args,stdin=None,timeout=120):
 r=subprocess.run(list(map(str,args)),input=stdin,text=True,capture_output=True,timeout=timeout,env=env)
 need(r.returncode==0,'restore_fixture_command_failed:'+P(args[0]).name)
 return r.stdout.strip()
def source(sql):return run(['/usr/sbin/runuser','-u','postgres','--',pg+'psql','-X','-qAt','-v','ON_ERROR_STOP=1','-d','laplata_monitor_pilot'],sql)
# Active source is allowed: compare archived rows, excluding only additive columns and the documented runtime dispatch cursor.
need(source("SELECT count(*) FROM devices WHERE model='FIXTURE'")=='63','fictitious_inventory_required')
before=json.loads((root/'monitoring-update-019-020/BEFORE.json').read_text());dump=P(before['backup']['file']);need(hashlib.sha256(dump.read_bytes()).hexdigest()==before['backup']['sha256'],'approved_backup_checksum')
profile={**env,'PGSERVICEFILE':str(ad/'pg_service.conf')}
def pipeline(first,second,output=None):
 a=subprocess.Popen(list(map(str,first)),stdout=subprocess.PIPE,stderr=subprocess.PIPE,env=profile)
 stream=output.open('xb') if output else subprocess.DEVNULL
 if output:os.chmod(output,0o600)
 b=subprocess.Popen(list(map(str,second)),stdin=a.stdout,stdout=stream,stderr=subprocess.PIPE,env=profile);a.stdout.close()
 try:
  b.communicate(timeout=120);a.communicate(timeout=15);need(a.returncode==b.returncode==0,'fixture_crypto_pipeline_failed')
 finally:
  for child in [a,b]:
   if child.poll() is None:child.kill();child.wait(timeout=10)
  if output:stream.close()
# Reuse the actual protected pre-update CMS backup; no new dump and no plaintext file.
tag=secrets.token_hex(5);base=root/('updater-sql-restore-'+tag);need(not base.exists(),'fresh_cluster_path');base.mkdir(mode=0o700);account=pwd.getpwnam('postgres');os.chown(base,account.pw_uid,account.pw_gid);sock=base/'socket';sock.mkdir(mode=0o700);os.chown(sock,account.pw_uid,account.pw_gid);data=base/'data';unit='laplata-updater-fixture-'+tag
device=json.loads((ad/'host-approval.json').read_text())['ioDevice'];need(__import__('re').fullmatch(r'\d+:\d+',device),'approved_io_device');dev='/dev/block/'+device
props=['--property=User=postgres','--property=Group=postgres','--property=PrivateNetwork=yes','--property=ProtectSystem=strict','--property=ProtectHome=yes','--property=NoNewPrivileges=yes','--property=MemoryMax=384M','--property=MemorySwapMax=0','--property=CPUQuota=25%','--property=TasksMax=64','--property=ReadWritePaths='+str(base),'--property=InaccessiblePaths=/etc/la-plata-it-monitor-pilot /opt/la-plata-it-monitor-pilot /var/lib/postgresql','--property=IOReadBandwidthMax='+dev+' 10000000','--property=IOWriteBandwidthMax='+dev+' 5000000']
started=False;proof=None
def sql(text,db='postgres'):return run([pg+'psql','-X','-qAt','-v','ON_ERROR_STOP=1','-h',sock,'-p','55429','-U','fixture_restore','-d',db],text)
try:
 run(['/usr/bin/systemd-run','--quiet','--wait','--pipe','--collect','--unit='+unit+'-init',*props,pg+'initdb','-D',data,'-U','fixture_restore','--auth-local=trust','--auth-host=reject','--no-locale','--encoding=UTF8'])
 run(['/usr/bin/systemd-run','--quiet','--collect','--unit='+unit,'--property=RuntimeMaxSec=600',*props,pg+'postgres','-D',data,'-c','listen_addresses=','-c','unix_socket_directories='+str(sock),'-c','unix_socket_permissions=0700','-p','55429','-c','shared_buffers=16MB','-c','max_connections=8']);started=True
 for _ in range(100):
  r=subprocess.run([pg+'pg_isready','-h',str(sock),'-p','55429','-U','fixture_restore'],capture_output=True)
  if r.returncode==0:break
  time.sleep(.2)
 identity=json.loads(sql("SELECT json_build_object('id',system_identifier::text,'dir',current_setting('data_directory'),'listen',current_setting('listen_addresses'),'port',current_setting('port')) FROM pg_control_system()"));need(identity['dir']==str(data) and identity['listen']=='' and identity['port']=='55429','isolated_cluster_configuration');need(identity['id']!=source('SELECT system_identifier::text FROM pg_control_system()'),'source_cluster_reuse_forbidden')
 sql('CREATE DATABASE fixture_restored')
 pipeline(['/usr/bin/openssl','cms','-decrypt','-binary','-inform','DER','-in',dump,'-recip',ad/'backup-recipient.pem','-inkey',ad/'backup-restore.key'],[pg+'pg_restore','-h',sock,'-p','55429','-U','fixture_restore','-d','fixture_restored','--single-transaction','--exit-on-error','--no-owner','--no-privileges'])
 tables=json.loads(sql("SELECT json_agg(tablename ORDER BY tablename) FROM pg_tables WHERE schemaname='public'",'fixture_restored'));fingerprints={}
 for table in tables:
  need(table.replace('_','').isalnum(),'safe_table');expression="to_jsonb(t)"
  if table=='device_clock_monitoring':expression="(to_jsonb(t)-ARRAY['last_valid_check_id','last_valid_observed_at','last_valid_details','last_http_attempt_at'])"
  if table=='monitoring_control':expression="(to_jsonb(t)-'next_dispatch_at')"
  query="SELECT coalesce(jsonb_agg(md5("+expression+"::text) ORDER BY md5("+expression+"::text)),'[]'::jsonb) FROM public.\""+table+"\" t"
  original=json.loads(source(query));restored=json.loads(sql(query,'fixture_restored'));need(set(restored).issubset(set(original)),'archived_row_changed:'+table);fingerprints[table]={'originalRows':len(restored),'currentRows':len(original),'allArchivedRowsPreserved':True}
 need(sql('SELECT count(*) FROM schema_migrations','fixture_restored')=='19','restored_schema');control=json.loads(sql("SELECT jsonb_build_object('rows',count(*),'hash',md5(coalesce(string_agg(md5((to_jsonb(t)-'next_dispatch_at')::text),'' ORDER BY id),''))) FROM monitoring_control t",'fixture_restored'));(result/'NORMALIZED-CONTROL.json').write_text(json.dumps(control))
 proof={'passed':True,'scope':'fictitious_lab_backup_only','protectedFullRehearsalPassed':False,'productionBackupRestored':False,'productionModified':False,'postgresMajor':16,'cmsSha256':hashlib.sha256(dump.read_bytes()).hexdigest(),'cmsBytes':dump.stat().st_size,'allTableFingerprints':fingerprints,'restoredSchema':19,'currentSchema':20,'independentCluster':True,'privateNetwork':True,'tcpDisabled':True,'plaintextDumpWritten':False,'dvrRequests':0}
finally:
 if started:run(['/usr/bin/systemctl','stop',unit+'.service'],timeout=45)
 need(not (data/'postmaster.pid').exists(),'restore_process_still_active')
 need(base.parent==root and base.name=='updater-sql-restore-'+tag and base.resolve()==base and not base.is_symlink(),'cleanup_scope');shutil.rmtree(base)
need(proof is not None,'restore_not_verified');proof['temporaryClusterRemoved']=True;(result/'PREUPDATE-BASELINE-RESTORE.json').write_text(json.dumps(proof,indent=2)+'\n');os.chmod(result/'PREUPDATE-BASELINE-RESTORE.json',0o600)
os.chmod(result/'NORMALIZED-CONTROL.json',0o600)
print(json.dumps({'passed':True,'tables':len(proof['allTableFingerprints']),'schema':19,'productionModified':False,'protectedFullRehearsalPassed':False}),flush=True)

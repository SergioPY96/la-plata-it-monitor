#!/usr/bin/python3
"""Restore the prepared real CMS backup into a bounded, socket-only PG16 cluster.
No backend is started and no DVR can be contacted. Never emits decrypted data.
"""
import pathlib,os,stat,json,hashlib,subprocess,pwd,time,secrets,shutil,datetime,sys
P=pathlib.Path
ROOT=P('/var/lib/la-plata-it-monitor-pilot')
WORK=ROOT/'monitoring-update-019-020'
ADMIN=P('/etc/la-plata-it-monitor-pilot/admin')
PG='/usr/lib/postgresql/16/bin/'
ENV={'PATH':'/usr/sbin:/usr/bin:/sbin:/bin','LANG':'C.UTF-8','PGOPTIONS':'-c timezone=UTC -c statement_timeout=15000'}
def ensure(condition,message):
 if not condition:raise RuntimeError(message)
def secure(p):
 for f in [p,*p.parents]:
  s=f.lstat();ensure(not stat.S_ISLNK(s.st_mode) and s.st_uid==0 and not s.st_mode&0o022,'unprotected_path')
def digest(p):
 with p.open('rb') as f:return hashlib.file_digest(f,'sha256').hexdigest()
def run(args,stdin=None,timeout=90,check=True):
 r=subprocess.run([str(x) for x in args],input=stdin,text=True,capture_output=True,timeout=timeout,env=ENV)
 if check:ensure(r.returncode==0,'restore_command_failed:'+pathlib.Path(args[0]).name)
 ensure(len(r.stdout)<32*1024*1024,'query_output_limit')
 return r
def source(sql):
 return run(['/usr/sbin/runuser','-u','postgres','--',PG+'psql','-X','-w','-qAt','-v','ON_ERROR_STOP=1','-d','laplata_monitor_pilot'],stdin=sql).stdout.strip()
def record(name,value):
 file=WORK/name;ensure(not file.exists(),'receipt_already_exists');tmp=WORK/(name+'.next')
 with tmp.open('x') as f:
  os.fchmod(f.fileno(),0o600);json.dump(value,f,indent=2);f.write('\n');f.flush();os.fsync(f.fileno())
 os.replace(tmp,file)
def main():
 ensure(os.getuid()==0 and sys.argv[1:]==['--run'],'explicit_root_restore_required')
 secure(WORK);before=json.loads((WORK/'BEFORE.json').read_text());backup=P(before['backup']['file'])
 secure(backup);ensure(digest(backup)==before['backup']['sha256'],'backup_checksum_mismatch')
 for name in ['backup-recipient.pem','backup-restore.key']:
  f=ADMIN/name;secure(f);ensure(not f.stat().st_mode&0o077,'backup_key_permissions')
 ensure(P(PG+'postgres').exists(),'postgres16_required')
 ensure(run(['/usr/bin/systemctl','is-active','la-plata-it-monitor-pilot.service']).stdout.strip()=='active','existing_backend_not_active')
 ensure(not (WORK/'RESTORE-VERIFIED.json').exists(),'restore_receipt_exists')
 tag=secrets.token_hex(6);base=ROOT/('restore-6542-r5-'+tag);account=pwd.getpwnam('postgres')
 ensure(not base.exists(),'restore_path_collision');base.mkdir(mode=0o700);os.chown(base,account.pw_uid,account.pw_gid)
 sock=base/'socket';sock.mkdir(mode=0o700);os.chown(sock,account.pw_uid,account.pw_gid)
 data=base/'data';unit='laplata-6542-r5-restore-'+tag
 approvalFile=ADMIN/'host-approval.json';secure(approvalFile);approval=json.loads(approvalFile.read_text());device=approval.get('ioDevice','');ensure(__import__('re').fullmatch(r'\d+:\d+',device),'approved_io_device_invalid');ioDevice='/dev/block/'+device;ensure(P(ioDevice).is_block_device(),'approved_io_device_missing')
 props=['--property=User=postgres','--property=Group=postgres','--property=PrivateNetwork=yes','--property=NoNewPrivileges=yes','--property=ProtectSystem=strict','--property=ProtectHome=yes','--property=MemoryMax=384M','--property=MemorySwapMax=0','--property=CPUQuota=25%','--property=TasksMax=64','--property=ReadWritePaths='+str(base),'--property=InaccessiblePaths=/etc/la-plata-it-monitor-pilot /opt/la-plata-it-monitor-pilot /var/lib/postgresql','--property=IOReadBandwidthMax='+ioDevice+' 10000000','--property=IOWriteBandwidthMax='+ioDevice+' 5000000']
 started=False;dec=None;res=None;verified=False;report={}
 def sql(text,db='postgres'):
  return run([PG+'psql','-X','-w','-qAt','-v','ON_ERROR_STOP=1','-h',sock,'-p','55429','-U','lp_restore_6542','-d',db],stdin=text).stdout.strip()
 try:
  run(['/usr/bin/systemd-run','--quiet','--collect','--wait','--pipe','--unit='+unit+'-init','--property=RuntimeMaxSec=120',*props,PG+'initdb','-D',data,'-U','lp_restore_6542','--auth-local=trust','--auth-host=reject','--no-locale','--encoding=UTF8'],timeout=150)
  run(['/usr/bin/systemd-run','--quiet','--collect','--unit='+unit,'--property=RuntimeMaxSec=600',*props,PG+'postgres','-D',data,'-c','listen_addresses=','-c','unix_socket_directories='+str(sock),'-c','unix_socket_permissions=0700','-p','55429','-c','shared_buffers=16MB','-c','max_connections=8','-c','timezone=UTC']);started=True
  for _ in range(100):
   if run([PG+'pg_isready','-h',sock,'-p','55429','-U','lp_restore_6542'],check=False).returncode==0:break
   time.sleep(.2)
  identity=json.loads(sql("SELECT json_build_object('id',system_identifier::text,'dir',current_setting('data_directory'),'listen',current_setting('listen_addresses'),'port',current_setting('port')) FROM pg_control_system()"))
  ensure(identity['dir']==str(data) and identity['listen']=='' and identity['port']=='55429','independent_cluster_identity_failed')
  ensure(identity['id']!=source('SELECT system_identifier::text FROM pg_control_system();'),'same_cluster_forbidden')
  db='laplata_restore_6542_'+tag;sql('CREATE DATABASE '+db)
  pipeEnv={**ENV,'PGOPTIONS':'-c timezone=UTC'}
  dec=subprocess.Popen(['/usr/bin/openssl','cms','-decrypt','-binary','-inform','DER','-in',str(backup),'-recip',str(ADMIN/'backup-recipient.pem'),'-inkey',str(ADMIN/'backup-restore.key')],stdout=subprocess.PIPE,stderr=subprocess.PIPE,env=pipeEnv)
  res=subprocess.Popen([PG+'pg_restore','-h',str(sock),'-p','55429','-U','lp_restore_6542','-d',db,'--single-transaction','--exit-on-error','--no-owner','--no-privileges'],stdin=dec.stdout,stdout=subprocess.PIPE,stderr=subprocess.PIPE,env=pipeEnv)
  dec.stdout.close();res.communicate(timeout=240);dec.wait(timeout=30)
  ensure(res.returncode==0 and dec.returncode==0,'encrypted_restore_pipeline_failed')
  ledger=json.loads(sql("SELECT json_agg(json_build_object('name',name,'checksum',checksum) ORDER BY name) FROM schema_migrations",db))
  ensure(ledger==before['settings']['migrations'] and len(ledger)==19,'restored_ledger_mismatch')
  # Configuration/ciphertext are stable during this live-backend backup window.
  stable={
   'branches':"SELECT id::text||':'||md5(to_jsonb(b)::text) FROM branches b ORDER BY id",
   'devices':"SELECT id::text||':'||md5((to_jsonb(d)-ARRAY['last_checked_at','status','capabilities','capabilities_detected_at','updated_at'])::text) FROM devices d ORDER BY id",
   'channels':"SELECT id::text||':'||md5(jsonb_build_array(device_id,branch_id,recorder_type,channel_number,name,enabled,camera_device_id)::text) FROM dvr_channels ORDER BY id",
   'credentials':"SELECT device_id::text||':'||md5(to_jsonb(c)::text) FROM device_credentials c ORDER BY device_id",
  }
  fingerprints={}
  for name,query in stable.items():
   restored=sql(query,db);live=source(query+';');ensure(restored==live,'stable_data_changed:'+name);fingerprints[name]=hashlib.sha256(restored.encode()).hexdigest()
  # Immutable finished checks/events must still exist, byte-equivalent, in the live append-only history.
  immutable={
   'checks':"SELECT id::text||':'||md5(to_jsonb(c)::text) FROM checks c WHERE finished_at IS NOT NULL ORDER BY id",
   'incident_events':"SELECT id::text||':'||md5(to_jsonb(e)::text) FROM incident_events e ORDER BY id",
  }
  historyCounts={}
  for name,query in immutable.items():
   archived=sql(query,db);lines=archived.splitlines();ensure(len(lines)<=100000,'history_verification_limit')
   liveSet=set(source(query+';').splitlines());ensure(all(line in liveSet for line in lines),'immutable_history_changed:'+name)
   fingerprints[name]=hashlib.sha256(archived.encode()).hexdigest();historyCounts[name]=len(lines)
  tables=json.loads(sql("SELECT json_agg(tablename ORDER BY tablename) FROM pg_tables WHERE schemaname='public'",db))
  ensure(all(name.replace('_','').isalnum() for name in tables),'unexpected_table_name')
  counts={name:int(sql('SELECT count(*) FROM public."'+name+'"',db)) for name in tables}
  ensure(sql("SELECT count(*) FROM pg_constraint WHERE connamespace='public'::regnamespace AND NOT convalidated",db)=='0','unvalidated_restored_constraints')
  globalEnabled=sql('SELECT enabled::text FROM monitoring_control WHERE id=1',db)
  ensure(globalEnabled==str(before['settings']['global']).lower(),'monitoring_configuration_mismatch')
  fingerprint=hashlib.sha256(json.dumps(fingerprints,sort_keys=True).encode()).hexdigest()
  report={'at':datetime.datetime.now(datetime.timezone.utc).isoformat(),'packageManifestSha256':before['packageManifestSha256'],'backupSha256':before['backup']['sha256'],'sourceDeploymentId':before['deployment']['id'],'restored':True,'isolated':True,'productionModified':False,'dataVerified':True,'sourceFingerprint':fingerprint,'restoredFingerprint':fingerprint,'fingerprintScope':'stable_configuration_ciphertext_and_immutable_finished_history_subset','allRestoredTableCounts':counts,'historyValidatedAgainstLive':historyCounts,'postgresMajor':16,'independentSystemId':True,'tcpDisabled':True,'privateNetwork':True,'plaintextDumpWritten':False,'backendStartedInRestore':False,'dvrRequests':0,'globalStatePreserved':True,'limitations':'Mutable historical incident/status/read fields are restored from the backup snapshot; no claim they equal a later live state.'}
  verified=True
 finally:
  for child in [res,dec]:
   if child is not None and child.poll() is None:child.kill();child.wait(timeout=10)
  if started:run(['/usr/bin/systemctl','stop',unit+'.service'],timeout=45)
  ensure(not (data/'postmaster.pid').exists(),'restore_process_still_running')
  ensure(base.parent==ROOT and base.name=='restore-6542-r5-'+tag and base.resolve()==base and not base.is_symlink(),'cleanup_scope')
  shutil.rmtree(base)
 ensure(verified,'restore_not_verified')
 ensure(run(['/usr/bin/systemctl','is-active','la-plata-it-monitor-pilot.service']).stdout.strip()=='active','existing_backend_not_active_after_restore')
 report['temporaryClusterRemoved']=True;record('RESTORE-VERIFIED.json',report)
 print(json.dumps({'restored':True,'backupSha256':report['backupSha256'],'migrationCount':19,'tableCount':len(report['allRestoredTableCounts']),'temporaryClusterRemoved':True,'backendStopped':False,'dvrRequests':0}),flush=True)
if __name__=='__main__':
 try:main()
 except Exception as error:print('Restauracion no acreditada: '+str(error),file=sys.stderr);sys.exit(1)

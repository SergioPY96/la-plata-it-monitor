# Etapa 6.5.24: cambia exclusivamente herramientas y politicas del piloto.
import pathlib,hashlib,json,subprocess,os,time,shutil,zipfile,datetime,sys
P=pathlib.Path;ROOT=P('/opt/la-plata-it-monitor-pilot');W=ROOT/'validation-6524';UP=P('/home/lpsupp/production-6524-upload');T=ROOT/'tools/production-6518';ADMIN=P('/etc/la-plata-it-monitor-pilot/admin');PRIVATE=ADMIN.parent/'private';UNIT='la-plata-it-monitor-pilot.service';TIMER='la-plata-it-monitor-pilot-guard.timer'
b=(ROOT/'run-6523-reviewed.py').read_bytes();assert hashlib.sha256(b).hexdigest()=='91fc5202f9d28d593d1e1becb0a266079acefda1e7be15b432f6f4adc21b7098';n={'__name__':'verified'};exec(compile(b,'helper','exec'),n);h=n['helper']()
def sha(p):return hashlib.sha256(P(p).read_bytes()).hexdigest()
def run(args,timeout=70,check=True):
 r=subprocess.run(args,text=True,capture_output=True,timeout=timeout,env={'PATH':'/usr/sbin:/usr/bin:/sbin:/bin','LANG':'C.UTF-8','SYSTEMD_PAGER':'cat','SUDO_USER':'lpsupp'})
 if check and r.returncode:raise RuntimeError('command_failed:'+args[0]+':'+str(r.returncode))
 return r

def write(p,v,mode=0o600):
 p=P(p);temp=p.with_name(p.name+'.6524-next');data=v if isinstance(v,bytes) else json.dumps(v,indent=2).encode();fd=os.open(temp,os.O_WRONLY|os.O_CREAT|os.O_EXCL|os.O_NOFOLLOW,mode)
 with os.fdopen(fd,'wb') as f:f.write(data);f.flush();os.fsync(f.fileno())
 os.chmod(temp,mode);temp.replace(p)
def save(name,v):write(W/name,v)
def event(text):
 with open(W/'events.jsonl','a') as f:f.write(json.dumps({'at':datetime.datetime.now(datetime.timezone.utc).isoformat(),'event':text})+'\n');f.flush();os.fsync(f.fileno())
def active(unit):return run(['systemctl','is-active',unit],check=False).stdout.strip()
def auth(action,ref):
 args=['/usr/bin/node',str(T/'authorization.cjs'),action]
 if action!='status':args+=['--confirm='+('AUTHORIZE_PERSISTENT_BACKEND' if action=='grant' else 'REVOKE_BACKEND_OPERATION'),'--reference='+ref]
 return json.loads(run(args).stdout)
def dbstate():return h['pgjson']("SELECT json_build_object('global',(SELECT enabled FROM monitoring_control WHERE id=1),'devices',(SELECT count(*) FROM devices),'enabledDevices',(SELECT count(*) FROM devices WHERE enabled),'enabledBranches',(SELECT count(*) FROM branches WHERE enabled),'checks',(SELECT count(*) FROM checks),'credentials',(SELECT count(*) FROM device_credentials),'targets',(SELECT count(*) FROM device_manual_isapi_targets WHERE revoked_at IS NULL),'leases',(SELECT count(*) FROM device_monitoring WHERE lease_until>now()))",db=h['DB'],user='lp_monitor_pilot_runtime')
def baseline():return {'host':h['base_helpers']()['baseline'](),'roles':h['role_snapshot'](),'pgIo':h['pg_io_state'](),'db':dbstate(),'backups':{p.name:sha(p) for p in P('/var/backups/la-plata-it-monitor-pilot').glob('*.dump.cms')}}
def health():return n['health']()
def waitstop():
 for i in range(60):
  if active(UNIT)=='inactive' and active(TIMER)=='inactive':return
  time.sleep(.5)
 raise RuntimeError('guard_stop_deadline')
def deploy():
 assert json.loads((W/'NATIVE.json').read_text())['passed']
 assert not (W/'BEFORE.json').exists(),'already_prepared'
 assert active(UNIT)=='active' and run(['systemctl','is-enabled',UNIT]).stdout.strip()=='enabled'
 before=baseline();assert before['db']=={'global':False,'devices':1,'enabledDevices':0,'enabledBranches':0,'checks':0,'credentials':0,'targets':0,'leases':0}
 save('BEFORE.json',before);save('HEALTH-BEFORE.json',health());event('snapshot_verified_before_pilot_maintenance')
 z=UP/'payload.zip';assert sha(z)=='c95a77cc56936058bda5d533fbb60959140bb0c5ba4d1f6012e4f5750e4fffcd'
 expected=json.loads((UP/'PAYLOAD.json').read_text(encoding='utf-8-sig'));assert len(expected)==7
 contents={}
 with zipfile.ZipFile(z) as archive:
  assert set(archive.namelist())=={x['file'] for x in expected}
  for row in expected:
   assert '..' not in P(row['file']).parts and not P(row['file']).is_absolute();data=archive.read(row['file']);assert hashlib.sha256(data).hexdigest()==row['sha256'];contents[row['file']]=data
 d=json.loads((ROOT/'deployment.json').read_text());mp=ROOT/'manifests'/(d['id']+'.json');m=json.loads(mp.read_text());assert len(m['files'])==907
 backups=W/'rollback';backups.mkdir(mode=0o700);inventory=[]
 destinations=[T/name for name in contents]+[P('/etc/systemd/system/la-plata-it-monitor-pilot-block.service'),P('/etc/systemd/system/la-plata-it-monitor-pilot-backup.timer'),ADMIN/'host-approval.json',PRIVATE/'pilot.json',ROOT/'deployment.json',mp]
 for i,p in enumerate(destinations):
  entry={'path':str(p),'exists':p.exists()}
  if p.exists():
   st=p.stat();entry.update(sha256=sha(p),mode=st.st_mode&0o777,uid=st.st_uid,gid=st.st_gid,backup=str(i));write(backups/str(i),p.read_bytes())
  inventory.append(entry)
 save('ROLLBACK.json',inventory);event('stop_only_pilot_backend_guard_timer_for_coherent_policy_upgrade')
 run(['systemctl','stop',UNIT,TIMER]);waitstop()
 try:
  for name,data in contents.items():write(T/name,data,0o644)
  for name in ['la-plata-it-monitor-pilot-block.service','la-plata-it-monitor-pilot-backup.timer']:write(P('/etc/systemd/system')/name,contents['profile/units/'+name],0o644)
  entries={r['file']:r for r in m['files']}
  for name,data in contents.items():entries['linux/production-6518/'+name]={'file':'linux/production-6518/'+name,'sha256':hashlib.sha256(data).hexdigest()}
  m['files']=sorted(entries.values(),key=lambda r:r['file']);assert len(m['files'])==909
  d['toolingHash']=hashlib.sha256('\n'.join(sorted(r['file']+':'+r['sha256'] for r in m['files'] if r['file'].startswith('linux/'))).encode()).hexdigest()
  write(mp,m,0o644);write(ROOT/'deployment.json',d);run(['systemctl','daemon-reload'])
  units=[str(p) for p in P('/etc/systemd/system').glob('la-plata-it-monitor-pilot*') if p.is_file()];run(['systemd-analyze','verify']+units)
  granted=auth('grant','ETAPA_6.5.24_AUTORIZACION_PERSISTENTE_BACKEND');save('GRANT.json',granted)
  network=json.loads(run(['/usr/bin/node',str(T/'profile/ensure-network.cjs')]).stdout);save('NETWORK.json',network)
  run(['systemctl','start',UNIT]);a=health();status=auth('status',None);pid=n['unit']()['MainPID'];event('persistent_authorization_first_start_passed')
  run(['systemctl','restart',UNIT]);b=health();pid2=n['unit']()['MainPID'];assert pid!=pid2 and auth('status',None)==status
  save('RESTART.json',{'health':b,'pidBefore':pid,'pidAfter':pid2,'authorizationUnchanged':True,'osReboot':False})
  revoked=auth('revoke','ETAPA_6.5.24_ENSAYO_REVOCACION_CONTROLADA');waitstop();assert active(UNIT)=='inactive'
  rejected=run(['systemctl','start',UNIT],check=False);assert rejected.returncode!=0 and active(UNIT)!='active'
  save('REVOCATION.json',{'revoked':revoked,'startupDenied':True,'guardStoppedOwnBackend':True,'port9443Listening':':9443 ' in run(['ss','-ltn']).stdout});assert ':9443 ' not in run(['ss','-ltn']).stdout
  run(['systemctl','stop',UNIT,TIMER]);waitstop()
  restored=auth('grant','ETAPA_6.5.24_REACTIVACION_DESPUES_DE_REVOCACION_PROBADA');assert restored['revision']==3
  original=(T/'manual.cjs').read_bytes();write(T/'manual.cjs',original+b'\n// bounded integrity test 6524\n',0o644)
  try:
   failed=run(['systemctl','start','la-plata-it-monitor-pilot-guard.service'],check=False);assert failed.returncode!=0 and active(UNIT)!='active'
   row=json.loads(P('/run/la-plata-it-monitor-pilot/status.json').read_text());assert row['ok'] is False
   save('INTEGRITY-FAILURE.json',{'rejected':True,'guard':row,'backendStopped':True})
  finally:write(T/'manual.cjs',original,0o644)
  # No reset-failed/start-limit bypass: wait for the real rolling window if needed.
  time.sleep(2);run(['systemctl','stop',UNIT,TIMER]);waitstop()
  run(['systemctl','start',UNIT]);final=health();assert auth('status',None)['state']=='active'
  check="const fs=require('node:fs'),M=require(process.argv[1]);const c=JSON.parse(fs.readFileSync('/etc/la-plata-it-monitor-pilot/private/pilot.json'));console.log(JSON.stringify({afterOldDeadline:M.approval(c,Date.now()+3*86400000).blocked,noAdministrativeExpiry:!Object.hasOwn(c,'expiresAt')}));"
  future=json.loads(run(['/usr/bin/node','-e',check,str(T/'manual.cjs')]).stdout);assert future=={'afterOldDeadline':True,'noAdministrativeExpiry':True}
  save('PERSISTENCE.json',{'authorization':auth('status',None),'futureValidation':future,'health':final,'manifestFiles':len(m['files']),'toolingHash':d['toolingHash']})
  event('revocation_integrity_recovery_and_graceful_restart_passed_monitoring_unchanged')
 except Exception as exc:
  run(['systemctl','stop',UNIT,TIMER,'la-plata-it-monitor-pilot-backup.timer','la-plata-it-monitor-pilot-backup.service'],check=False);event('fail_closed:'+str(exc));raise
 print(json.dumps({'deployed':True,'authorization':auth('status',None),'health':health()}))
def finish():
 assert active(UNIT)=='active';assert auth('status',None)['state']=='active';assert dbstate()==json.loads((W/'BEFORE.json').read_text())['db']
 event('bounded_encrypted_backup_then_enable_own_daily_timer')
 run(['systemctl','start','la-plata-it-monitor-pilot-guard.service']);run(['systemctl','start','la-plata-it-monitor-pilot-backup.service'],timeout=120)
 run(['systemctl','enable','--now','la-plata-it-monitor-pilot-backup.timer'])
 after=baseline();before=json.loads((W/'BEFORE.json').read_text());assert after['roles']==before['roles'];assert after['pgIo']==before['pgIo'];assert after['db']==before['db']
 for name,hashvalue in before['backups'].items():assert after['backups'][name]==hashvalue
 for k in ['nftHash','routeHash','configurationHashes']:assert after['host'][k]==before['host'][k],k
 assert len(after['backups'])>len(before['backups'])
 save('AFTER.json',after);save('FINAL.json',{'health':health(),'authorization':auth('status',None),'unit':n['unit'](),'database':after['db'],'backupCount':len(after['backups']),'oldBackupsPreserved':True,'backupTimer':run(['systemctl','show','la-plata-it-monitor-pilot-backup.timer','-p','ActiveState','-p','UnitFileState','-p','NextElapseUSecRealtime','-p','LastTriggerUSec']).stdout.strip(),'otherRolesACLsAndPgIoUnchanged':True,'nftRoutesAndExistingConfigUnchanged':True,'hostRebootPerformed':False});event('final_verified_no_real_device_queries_no_monitoring_activation')
 print((W/'FINAL.json').read_text())
if __name__=='__main__':{'deploy':deploy,'finish':finish}[sys.argv[1]]()

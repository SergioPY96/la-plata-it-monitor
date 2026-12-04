import os,sys,json,pathlib,subprocess,datetime,hashlib,time,shutil,pwd,socket
P=pathlib.Path
ROOT=P('/opt/la-plata-it-monitor-pilot');WORK=ROOT/'validation-6523';ADMIN=P('/etc/la-plata-it-monitor-pilot/admin');PRIVATE=ADMIN.parent/'private';TOOLS=ROOT/'tools/production-6518';ENV={'PATH':'/usr/sbin:/usr/bin:/sbin:/bin','LANG':'C.UTF-8','SYSTEMD_PAGER':'cat'}
def digest(p):return hashlib.sha256(P(p).read_bytes()).hexdigest()
def run(args,stdin=None,timeout=45,env=None):
 r=subprocess.run(args,input=stdin,capture_output=True,text=True,timeout=timeout,env=env or ENV)
 return {'code':r.returncode,'out':r.stdout.strip(),'err':r.stderr.strip()}
def ok(args,label,**kw):
 r=run(args,**kw)
 if r['code']:raise RuntimeError(label+':exit_'+str(r['code']))
 return r['out']
def stamp():return datetime.datetime.now(datetime.timezone.utc).isoformat()
def write(p,data,mode=0o600,uid=0,gid=0):
 if not isinstance(data,(str,bytes)):data=json.dumps(data,indent=2)
 if isinstance(data,str):data=data.encode()
 fd=os.open(p,os.O_WRONLY|os.O_CREAT|os.O_EXCL|os.O_NOFOLLOW,mode)
 with os.fdopen(fd,'wb') as f:f.write(data);f.flush();os.fsync(f.fileno())
 os.chown(p,uid,gid);os.chmod(p,mode)
def event(v):
 with open(WORK/'events.jsonl','a') as f:f.write(json.dumps({'at':stamp(),'event':v})+'\n');f.flush();os.fsync(f.fileno())
def state():return json.loads((WORK/'STATE.json').read_bytes())
def store(s):
 n=WORK/'STATE.next';write(n,s);os.replace(n,WORK/'STATE.json')
def helper():
 p=ROOT/'provisioning-6520/provision_server.py'
 # In 6520 the executing file was retained as this root-owned artifact.
 if not p.exists():p=P('/home/lpsupp/la-plata-6520-upload/provision_server.py')
 ns={'__name__':'verified6520','__file__':str(p)}
 if digest(p)!='91ed768e22ce81e6ad00a315927e51185a88d1c987168b2f1f52a6bdb5e512f9':raise RuntimeError('helper_integrity')
 exec(compile(p.read_bytes(),str(p),'exec'),ns);return ns

def preflight():
 if WORK.exists():raise RuntimeError('phase_directory_already_exists')
 WORK.mkdir(mode=0o700);write(WORK/'PLAN.json',{'at':stamp(),'stage':'6.5.23','authorized':'permanent_manual_backend_after_verified_prerequisites','networkPersistence':'only_own_systemd_network_unit','monitoring':False,'realIsapi':False})
 h=helper();baseline=h['base_helpers']()['baseline']();sql=h['role_snapshot']();a=json.loads((ADMIN/'host-approval.json').read_bytes())
 if run(['systemctl','is-active','la-plata-it-monitor-pilot.service'])['out']!='inactive':raise RuntimeError('backend_not_stopped')
 if run(['systemctl','is-enabled','la-plata-it-monitor-pilot.service'])['out']!='disabled':raise RuntimeError('autostart_not_disabled')
 if run(['nft','list','table','inet','laplata_monitor_pilot'])['code']!=0:raise RuntimeError('approved_network_missing')
 ok(['/usr/bin/node',str(TOOLS/'profile/ensure-network.cjs')],'approved_network_exact')
 units=list(P('/etc/systemd/system').glob('*pilot*.service'))+[P('/etc/systemd/system/la-plata-it-monitor-pilot-guard.timer'),P('/etc/systemd/system/laplatamonitor-pilot.slice')]
 ok(['systemd-analyze','verify',*[str(x) for x in units]],'unit_syntax')
 d=json.loads((ROOT/'deployment.json').read_bytes());m=json.loads((ROOT/'manifests'/(d['id']+'.json')).read_bytes())
 for f in m['files']:
  name=f['file'];target=ROOT/'tools'/name[6:] if name.startswith('linux/') else (ROOT/'current').resolve()/name[8:]
  if '..' in P(name).parts or digest(target)!=f['sha256']:raise RuntimeError('manifest_mismatch')
 if digest('/usr/bin/node')!=a['nodeSha256'] or a['transport']!='blocked':raise RuntimeError('node_or_policy')
 ledger=h['pgjson']("SELECT json_agg(json_build_object('name',name,'checksum',checksum) ORDER BY name) FROM schema_migrations",db=h['DB'])
 if ledger!=h['state']()['phases']['database']['ledger']:raise RuntimeError('migration_ledger')
 runtime=h['pgjson']("SELECT json_build_object('global',(SELECT enabled FROM monitoring_control WHERE id=1),'devices',(SELECT count(*) FROM devices),'enabledDevices',(SELECT count(*) FROM devices WHERE enabled),'enabledBranches',(SELECT count(*) FROM branches WHERE enabled),'checks',(SELECT count(*) FROM checks),'credentials',(SELECT count(*) FROM device_credentials),'targets',(SELECT count(*) FROM device_manual_isapi_targets WHERE revoked_at IS NULL),'leases',(SELECT count(*) FROM device_monitoring WHERE lease_until>now()))",db=h['DB'],user='lp_monitor_pilot_runtime')
 if runtime!={'global':False,'devices':1,'enabledDevices':0,'enabledBranches':0,'checks':0,'credentials':0,'targets':0,'leases':0}:raise RuntimeError('pilot_database_state')
 for folder in [ADMIN,PRIVATE]:
  for f in folder.iterdir():
   if f.is_file():
    st=f.stat()
    if st.st_uid!=0 or st.st_mode&0o027 or folder==ADMIN and st.st_mode&0o077:raise RuntimeError('secret_permissions')
 for kind,value in [('-verify_ip','127.0.0.1'),('-verify_hostname','monitor-pilot-backend.internal')]:ok(['openssl','verify','-CAfile',str(PRIVATE/'backend-ca.pem'),kind,value,str(PRIVATE/'server-cert.pem')],'tls_names')
 ok(['openssl','x509','-in',str(PRIVATE/'server-cert.pem'),'-noout','-checkend','86400'],'certificate_expiry')
 if datetime.datetime.fromisoformat(a['expiresAt'])<=datetime.datetime.now(datetime.timezone.utc)+datetime.timedelta(hours=1):raise RuntimeError('policy_expiry')
 backups=[]
 for file,expected in [('initial-6520.dump.cms','4879fdeebc3eb3b534ac89d523adb84d016313b019c186870c872cacdc3eac69'),('20261104T141434812Z-173b22f2.dump.cms','22a573ecab389a2331392a1f933711d5a187cbb161b898ddf9d531ee002077d5')]:
  f=P('/var/backups/la-plata-it-monitor-pilot')/file
  if digest(f)!=expected:raise RuntimeError('backup_hash')
  backups.append({'file':str(f),'sha256':expected})
 account=pwd.getpwnam('laplata-monitor')
 if account.pw_uid!=999 or account.pw_shell!='/usr/sbin/nologin':raise RuntimeError('account')
 result={'kernel':os.uname().release,'filesVerified':len(m['files']),'migrations':len(ledger),'tlsNamesAndLifetimeVerified':True,'policyExpiresAt':a['expiresAt'],'backups':backups,'database':runtime,'nodeVerified':True,'accountNologin':True,'externalKeyCustodyVerified':False}
 store({'stage':'6.5.23','at':stamp(),'baseline':baseline,'oldSql':sql,'phases':{'preflight':result}});event('preflight_passed_before_mutations');return result

def health():
 for attempt in range(12):
  r=run(['/usr/bin/node',str(TOOLS/'health.cjs')],timeout=8)
  if r['code']==0:
   row=json.loads(r['out'])
   if row=={'ready':True,'scheduler_status':'disabled','tlsVerified':True}:return row
  time.sleep(.5)
 raise RuntimeError('readiness_deadline_or_contract')
def unit():
 text=ok(['systemctl','show','la-plata-it-monitor-pilot.service','-p','MainPID','-p','ActiveState','-p','SubState','-p','UnitFileState','-p','ControlGroup','-p','NRestarts','-p','Restart','-p','RestartUSec','-p','StartLimitBurst','-p','StartLimitIntervalUSec'],'unit_status')
 return dict(line.split('=',1) for line in text.splitlines() if '=' in line)
def start():
 event('enable_and_start_only_pilot_backend_no_scheduler_activation')
 ok(['systemctl','enable','la-plata-it-monitor-pilot.service'],'enable_own_backend')
 ok(['systemctl','start','la-plata-it-monitor-pilot.service'],'start_own_backend',timeout=90)
 row=health();v=unit()
 if v['ActiveState']!='active' or v['UnitFileState']!='enabled':raise RuntimeError('not_active_enabled')
 return {'health':row,'unit':v,'automaticMonitoring':False,'approvalExpiresAt':state()['phases']['preflight']['policyExpiresAt']}
def restart():
 event('graceful_restart_only_pilot_verify_health_and_new_pid')
 before=unit();ok(['systemctl','restart','la-plata-it-monitor-pilot.service'],'restart_pilot',timeout=90);row=health();after=unit()
 if before['MainPID']==after['MainPID']:raise RuntimeError('pid_not_changed')
 return {'before':before,'after':after,'health':row,'onlyOwnUnitRestarted':True}
def recovery():
 event('bounded_failure_recovery_SIGKILL_only_verified_pilot_main')
 before=unit();pid=int(before['MainPID'])
 if before['ActiveState']!='active' or before['Restart']!='on-failure' or pid<=1:raise RuntimeError('recovery_precondition')
 status=P('/proc/'+str(pid)+'/status').read_text();group=P('/proc/'+str(pid)+'/cgroup').read_text()
 if not any(line.startswith('Uid:') and line.split()[1]=='999' for line in status.splitlines()) or '0::/laplatamonitor.slice/laplatamonitor-pilot.slice/la-plata-it-monitor-pilot.service' not in group:raise RuntimeError('wrong_process_identity')
 ok(['systemctl','kill','--kill-whom=main','--signal=SIGKILL','la-plata-it-monitor-pilot.service'],'kill_only_pilot_main')
 begun=time.monotonic();after=None
 for attempt in range(70):
  current=unit()
  if current['ActiveState']=='active' and int(current['MainPID'])>1 and current['MainPID']!=before['MainPID']:
   after=current;break
  if current['ActiveState']=='failed':raise RuntimeError('automatic_recovery_failed')
  time.sleep(1)
 if after is None:raise RuntimeError('recovery_deadline')
 row=health()
 if int(after['NRestarts'])<int(before['NRestarts'])+1:raise RuntimeError('restart_count_not_incremented')
 return {'health':row,'before':before,'after':after,'elapsedSeconds':round(time.monotonic()-begun,3),'automaticMonitoring':False,'failureInjectedOnlyIntoOwnMain':True}
def transport():
 event('only_DVR65_route_tcp80_443_no_credentials_no_ISAPI')
 route=ok(['ip','route','get','172.168.165.8'],'dvr_route');links=json.loads(ok(['ip','-j','link','show'],'link_names'));encrypted=[v['ifname'] for v in links if v['ifname'].startswith(('wg','tun','vti','ipsec'))]
 probes={}
 for port in [80,443]:
  sock=socket.socket();sock.settimeout(2);begun=time.monotonic();code=sock.connect_ex(('172.168.165.8',port));sock.close();probes[str(port)]={'code':code,'milliseconds':round((time.monotonic()-begun)*1000,2)}
 tls={'attempted':False,'verified':False}
 if probes['443']['code']==0:
  import ssl
  try:
   with socket.create_connection(('172.168.165.8',443),2) as raw:
    with ssl.create_default_context().wrap_socket(raw,server_hostname='172.168.165.8') as secure:tls={'attempted':True,'verified':True,'version':secure.version()}
  except (OSError,ssl.SSLError):tls={'attempted':True,'verified':False,'reason':'untrusted_or_unavailable_tls'}
 return {'route':route,'tcp':probes,'tls':tls,'encryptedInterfaceNames':encrypted,'credentialsSent':False,'isapiRequests':0,'approvedTransport':'blocked','note':'Presence of interface or TCP connectivity does not prove end-to-end authorization.'}
if __name__=='__main__':
 action=sys.argv[1]
 try:
  if action=='preflight':result=preflight()
  else:
   s=state();order=['preflight','start','restart','recovery','transport'];index=order.index(action)
   if action in s['phases'] or any(x not in s['phases'] for x in order[:index]):raise RuntimeError('phase_order_or_done')
   result=globals()[action]();s['phases'][action]=result;store(s);event(action+'_passed')
  print(json.dumps({'phase':action,'result':result}))
 except Exception as error:
  if WORK.exists():event(action+'_failed:'+type(error).__name__+':'+str(error)[:140])
  run(['systemctl','stop','la-plata-it-monitor-pilot.service','la-plata-it-monitor-pilot-guard.timer'],timeout=75)
  run(['systemctl','disable','la-plata-it-monitor-pilot.service'])
  print(json.dumps({'phase':action,'failed':True,'reason':str(error)[:140]}));sys.exit(1)

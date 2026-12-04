#!/usr/bin/python3
"""6.5.32: scoped, auditable boot hardening; never reads DVR secrets into evidence."""
import pathlib,subprocess,json,os,hashlib,shutil,datetime,secrets,sys,time
P=pathlib.Path
R=P('/opt/la-plata-it-monitor-pilot');T=R/'tools/production-6518'
W=P('/var/lib/la-plata-it-monitor-pilot/production-6532')
UP=P('/home/lpsupp/production-6532-upload')
AD=P('/etc/la-plata-it-monitor-pilot/admin');PR=AD.parent/'private'
SYSTEM=P('/etc/systemd/system')
N='la-plata-it-monitor-pilot'
UNITS=[N+s for s in ['.service','-network.service','-guard.service','-guard.timer','-backup.service','-backup.timer','-block.service']]
def run(args,timeout=240,check=True):
 p=subprocess.run([str(a) for a in args],text=True,capture_output=True,timeout=timeout)
 if check and p.returncode:raise RuntimeError('command_failed:'+str(args[0])+':'+p.stderr[-500:])
 return p
def save(name,data):
 p=W/name;p.write_text(json.dumps(data,indent=2)+'\n');p.chmod(0o600)
def sha(p):return hashlib.file_digest(open(p,'rb'),'sha256').hexdigest()
def write(p,data,mode=0o644,gid=0):
 p.parent.mkdir(parents=True,exist_ok=True);tmp=P(str(p)+'.6532-next')
 with open(tmp,'xb') as f:
  f.write(data if isinstance(data,bytes) else (json.dumps(data,indent=2)+'\n').encode());f.flush();os.fsync(f.fileno());os.fchmod(f.fileno(),mode);os.fchown(f.fileno(),0,gid)
 os.replace(tmp,p)
def pg(sql):
 return json.loads(run(['runuser','-u','postgres','--','psql','-X','-At','--set=ON_ERROR_STOP=1','-d','laplata_monitor_pilot','-c',sql]).stdout)
def settings():
 return pg("""SELECT jsonb_build_object(
 'global',(SELECT enabled FROM monitoring_control WHERE id=1),
 'branches',(SELECT jsonb_agg(jsonb_build_object('number',number,'enabled',enabled) ORDER BY number) FROM branches),
 'devices',(SELECT jsonb_agg(jsonb_build_object('id',d.id,'branch',b.number,'enabled',d.enabled,'ip',d.ip_address,'port',d.port,'protocol',d.protocol,'type',d.device_type) ORDER BY d.id) FROM devices d JOIN branches b ON b.id=d.branch_id),
 'monitoring',(SELECT jsonb_agg(jsonb_build_object('device_id',device_id,'interval_seconds',interval_seconds,'check_method',check_method) ORDER BY device_id) FROM device_monitoring),
 'recordings',(SELECT jsonb_agg(jsonb_build_object('device_id',device_id,'enabled',enabled,'interval_seconds',interval_seconds,'period',period,'mode',mode,'gap_minutes',gap_minutes,'time_basis',time_basis,'time_basis_reference',time_basis_reference) ORDER BY device_id) FROM device_recording_monitoring),
 'migrations',(SELECT jsonb_agg(jsonb_build_object('name',name,'checksum',checksum) ORDER BY name) FROM schema_migrations))""")
def observation():
 return pg("""SELECT jsonb_build_object(
 'checks',(SELECT coalesce(jsonb_agg(x ORDER BY x.device_id,x.id),'[]'::jsonb) FROM (SELECT DISTINCT ON (device_id,check_type) id,device_id,check_type,started_at,finished_at,status,latency_ms,details->>'category' AS category FROM checks WHERE device_id IN (1,6) AND finished_at IS NOT NULL ORDER BY device_id,check_type,id DESC) x),
 'general',(SELECT jsonb_agg(to_jsonb(m) ORDER BY m.device_id) FROM device_monitoring m),
 'recordings',(SELECT jsonb_agg(jsonb_build_object('device_id',device_id,'enabled',enabled,'last_check_id',last_check_id,'last_outcome',last_outcome,'last_attempt_at',last_attempt_at,'next_due_at',next_due_at) ORDER BY device_id) FROM device_recording_monitoring))""")
def protected():
 roots=['/etc/nginx','/etc/postgresql','/etc/ssh']
 return {str(p):sha(p) for root in roots for p in P(root).rglob('*') if p.is_file() and not p.is_symlink()}
def foreign_nft():
 data=json.loads(run(['nft','-j','-nn','list','ruleset']).stdout)
 def clean(x):
  if isinstance(x,list):return [clean(v) for v in x]
  if isinstance(x,dict):return {k:clean(v) for k,v in x.items() if k not in ['handle','packets','bytes','metainfo']}
  return x
 return [clean(e) for e in data['nftables'] if 'metainfo' not in e and all(not isinstance(v,dict) or v.get('name' if k=='table' else 'table')!='laplata_monitor_pilot' for k,v in e.items())]
def health_wait():
 for attempt in range(20):
  p=run(['node',T/'health.cjs'],check=False)
  if p.returncode==0:
   data=json.loads(p.stdout)
   if data.get('ready'):return data
  time.sleep(3)
 raise RuntimeError('readiness_deadline')
def finish():
 health=health_wait()
 assert health['ready'] and health['scheduler_status']=='active'
 assert settings()==json.loads((W/'SETTINGS-BEFORE.json').read_text())
 assert protected()==json.loads((W/'PROTECTED-BEFORE.json').read_text())
 assert foreign_nft()==json.loads((W/'NFT-FOREIGN-BEFORE.json').read_text())
 result={'id':json.loads((R/'deployment.json').read_text())['id'],'health':health,'settingsPreserved':True,'foreignConfigurationPreserved':True,'readinessValidatedAfterListenerStart':True}
 save('APPLIED.json',result);print(json.dumps(result),flush=True)
def before():
 run(['node','-e',"require(process.argv[1]).verifyDeployment();console.log('verified')",T/'authorization.cjs'])
 save('SETTINGS-BEFORE.json',settings());save('OBSERVATION-BEFORE.json',observation())
 save('PROTECTED-BEFORE.json',protected());save('NFT-FOREIGN-BEFORE.json',foreign_nft())
 save('BACKUPS-BEFORE.json',{p.name:sha(p) for p in P('/var/backups/la-plata-it-monitor-pilot').glob('*.dump.cms')})
 run(['systemctl','start',N+'-backup.service'])
 save('BACKUP-PRE.json',{'result':run(['systemctl','show',N+'-backup.service','-p','Result,ExecMainStatus']).stdout})
 stage=W/'staged';shutil.copytree(T/'profile',stage/'profile')
 for name in UNITS:shutil.copy2(SYSTEM/name,stage/'profile/units'/name)
 run(['node','-e',"require(process.argv[1]).harden(process.argv[2])",UP/'boot-hardening-6532.cjs',stage])
 for f in ['storage.cjs','guard.cjs']:run(['node','--check',stage/'profile'/f])
 changes=[T/'profile'/f for f in ['policy.json','storage.cjs','guard.cjs']]
 changes += [SYSTEM/name for name in UNITS if (stage/'profile/units'/name).read_bytes()!=(SYSTEM/name).read_bytes()]
 changes += [T/'profile/units'/name for name in UNITS if (stage/'profile/units'/name).read_bytes()!=(T/'profile/units'/name).read_bytes()]
 changes += [R/'deployment.json',AD/'host-approval.json',PR/'pilot.json']
 backup=W/'rollback';backup.mkdir(mode=0o700);rows=[]
 for i,p in enumerate(changes):
  st=p.stat();shutil.copy2(p,backup/str(i));rows.append({'path':str(p),'backup':str(i),'mode':st.st_mode&0o777,'gid':st.st_gid,'sha256':sha(p)})
 save('ROLLBACK.json',rows)
 save('PLAN.json',{'scanDeadlineMs':60000,'guardTimeoutSeconds':180,'networkTimeoutSeconds':180,'attestationMaxAgeSeconds':240,'resourceCapsChanged':False,'fileCountLimitChanged':False,'rebootRequiredForValidation':True})
 print(json.dumps({'prepared':True,'changes':len(changes)}),flush=True)
def stop():
 run(['systemctl','stop',N+'.service',N+'-guard.timer',N+'-backup.timer',N+'-backup.service'])
 run(['systemctl','stop',N+'-guard.service'],check=False)
def apply():
 assert (W/'ROLLBACK.json').exists() and not (W/'APPLIED.json').exists()
 stop();run(['systemctl','stop',N+'-network.service'])
 stage=W/'staged'
 for row in json.loads((W/'ROLLBACK.json').read_text()):
  p=P(row['path'])
  if p in [R/'deployment.json',AD/'host-approval.json',PR/'pilot.json']:continue
  src=stage/'profile'/p.name if p.parent==T/'profile' else stage/'profile/units'/p.name
  write(p,src.read_bytes(),row['mode'],row['gid'])
 old=json.loads((R/'deployment.json').read_text())
 new_id=datetime.datetime.now(datetime.timezone.utc).strftime('%Y%m%dT%H%M%SZ')+'-'+secrets.token_hex(4)
 shutil.copytree(R/'releases'/old['id'],R/'releases'/new_id)
 old_m=json.loads((R/'manifests'/(old['id']+'.json')).read_text())
 entries=[]
 for e in old_m['files']:
  e=dict(e)
  if e['file'].startswith('linux/production-6518/'):e['sha256']=sha(T/e['file'][len('linux/production-6518/'):])
  entries.append(e)
 manifest={**old_m,'id':new_id,'stage':'6.5.32','files':entries}
 write(R/'manifests'/(new_id+'.json'),manifest)
 d={**old,'id':new_id,'stage':'6.5.32','baseDeploymentId':old['id'],'previous':old['id'],'bootHardeningStage':'6.5.32','toolingHash':hashlib.sha256('\n'.join(sorted(e['file']+':'+e['sha256'] for e in entries if e['file'].startswith('linux/'))).encode()).hexdigest()}
 write(R/'deployment.json',d,0o600)
 link=R/'current.6532-next';os.symlink('releases/'+new_id,link);os.replace(link,R/'current')
 run(['systemctl','daemon-reload'])
 verified=run(['systemd-analyze','verify',*[SYSTEM/n for n in UNITS]],check=False)
 save('UNIT-VERIFY.json',{'code':verified.returncode,'stderr':verified.stderr})
 assert verified.returncode==0
 run(['systemctl','reset-failed',*UNITS],check=False)
 auth=run(['node',T/'authorization.cjs','grant','--confirm=AUTHORIZE_PERSISTENT_BACKEND','--reference=ETAPA_6.5.32_ARRANQUE_AUTOMATICO_VALIDADO'])
 save('AUTHORIZATION.json',json.loads(auth.stdout))
 run(['systemctl','enable',N+'.service',N+'-network.service',N+'-guard.timer',N+'-backup.timer'])
 start=time.monotonic()
 run(['systemctl','start',N+'.service'],timeout=420)
 run(['systemctl','start',N+'-backup.timer'])
 health=health_wait();assert health['ready'] and health['scheduler_status']=='active'
 assert settings()==json.loads((W/'SETTINGS-BEFORE.json').read_text())
 assert protected()==json.loads((W/'PROTECTED-BEFORE.json').read_text())
 assert foreign_nft()==json.loads((W/'NFT-FOREIGN-BEFORE.json').read_text())
 result={'id':new_id,'health':health,'startSeconds':round(time.monotonic()-start,3),'settingsPreserved':True,'foreignConfigurationPreserved':True}
 save('APPLIED.json',result);print(json.dumps(result),flush=True)
def verify(label):
 health=health_wait()
 guard=json.loads(P('/run/la-plata-it-monitor-pilot/status.json').read_text())
 state={}
 for name in [N+'.service',N+'-network.service',N+'-guard.timer',N+'-backup.timer']:
  state[name]={'active':run(['systemctl','is-active',name]).stdout.strip(),'enabled':run(['systemctl','is-enabled',name]).stdout.strip()}
 assert all(s=={'active':'active','enabled':'enabled'} for s in state.values())
 assert health['ready'] and health['scheduler_status']=='active' and guard['ok']
 assert settings()==json.loads((W/'SETTINGS-BEFORE.json').read_text())
 assert protected()==json.loads((W/'PROTECTED-BEFORE.json').read_text())
 assert foreign_nft()==json.loads((W/'NFT-FOREIGN-BEFORE.json').read_text())
 assert all(sha(P('/var/backups/la-plata-it-monitor-pilot')/k)==v for k,v in json.loads((W/'BACKUPS-BEFORE.json').read_text()).items())
 out={'at':datetime.datetime.now(datetime.timezone.utc).isoformat(),'boot_id':P('/proc/sys/kernel/random/boot_id').read_text().strip(),'health':health,'guard':guard,'units':state,'observation':observation(),'settingsPreserved':True,'foreignConfigurationPreserved':True,'oldBackupsPreserved':True,
 'timers':run(['systemctl','list-timers','--all','--no-pager','--full','la-plata*']).stdout,
 'unitTiming':run(['systemctl','show',*UNITS,'-p','Id,Result,ExecMainStatus,ExecMainStartTimestamp,ExecMainExitTimestamp,ActiveEnterTimestamp,NRestarts']).stdout,
 'systemJournal':run(['journalctl','-b','-u',N+'.service','-u',N+'-network.service','-u',N+'-guard.service','-u',N+'-backup.service','--no-pager','-o','short-iso']).stdout}
 save(label+'.json',out);print(json.dumps({'verified':label,'health':health,'boot':out['boot_id'],'units':state}),flush=True)
def publish():
 public=UP/'evidence';public.mkdir(mode=0o755,exist_ok=True)
 names=['BEFORE.json','PLAN.json','UNIT-VERIFY.json','AUTHORIZATION.json','BACKUP-PRE.json','APPLIED.json','PRE-REBOOT.json','POST-REBOOT.json','FINAL.json','SETTINGS-BEFORE.json','OBSERVATION-BEFORE.json']
 for name in names:
  if (W/name).exists():shutil.copyfile(W/name,public/name);(public/name).chmod(0o644)
 # Only public trust material; no private keys or credentials.
 shutil.copyfile(PR/'backend-ca.pem',public/'backend-ca.pem');(public/'backend-ca.pem').chmod(0o644)
 print('Public evidence ready',flush=True)
def rollback():
 stop();run(['systemctl','stop',N+'-network.service'])
 for row in json.loads((W/'ROLLBACK.json').read_text()):
  write(P(row['path']),(W/'rollback'/row['backup']).read_bytes(),row['mode'],row['gid'])
 old=json.loads((R/'deployment.json').read_text());link=R/'current.6532-rollback';os.symlink('releases/'+old['id'],link);os.replace(link,R/'current')
 run(['systemctl','daemon-reload'])
 run(['node',T/'authorization.cjs','grant','--confirm=AUTHORIZE_PERSISTENT_BACKEND','--reference=ETAPA_6.5.32_REVERSION_CONTROLADA'])
 run(['systemctl','start',N+'.service'],timeout=420)
 print('Rollback completed; history and backups retained')
if __name__=='__main__':
 assert os.getuid()==0
 action=sys.argv[1]
 if action=='before':before()
 elif action=='apply':apply()
 elif action=='finish':finish()
 elif action=='verify':verify(sys.argv[2])
 elif action=='publish':publish()
 elif action=='rollback':rollback()
 else:raise RuntimeError('arguments')

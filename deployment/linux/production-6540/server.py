#!/usr/bin/python3
import pathlib,importlib.util,json,hashlib,zipfile,os,shutil,datetime,secrets,sys,time,stat,pwd
P=pathlib.Path
spec=importlib.util.spec_from_file_location('previous6532','/home/lpsupp/production-6532-upload/server.py');m=importlib.util.module_from_spec(spec);spec.loader.exec_module(m)
R=m.R;T=m.T;AD=m.AD;PR=m.PR;N=m.N
W=P('/var/lib/la-plata-it-monitor-pilot/production-6540');UP=P('/home/lpsupp/production-6540-upload')
SHA='6cc174324d469b24810eb3c68b56a7413065e81144f2a2e75c5d8d620ba5da2c'
run=m.run
def save(name,data):
 p=W/name;p.write_text(json.dumps(data,indent=2)+'\n');p.chmod(0o600)
def boot_hashes():
 paths=[P('/etc/systemd/system')/n for n in m.UNITS]+[T/'profile'/n for n in ['policy.json','storage.cjs','guard.cjs']]
 return {str(p):m.sha(p) for p in paths}
def backup_wait():
 run(['systemctl','start',N+'-backup.service'])
 deadline=time.monotonic()+120
 while time.monotonic()<deadline:
  text=run(['systemctl','show',N+'-backup.service','-p','ActiveState,Result,ExecMainStatus']).stdout
  state=dict(line.split('=',1) for line in text.splitlines() if '=' in line)
  if state.get('ActiveState')=='inactive' and state.get('Result')=='success' and state.get('ExecMainStatus')=='0':
   save('BACKUP-COMPLETION.json',state);return
  if state.get('ActiveState')=='failed':raise RuntimeError('backup_failed')
  time.sleep(1)
 raise RuntimeError('backup_completion_deadline')
def before():
 assert not W.exists();W.mkdir(mode=0o700)
 assert m.sha(UP/'package.zip')==SHA
 run(['node','-e',"require(process.argv[1]).verifyDeployment()",T/'authorization.cjs'])
 baseline={'at':datetime.datetime.now(datetime.timezone.utc).isoformat(),'deployment':json.loads((R/'deployment.json').read_text()),'settings':m.settings(),'observation':m.observation(),'protected':m.protected(),'foreignNft':m.foreign_nft(),'boot':boot_hashes(),'backups':{p.name:m.sha(p) for p in P('/var/backups/la-plata-it-monitor-pilot').glob('*.dump.cms')}}
 assert baseline['deployment']['stage']=='6.5.38'
 save('BEFORE.json',baseline)
 stage=W/'staged';stage.mkdir(mode=0o700);seen=set()
 with zipfile.ZipFile(UP/'package.zip') as z:
  assert len(z.infolist())<2000 and sum(e.file_size for e in z.infolist())<50000000
  for e in z.infolist():
   assert not e.is_dir() and e.filename not in seen and not e.filename.startswith('/') and '\\' not in e.filename and '..' not in P(e.filename).parts
   assert stat.S_IFMT(e.external_attr>>16)!=stat.S_IFLNK
   seen.add(e.filename);p=stage/e.filename;p.parent.mkdir(parents=True,exist_ok=True);p.write_bytes(z.read(e));p.chmod(0o644)
 manifest=json.loads((stage/'MANIFEST.json').read_text());assert manifest['stage']=='6.5.40' and manifest['requiresStage']=='6.5.38' and manifest['schemaChange'] is True
 assert seen=={e['file'] for e in manifest['files']}|{'MANIFEST.json'}
 for e in manifest['files']:assert e['file'].startswith('release/') and m.sha(stage/e['file'])==e['sha256']
 migrations=baseline['settings']['migrations'];assert len(migrations)==17
 migration_files=sorted((stage/'release/database/migrations').glob('*.sql'))
 assert len(migration_files)==18
 for e in migrations:assert m.sha(stage/'release/database/migrations'/e['name'])==e['checksum']
 migration=stage/'release/database/migrations/018_dvr_timezone_alerts.sql'
 assert migration.is_file() and any(e['file']=='release/database/migrations/018_dvr_timezone_alerts.sql' and e['sha256']==m.sha(migration) for e in manifest['files'])
 save('PACKAGE.json',{'sha256':SHA,'files':len(manifest['files']),'unchangedMigrations':17,'newMigration':'018_dvr_timezone_alerts.sql','noSecretsOrFrontendInPayload':True})
 print(json.dumps({'prepared':True,'files':len(manifest['files']),'schemaChange':True,'migrationsBefore':17,'migrationsAfter':18}),flush=True)
def apply_migration_018():
 stage=W/'staged';migration=stage/'release/database/migrations/018_dvr_timezone_alerts.sql';manifest=json.loads((stage/'MANIFEST.json').read_text());entry=next(e for e in manifest['files'] if e['file']=='release/database/migrations/018_dvr_timezone_alerts.sql');checksum=entry['sha256'];assert m.sha(migration)==checksum
 baseline=json.loads((W/'BEFORE.json').read_text())['settings'];current=m.settings();assert len(baseline['migrations'])==17
 for key in baseline:
  if key!='migrations':assert baseline[key]==current[key],key
 if len(current['migrations'])==18:
  assert current['migrations'][:-1]==baseline['migrations'] and current['migrations'][-1]=={'name':'018_dvr_timezone_alerts.sql','checksum':checksum}
  save('MIGRATION.json',{'name':'018_dvr_timezone_alerts.sql','sha256':checksum,'before':17,'after':18,'database':'laplata_monitor_pilot','monitoringSettingsUnchanged':True,'alreadyApplied':True})
  save('POST-MIGRATION-SETTINGS.json',current);return
 assert len(current['migrations'])==17 and current['migrations']==baseline['migrations'] and not any(x['name']=='018_dvr_timezone_alerts.sql' for x in current['migrations'])
 script=P('/tmp')/('laplata-monitor-migration-018-'+secrets.token_hex(8)+'.sql');sql=migration.read_text();body='BEGIN;\nSET LOCAL ROLE lp_monitor_pilot_owner;\nSET LOCAL search_path=public,pg_catalog;\n'+sql+"\nINSERT INTO schema_migrations(name,checksum) VALUES ('018_dvr_timezone_alerts.sql','"+checksum+"');\nCOMMIT;\n";script.write_text(body);script.chmod(0o600);postgres=pwd.getpwnam('postgres');os.chown(script,postgres.pw_uid,postgres.pw_gid)
 try:run(['runuser','-u','postgres','--','psql','-X','--set=ON_ERROR_STOP=1','-d','laplata_monitor_pilot','-f',script])
 finally:script.unlink(missing_ok=True)
 save('MIGRATION.json',{'name':'018_dvr_timezone_alerts.sql','sha256':checksum,'before':17,'after':18,'database':'laplata_monitor_pilot','monitoringSettingsUnchanged':True,'alreadyApplied':False})
 after=m.settings();assert len(after['migrations'])==18 and after['migrations'][-1]=={'name':'018_dvr_timezone_alerts.sql','checksum':checksum}
 for key in current:
  if key!='migrations':assert current[key]==after[key],key
 assert after['migrations'][:-1]==current['migrations']
 save('POST-MIGRATION-SETTINGS.json',after)
def apply():
 assert json.loads((W/'NATIVE.json').read_text())['passed'] and not (W/'APPLIED.json').exists()
 backup_wait()
 save('BACKUP-PRE.json',{'result':run(['systemctl','show',N+'-backup.service','-p','Result,ExecMainStatus']).stdout})
 before=json.loads((W/'BEFORE.json').read_text());save('PRE-APPLY-SETTINGS.json',m.settings())
 rollback=W/'rollback';rollback.mkdir(mode=0o700,exist_ok=True);rows=[]
 for i,p in enumerate([R/'deployment.json']):
  st=p.stat();shutil.copy2(p,rollback/str(i));rows.append({'path':str(p),'backup':str(i),'mode':st.st_mode&0o777,'gid':st.st_gid})
 save('ROLLBACK.json',rows);m.stop()
 try:
  apply_migration_018()
  if (W/'RECONCILIATION.json').exists():
   reconciliation=json.loads((W/'RECONCILIATION.json').read_text());assert reconciliation['policy']=='paraguay-wall-clock-zone-v3' and reconciliation['historicalChecksUnchanged']
  else:
   reconciliation=run(['node',UP/'reconcile.cjs']);save('RECONCILIATION.json',json.loads(reconciliation.stdout))
  new_id=datetime.datetime.now(datetime.timezone.utc).strftime('%Y%m%dT%H%M%SZ')+'-'+secrets.token_hex(4);shutil.copytree(W/'staged/release',R/'releases'/new_id)
  for p in (R/'releases'/new_id).rglob('*'):p.chmod(0o755 if p.is_dir() else 0o644)
  (R/'releases'/new_id).chmod(0o755)
  old=before['deployment'];old_manifest=json.loads((R/'manifests'/(old['id']+'.json')).read_text());entries=[e for e in old_manifest['files'] if e['file'].startswith('linux/')]
  entries+=json.loads((W/'staged/MANIFEST.json').read_text())['files'];entries.sort(key=lambda e:e['file'])
  m.write(R/'manifests'/(new_id+'.json'),{'id':new_id,'stage':'6.5.40','files':entries})
  current_deployment=json.loads((R/'deployment.json').read_text())
  d={**old,'id':new_id,'stage':'6.5.40','previous':current_deployment['id'],'baseDeploymentId':old['id'],'sourcePackageSha256':SHA,'revision':max(old.get('revision',0),current_deployment.get('revision',0))+1}
  d['schemaHash']=hashlib.sha256('\n'.join(sorted(e['file']+':'+e['sha256'] for e in entries if e['file'].startswith('release/database/migrations/'))).encode()).hexdigest()
  m.write(R/'deployment.json',d,0o600);link=R/'current.6540-next';os.symlink('releases/'+new_id,link);os.replace(link,R/'current')
  authorization=run(['node',T/'authorization.cjs','grant','--confirm=AUTHORIZE_PERSISTENT_BACKEND','--reference=RELOJ_Y_ZONA_INDEPENDIENTES_2026_11_10']);save('AUTHORIZATION.json',json.loads(authorization.stdout))
  run(['systemctl','reset-failed',N+'.service',N+'-guard.service'],check=False)
  run(['systemctl','start',N+'.service'],timeout=300);run(['systemctl','start',N+'-guard.timer']);run(['systemctl','start',N+'-backup.timer'])
  health=m.health_wait();assert health['ready'] and health['scheduler_status']=='active'
  assert m.settings()==json.loads((W/'POST-MIGRATION-SETTINGS.json').read_text())
  assert boot_hashes()==before['boot'] and m.protected()==before['protected'] and m.foreign_nft()==before['foreignNft']
  save('APPLIED.json',{'id':new_id,'health':health,'settingsPreserved':True,'stage6532BootProtectionsPreserved':True,'foreignConfigurationPreserved':True,'schemaChanges':1,'migration':'018_dvr_timezone_alerts.sql','reconciliation':json.loads((W/'RECONCILIATION.json').read_text())});print(json.dumps({'applied':True,'id':new_id,'health':health}),flush=True)
 except Exception:
  m.stop();save('BLOCKED.json',{'failClosed':True});raise
def final():
 before=json.loads((W/'BEFORE.json').read_text());health=m.health_wait()
 assert health['ready'] and health['scheduler_status']=='active' and m.settings()==json.loads((W/'POST-MIGRATION-SETTINGS.json').read_text())
 assert boot_hashes()==before['boot'] and m.protected()==before['protected'] and m.foreign_nft()==before['foreignNft']
 assert all(m.sha(P('/var/backups/la-plata-it-monitor-pilot')/name)==value for name,value in before['backups'].items())
 states={}
 for name in [N+'.service',N+'-network.service',N+'-guard.timer',N+'-backup.timer']:
  states[name]={'active':run(['systemctl','is-active',name]).stdout.strip(),'enabled':run(['systemctl','is-enabled',name]).stdout.strip()}
 assert all(v=={'active':'active','enabled':'enabled'} for v in states.values())
 guard=json.loads(P('/run/la-plata-it-monitor-pilot/status.json').read_text());assert guard['ok']
 files=sorted(P('/var/backups/la-plata-it-monitor-pilot').glob('*.dump.cms'),key=lambda p:p.stat().st_mtime);last=files[-1];meta=json.loads(P(str(last)+'.json').read_text());assert meta['sha256']==m.sha(last)
 result={'at':datetime.datetime.now(datetime.timezone.utc).isoformat(),'health':health,'units':states,'guardOk':True,'observation':m.observation(),'stage6532BootProtectionsPreserved':True,'settingsAndMigrationsPreserved':True,'oldBackupsPreserved':True,'foreignConfigurationsPreserved':True,'backup':{'file':last.name,**meta},'backendState':run(['systemctl','show',N+'.service','-p','NRestarts,ActiveState,Result,MemoryCurrent']).stdout}
 save('FINAL.json',result);print(json.dumps({'verified':True,'health':health,'units':states}),flush=True)
def publish():
 public=UP/'evidence';public.mkdir(mode=0o755,exist_ok=True)
 for name in ['RECONCILIATION.json','PACKAGE.json','NATIVE.json','native-tests.tap','APPLIED.json','BACKUP-PRE.json','BACKUP-COMPLETION.json','API.json','FINAL.json','MONITORING-CONTINUITY.json']:
  if (W/name).exists():shutil.copyfile(W/name,public/name);(public/name).chmod(0o644)
 print('Evidence published without credentials',flush=True)
def rollback():
 assert (W/'ROLLBACK.json').exists();m.stop()
 before=json.loads((W/'BEFORE.json').read_text())['deployment'];old_id=before['id']
 assert '/' not in old_id and '..' not in old_id
 if (W/'MIGRATION.json').exists():
  current=json.loads((R/'deployment.json').read_text());old_manifest=json.loads((R/'manifests'/(old_id+'.json')).read_text())
  migration=W/'staged/release/database/migrations/018_dvr_timezone_alerts.sql';entry={'file':'release/database/migrations/'+migration.name,'sha256':m.sha(migration)}
  entries=[*old_manifest['files'],entry];assert len({e['file'] for e in entries})==len(entries)
  new_id=datetime.datetime.now(datetime.timezone.utc).strftime('%Y%m%dT%H%M%SZ')+'-'+secrets.token_hex(4)
  release=R/'releases'/new_id;shutil.copytree(R/'releases'/old_id,release);shutil.copyfile(migration,release/'database/migrations'/migration.name)
  for p in release.rglob('*'):p.chmod(0o755 if p.is_dir() else 0o644)
  release.chmod(0o755);entries.sort(key=lambda e:e['file']);m.write(R/'manifests'/(new_id+'.json'),{'id':new_id,'stage':'6.5.40','files':entries})
  d={**before,'id':new_id,'stage':'6.5.40','previous':current['id'],'baseDeploymentId':old_id,'revision':current.get('revision',0)+1,'rollbackRuntimeTo':old_id,'schemaRetained':18}
  d['schemaHash']=hashlib.sha256('\n'.join(sorted(e['file']+':'+e['sha256'] for e in entries if e['file'].startswith('release/database/migrations/'))).encode()).hexdigest()
  m.write(R/'deployment.json',d,0o600)
 else:
  for e in json.loads((W/'ROLLBACK.json').read_text()):m.write(P(e['path']),(W/'rollback'/e['backup']).read_bytes(),e['mode'],e['gid'])
  new_id=old_id
 link=R/'current.6540-rollback';os.symlink('releases/'+new_id,link);os.replace(link,R/'current')
 authorization=run(['node',T/'authorization.cjs','grant','--confirm=AUTHORIZE_PERSISTENT_BACKEND','--reference=ETAPA_6.5.40_ROLLBACK_ESQUEMA_018']);save('ROLLBACK-AUTHORIZATION.json',json.loads(authorization.stdout))
 run(['systemctl','reset-failed',N+'.service',N+'-guard.service'],check=False)
 run(['systemctl','start',N+'.service'],timeout=300);run(['systemctl','start',N+'-guard.timer']);run(['systemctl','start',N+'-backup.timer']);assert m.health_wait()['ready']
 print('Previous runtime restored; schema, histories and backups retained',flush=True)
if __name__=='__main__':
 assert os.getuid()==0
 {'before':before,'apply':apply,'final':final,'publish':publish,'rollback':rollback}[sys.argv[1]]()




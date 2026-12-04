import pathlib,json,hashlib,zipfile,os,shutil,datetime,secrets,sys
P=pathlib.Path;p=P('/home/lpsupp/production-6531-upload/server.py');b=p.read_bytes();assert hashlib.sha256(b).hexdigest()=='785e4a35a52bb0daeb98a685ca827d917d8dbde95e3637facd485d32c08fbac9';q={'__name__':'reviewed'};exec(compile(b,str(p),'exec'),q);R=q['R'];T=q['T'];h=q['h'];v=q['v'];n=q['n'];run=q['run'];write=q['write'];AD=q['AD'];PR=q['PR'];W=R/'validation-6531-time';UP=P('/home/lpsupp/production-6531-upload');save=lambda name,value:write(W/name,value);SHA='65293b3a936dc636d80ebff039afa3a2766e16ef23208073fcad6593740f0a90'
def prepare():
 assert not W.exists() and n['a']['health']()['ready'];assert v['hash'](UP/'package-r4.zip')==SHA;W.mkdir(mode=0o700)
 save('PLAN.json',{'scope':'recording schedule disabled by default, validate only DVR08 and DVR65 after UI authorization','migration':'016_recording_time_profile.sql','recordingConcurrency':1,'globalIsapiConcurrency':2,'queryLimit':64,'deadlineSeconds':45})
 before={'database':v['db'](),'roles':h['role_snapshot'](),'pgIo':h['pg_io_state'](),'foreignNft':v['foreign_nft'](),'deployment':json.loads((R/'deployment.json').read_text()),'backups':{p.name:v['hash'](p) for p in P('/var/backups/la-plata-it-monitor-pilot').glob('*.dump.cms')}};save('BEFORE.json',before);staged=W/'staged';staged.mkdir(mode=0o700)
 with zipfile.ZipFile(UP/'package-r4.zip') as zz:
  assert len(zz.infolist())<2000 and sum(e.file_size for e in zz.infolist())<50000000
  for e in zz.infolist():
   assert not e.is_dir() and not e.filename.startswith('/') and '\\' not in e.filename and '..' not in P(e.filename).parts
   dst=staged/e.filename;dst.parent.mkdir(parents=True,exist_ok=True);dst.write_bytes(zz.read(e));dst.chmod(0o644)
 m=json.loads((staged/'MANIFEST.json').read_text());assert m['stage']=='6.5.31-time-profile'
 for e in m['files']:assert v['hash'](staged/e['file'])==e['sha256']
 ledger=h['pgjson']("SELECT jsonb_agg(jsonb_build_object('name',name,'checksum',checksum) ORDER BY name) FROM schema_migrations",db=h['DB']);assert len(ledger)==15
 for e in ledger:assert v['hash'](staged/'release/database/migrations'/e['name'])==e['checksum']
 save('PACKAGE.json',{'sha256':SHA,'files':len(m['files']),'previousMigrationsUnchanged':15});print(json.dumps({'prepared':True,'files':len(m['files'])}))
def apply():
 assert json.loads((W/'NATIVE.json').read_text())['passed'] and not (W/'APPLIED.json').exists();n['a']['n']['backup']();before=json.loads((W/'BEFORE.json').read_text());before['database']=v['db']();save('BEFORE-APPLY.json',before);rollback=W/'rollback';rollback.mkdir(mode=0o700);rows=[]
 for i,p in enumerate([AD/'host-approval.json',PR/'pilot.json',R/'deployment.json',T/'entry.cjs']):
  st=p.stat();write(rollback/str(i),p.read_bytes());rows.append({'path':str(p),'backup':str(i),'mode':st.st_mode&0o777,'gid':st.st_gid})
 save('ROLLBACK.json',rows);save('CHANGE-START.json',{'at':datetime.datetime.now(datetime.timezone.utc).isoformat(),'noRecordingSchedulesActivatedByMigration':True});n['stop']()
 try:
  id=datetime.datetime.now(datetime.timezone.utc).strftime('%Y%m%dT%H%M%SZ')+'-'+secrets.token_hex(4);release=R/'releases'/id;shutil.copytree(W/'staged/release',release);release.chmod(0o755)
  for p in release.rglob('*'):p.chmod(0o755 if p.is_dir() else 0o644)
  migration=release/'database/migrations/016_recording_time_profile.sql';checksum=v['hash'](migration);ledger=h['pgjson']("SELECT jsonb_agg(jsonb_build_object('name',name,'checksum',checksum) ORDER BY name) FROM schema_migrations",db=h['DB']);assert len(ledger)==15
  for e in ledger:assert v['hash'](release/'database/migrations'/e['name'])==e['checksum']
  sql="BEGIN; SELECT pg_advisory_xact_lock(724103501);\n"+migration.read_text()+"\nINSERT INTO schema_migrations(name,checksum) VALUES('016_recording_time_profile.sql','"+checksum+"');\nCOMMIT;";h['pg'](sql,db=h['DB'],user='lp_monitor_pilot_admin',owner=True)
  h['pg']("GRANT SELECT,INSERT,UPDATE ON device_recording_monitoring,channel_recording_evidence,incident_recording_cursor TO lp_monitor_pilot_runtime; GRANT SELECT,INSERT,UPDATE,DELETE ON channel_recording_expectations TO lp_monitor_pilot_runtime; GRANT SELECT ON device_recording_monitoring,channel_recording_evidence,incident_recording_cursor,channel_recording_expectations TO lp_monitor_pilot_backup;",db=h['DB'],user='lp_monitor_pilot_admin',owner=True)
  assert h['pgjson']('SELECT to_jsonb(count(*)) FROM device_recording_monitoring WHERE enabled',db=h['DB'])==2;save('MIGRATION.json',{'name':migration.name,'sha256':checksum,'database':h['DB'],'enabledRecordingSchedules':2,'previousMigrationsUnchanged':15})
  write(T/'entry.cjs',(W/'staged/tools/entry.cjs').read_bytes(),0o644);old=before['deployment'];oldManifest=json.loads((R/'manifests'/(old['id']+'.json')).read_text());entries={e['file']:e for e in oldManifest['files'] if e['file'].startswith('linux/')};k='linux/production-6518/entry.cjs';entries[k]={'file':k,'sha256':v['hash'](T/'entry.cjs')}
  for e in json.loads((W/'staged/MANIFEST.json').read_text())['files']:
   if e['file'].startswith('release/'):entries[e['file']]=e
  manifest={'id':id,'stage':'6.5.31','files':sorted(entries.values(),key=lambda e:e['file'])};write(R/'manifests'/(id+'.json'),manifest,0o644);d=dict(old);d.update(id=id,stage='6.5.31',baseDeploymentId=old['id'],sourcePackageSha256=SHA,toolingHash=hashlib.sha256('\n'.join(sorted(e['file']+':'+e['sha256'] for e in manifest['files'] if e['file'].startswith('linux/'))).encode()).hexdigest(),schemaHash=hashlib.sha256('\n'.join(sorted(e['file']+':'+e['sha256'] for e in manifest['files'] if e['file'].startswith('release/database/migrations/'))).encode()).hexdigest());write(R/'deployment.json',d);next=R/'current.6531-next';os.symlink('releases/'+id,next);os.replace(next,R/'current');auth,health=n['start']('ETAPA_6.5.31_PERFIL_HORARIO_VALIDADO_IVMS');assert health['ready']
  assert h['role_snapshot']()==before['roles'] and h['pg_io_state']()==before['pgIo'] and v['foreign_nft']()==before['foreignNft'];assert all(v['hash'](P('/var/backups/la-plata-it-monitor-pilot')/name)==sha for name,sha in before['backups'].items());after=v['db']();assert all(after[key]==before['database'][key] for key in ['global','devices','enabledDevices','enabledBranches','credentials']);save('AUTHORIZATION.json',auth);result={'id':id,'health':health,'unit':v['n']['unit'](),'counts':after,'recordingEnablementPreserved':True,'foreignRolesNftAndPostgresIoUnchanged':True};save('APPLIED.json',result);print(json.dumps(result))
 except Exception:n['stop']();save('BLOCKED.json',{'failClosed':True});raise
def rollback():
 assert (W/'ROLLBACK.json').exists();n['stop']();h['pg']('UPDATE device_recording_monitoring SET enabled=false WHERE enabled',db=h['DB'],user='lp_monitor_pilot_admin',owner=True)
 for e in json.loads((W/'ROLLBACK.json').read_text()):
  p=P(e['path']);assert p in [AD/'host-approval.json',PR/'pilot.json',R/'deployment.json',T/'entry.cjs'];write(p,(W/'rollback'/e['backup']).read_bytes(),e['mode'],e['gid'])
 old=json.loads((W/'BEFORE-APPLY.json').read_text())['deployment'];nxt=R/'current.6531-rollback';os.symlink('releases/'+old['id'],nxt);os.replace(nxt,R/'current');auth,health=n['start']('ETAPA_6.5.31_REVERSION_CONTROLADA');assert health['ready'];save('ROLLED-BACK.json',{'health':health,'newSchemaAndHistoryPreserved':True});print(json.dumps({'rolledBack':True,'health':health}))
if __name__=='__main__':{'prepare':prepare,'apply':apply,'rollback':rollback}[sys.argv[1]]()

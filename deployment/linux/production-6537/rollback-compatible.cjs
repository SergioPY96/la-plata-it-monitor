const fs=require('fs');const f='deployment/linux/production-6537/server.py';let s=fs.readFileSync(f,'utf8');const start=s.indexOf('def rollback():');const end=s.indexOf("if __name__=='__main__':",start);if(start<0||end<0)throw Error('Rollback section missing');
s=s.slice(0,start)+`def rollback():
 assert (W/'ROLLBACK.json').exists();m.stop()
 before=json.loads((W/'BEFORE.json').read_text())['deployment'];old_id=before['id']
 assert '/' not in old_id and '..' not in old_id
 if (W/'MIGRATION.json').exists():
  current=json.loads((R/'deployment.json').read_text());old_manifest=json.loads((R/'manifests'/(old_id+'.json')).read_text())
  migration=W/'staged/release/database/migrations/017_dvr_clock_monitoring.sql';entry={'file':'release/database/migrations/'+migration.name,'sha256':m.sha(migration)}
  entries=[*old_manifest['files'],entry];assert len({e['file'] for e in entries})==len(entries)
  new_id=datetime.datetime.now(datetime.timezone.utc).strftime('%Y%m%dT%H%M%SZ')+'-'+secrets.token_hex(4)
  release=R/'releases'/new_id;shutil.copytree(R/'releases'/old_id,release);shutil.copyfile(migration,release/'database/migrations'/migration.name)
  for p in release.rglob('*'):p.chmod(0o755 if p.is_dir() else 0o644)
  release.chmod(0o755);entries.sort(key=lambda e:e['file']);m.write(R/'manifests'/(new_id+'.json'),{'id':new_id,'stage':'6.5.37','files':entries})
  d={**before,'id':new_id,'stage':'6.5.37','previous':current['id'],'baseDeploymentId':old_id,'revision':current.get('revision',0)+1,'rollbackRuntimeTo':old_id,'schemaRetained':17}
  d['schemaHash']=hashlib.sha256('\\n'.join(sorted(e['file']+':'+e['sha256'] for e in entries if e['file'].startswith('release/database/migrations/'))).encode()).hexdigest()
  m.write(R/'deployment.json',d,0o600)
  run(['runuser','-u','postgres','--','psql','-X','--set=ON_ERROR_STOP=1','-d','laplata_monitor_pilot','-c',"UPDATE device_monitoring SET claim_token=NULL,claimed_revision=NULL,lease_until=NULL,claimed_kind='diagnostic' WHERE claimed_kind='clock'"])
 else:
  for e in json.loads((W/'ROLLBACK.json').read_text()):m.write(P(e['path']),(W/'rollback'/e['backup']).read_bytes(),e['mode'],e['gid'])
  new_id=old_id
 link=R/'current.6537-rollback';os.symlink('releases/'+new_id,link);os.replace(link,R/'current')
 run(['node',T/'authorization.cjs','grant','--confirm=AUTHORIZE_PERSISTENT_BACKEND','--reference=ETAPA_6.5.37_REVERSION_CON_ESQUEMA_COMPATIBLE'])
 run(['systemctl','start',N+'.service'],timeout=300);run(['systemctl','start',N+'-backup.timer']);assert m.health_wait()['ready']
 print('Previous runtime restored; schema, histories and backups retained',flush=True)
`+s.slice(end);fs.writeFileSync(f,s);
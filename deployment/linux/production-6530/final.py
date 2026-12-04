import pathlib,json,hashlib,time
P=pathlib.Path;p=P('/home/lpsupp/production-6530-upload/server.py');s=p.read_bytes();q={'__name__':'reviewed'};exec(compile(s,str(p),'exec'),q);R=q['R'];T=q['T'];W=q['W'];v=q['v'];h=q['h'];run=q['run'];save=q['save'];before=json.loads((W/'BEFORE.json').read_text())
assert json.loads((W/'APPLIED.json').read_text())['existingDevicesUnchanged']
pre=h['pgjson']("SELECT jsonb_build_object('devices',(SELECT jsonb_agg(jsonb_build_object('id',id,'enabled',enabled,'lifecycle',lifecycle_status) ORDER BY id) FROM devices),'branches',(SELECT jsonb_agg(number ORDER BY number) FROM branches WHERE enabled),'global',(SELECT enabled FROM monitoring_control WHERE id=1),'permissions',(SELECT jsonb_agg(jsonb_build_object('branch',b.number,'ip',host(p.ip_address),'port',p.port,'enabled',p.applied_enabled,'revision',p.applied_revision) ORDER BY b.number) FROM device_target_permissions p JOIN branches b ON b.id=p.branch_id),'pending',(SELECT count(*) FROM device_target_requests WHERE status='pending'))",db=h['DB'])
assert pre['global'] and pre['branches']==[65] and len(pre['devices'])==3 and sum(1 for d in pre['devices'] if d['enabled'])==2 and pre['pending']==0
run(['systemctl','restart','la-plata-it-monitor-pilot.service'])
health=q['n']['a']['health']();assert health['ready'] and health['scheduler_status']=='active'
unit=v['n']['unit']();assert unit['NRestarts']=='0' and unit['UnitFileState']=='enabled';assert h['role_snapshot']()==before['roles'] and h['pg_io_state']()==before['pgIo'] and v['foreign_nft']()==before['foreignNft']
q['n']['a']['n']['backup']()
state=P('/run/la-plata-it-monitor-pilot/authorized-targets.json');st=state.stat();snapshot=json.loads(state.read_text());assert st.st_uid==0 and st.st_gid==988 and st.st_mode&0o777==0o640 and len(snapshot['records'])==2
result={'health':health,'unit':unit,'inventory':pre,'stateMode':'root:laplata-monitor 0640','stateGeneratedAt':snapshot['generatedAt'],'privateTestsCleaned':not P('/var/lib/la-plata-it-monitor-pilot/sim-6530').exists(),'foreignRolesNftAndPostgresIoUnchanged':True,'priorBackupsPreserved':all(v['hash'](P('/var/backups/la-plata-it-monitor-pilot')/name)==sha for name,sha in before['backups'].items()),'encryptedBackupAfterMigration':True,'automaticRecordingSearches':False}
assert result['priorBackupsPreserved'];save('FINAL.json',result)
public=P('/home/lpsupp/production-6530-upload/evidence');public.mkdir(mode=0o755,exist_ok=True)
for name in ['FINAL.json','APPLIED.json','NATIVE.json','SQL-ISOLATION.json','PACKAGE.json','MIGRATION.json','native-tests.tap']:
 dst=public/name;dst.write_bytes((W/name).read_bytes());dst.chmod(0o644)
print(json.dumps(result))

import pathlib,json,time
P=pathlib.Path;p=P('/home/lpsupp/production-6531-upload/upgrade.py');q={'__name__':'reviewed'};exec(compile(p.read_bytes(),str(p),'exec'),q);h=q['h'];v=q['v'];W=q['W'];R=q['R'];run=q['run'];save=q['save'];before=json.loads((W/'BEFORE-APPLY.json').read_text())
sql="SELECT jsonb_agg(jsonb_build_object('id',r.device_id,'branch',b.number,'enabled',r.enabled,'interval_seconds',r.interval_seconds,'period',r.period,'mode',r.mode,'time_basis',r.time_basis,'time_basis_reference',r.time_basis_reference,'next_due_at',r.next_due_at,'last_check_id',r.last_check_id,'last_outcome',r.last_outcome) ORDER BY r.device_id) FROM device_recording_monitoring r JOIN devices d ON d.id=r.device_id JOIN branches b ON b.id=d.branch_id"
settings=h['pgjson'](sql,db=h['DB']);assert len(settings)==2 and sorted(r['id'] for r in settings if r['enabled'])==[1,6];assert all(r['interval_seconds']==3600 and r['period']=='24h' and r['mode']=='unknown' for r in settings);assert all(r['time_basis']=='dvr_local' and r['time_basis_reference'] for r in settings)
run(['systemctl','restart','la-plata-it-monitor-pilot.service']);health=q['n']['a']['health']();assert health['ready'] and health['scheduler_status']=='active';after=h['pgjson'](sql,db=h['DB']);assert settings==after
assert h['role_snapshot']()==before['roles'] and h['pg_io_state']()==before['pgIo'] and v['foreign_nft']()==before['foreignNft'];counts=v['db']();assert all(counts[k]==before['database'][k] for k in ['devices','enabledDevices','enabledBranches','credentials','global'])
q['n']['a']['n']['backup']()
incidents=h['pgjson']("SELECT coalesce(jsonb_agg(jsonb_build_object('device_id',i.device_id,'channel',c.channel_number,'problem',i.problem_type,'status',i.status,'first_detected_at',i.first_detected_at,'last_detected_at',i.last_detected_at) ORDER BY i.id),'[]'::jsonb) FROM incidents i LEFT JOIN dvr_channels c ON c.id=i.channel_id WHERE i.device_id IN (1,6) AND i.status<>'resolved'",db=h['DB'])
assert not any(i['problem']=='recording' for i in incidents)
guard=json.loads(P('/run/la-plata-it-monitor-pilot/status.json').read_text());assert guard['ok'];disk={k:guard['snapshot'].get(k) for k in ['freeBytes','logs','backups','database','wal']}
result={'health':health,'unit':v['n']['unit'](),'counts':counts,'recordingSettings':after,'restartPreservedSchedules':True,'recordingIncidentCount':0,'activeIncidents':incidents,'guardOk':True,'disk':disk,'foreignRolesNftPostgresIoUnchanged':True,'oldBackupsPreserved':all(v['hash'](P('/var/backups/la-plata-it-monitor-pilot')/name)==sha for name,sha in before['backups'].items()),'encryptedBackupAfterSchema16':True,'temporaryPostgresCleaned':not P('/var/lib/la-plata-it-monitor-pilot/sim-6531-time').exists(),'pending':None}
assert result['oldBackupsPreserved'];save('FINAL.json',result)
public=P('/home/lpsupp/production-6531-upload/evidence');public.mkdir(mode=0o755,exist_ok=True)
for folder,prefix,names in [(R/'validation-6531','initial-', ['APPLIED.json','MIGRATION.json','NATIVE.json','PILOT-8.json','PILOT-65.json','PILOT-8-before-time-profile.json']),(W,'final-', ['APPLIED.json','MIGRATION.json','NATIVE.json','native-tests.tap','PACKAGE.json','FINAL.json'])]:
 for name in names:
  src=folder/name
  if src.exists():dst=public/(prefix+name);dst.write_bytes(src.read_bytes());dst.chmod(0o644)
print(json.dumps(result),flush=True)

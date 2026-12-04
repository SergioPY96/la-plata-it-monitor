"""Lab only. Hash every snapshot row and account for ALL lifecycle audit appends."""
import pathlib,os,socket,json,importlib.util,sys,datetime
sys.dont_write_bytecode=True
from snapshot_preservation import validate_snapshot
assert socket.gethostname()=='monitor-phase11-lab' and os.getuid()==0
pkg=pathlib.Path('/var/lib/la-plata-it-monitor-pilot/staging/backup-stream-r4/cas')
spec=importlib.util.spec_from_file_location('restore',pkg/'restore-proof.py');m=importlib.util.module_from_spec(spec);spec.loader.exec_module(m)
args=['/usr/sbin/runuser','-u','postgres','--','/usr/bin/env','PGOPTIONS='+m.ENV['PGOPTIONS'],'/usr/lib/postgresql/16/bin/psql','-XqAt','-v','ON_ERROR_STOP=1','-d','laplata_monitor_pilot']
def sql(q):return m.run(args,q,timeout=300).stdout.strip()
def audit_max():return int(sql('SELECT coalesce(max(id),0) FROM monitoring_audit'))
def digest_table(schema,table,where=''):
 name=m.quoted(schema)+'.'+m.quoted(table)
 keys=json.loads(sql("SELECT coalesce(json_agg(a.attname ORDER BY k.pos),'[]') FROM pg_index i CROSS JOIN LATERAL unnest(i.indkey) WITH ORDINALITY k(attnum,pos) JOIN pg_attribute a ON a.attrelid=i.indrelid AND a.attnum=k.attnum WHERE i.indisprimary AND i.indrelid=to_regclass('"+name+"')"))
 order=','.join('t.'+m.quoted(k) for k in keys) if keys else 'to_jsonb(t)::text COLLATE "C"'
 fp=m.cursor_digest(args,'SELECT to_jsonb(t)::text FROM '+name+' t '+where+' ORDER BY '+order,timeout=1800)
 assert fp['rows']==int(sql('SELECT count(*) FROM '+name+' t '+where))
 return {k:fp[k] for k in ['rows','bytes','sha256']}
def write(p,v):
 fd=os.open(p,os.O_WRONLY|os.O_CREAT|os.O_EXCL,0o600)
 with os.fdopen(fd,'w') as f:json.dump(v,f,indent=2)
target=pathlib.Path(sys.argv[1]);assert target.parent==pathlib.Path('/var/lib/la-plata-it-monitor-pilot/backup-stream-rehearsal')
start_max=audit_max();tables=json.loads(sql("SELECT json_agg(json_build_array(schemaname,tablename) ORDER BY schemaname,tablename) FROM pg_tables WHERE schemaname='public'"))
result={schema+'.'+table:digest_table(schema,table) for schema,table in tables}
assert audit_max()==start_max,'audit_changed_during_reference_read'
if target.name in ['SOURCE-BEFORE.json','SOURCE-PRE-STATIC.json']:
 bounds={'auditMaxId':start_max,'auditRows':result['public.monitoring_audit']['rows'],'at':datetime.datetime.now(datetime.timezone.utc).isoformat(),'scope':'complete_snapshot_reference'}
 write(target.parent/(target.stem+'-BOUNDS.json'),bounds)
elif target.name in ['SOURCE-AFTER.json','SOURCE-CLI-AFTER.json','SOURCE-POSTBOOT.json']:
 baseline=json.loads((target.parent/'SOURCE-BEFORE.json').read_text());bounds=json.loads((target.parent/'SOURCE-BEFORE-BOUNDS.json').read_text());end=int(bounds['auditMaxId']);assert end<=start_max
 write(target.parent/(target.stem+'-FULL.json'),result)
 prefix=digest_table('public','monitoring_audit','WHERE t.id<='+str(end))
 append_hash=digest_table('public','monitoring_audit','WHERE t.id>'+str(end))
 appended=json.loads(sql("SELECT json_build_object('rows',count(*),'actions',coalesce(json_agg(DISTINCT action),'[]'),'only_lifecycle',coalesce(bool_and(action IN ('runtime_stop','runtime_restart','runtime_restore') AND branch_id IS NULL AND device_id IS NULL AND interval_seconds IS NULL),true)) FROM monitoring_audit WHERE id>"+str(end)))
 assert appended['rows']==append_hash['rows'],'audit_rows_omitted'
 assert audit_max()==start_max,'audit_changed_during_append_read'
 result=validate_snapshot(baseline,result,prefix,append_hash,appended['only_lifecycle'])
 write(target.parent/(target.stem+'-SCOPE.json'),{'allSnapshotRowsPreserved':True,'allCurrentRowsAlsoHashed':True,'snapshotAuditMaxId':end,'currentAuditMaxId':start_max,'appendedAudit':appended,'appendedAuditFingerprint':append_hash,'projection':'all original snapshot rows; lifecycle audit appends counted and fully hashed separately','sampling':False,'rowLimit':None})
if target.name=='SOURCE-AFTER.json':
 resources=json.loads((target.parent/'RESOURCE-METRICS.json').read_text())['units'];backup=resources['la-plata-it-monitor-pilot-backup.service'];assert backup['samples']>0 and int(backup['memoryMax'])==192*1024**2
 assert len([k for k in resources if '-decode-snapshot_' in k])==2
 for row in resources.values():assert row['oomKillObserved']==0 and row['oomObserved']==0
 proof=target.parent/'RESOURCE-VERIFIED.json';proof.write_text(json.dumps({'verified':True,'noOOM':True,'resources':resources},indent=2));os.chmod(proof,0o600)
write(target,result)
print(json.dumps({'tables':len(result),'checks':result['public.checks']['rows'],'allSnapshotRows':True,'rowLimit':None,'sampling':False}))

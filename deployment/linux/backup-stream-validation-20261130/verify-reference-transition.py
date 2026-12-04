"""Lab only: all original rows retained across the static tooling maintenance."""
import pathlib,json,sys,socket,os
sys.dont_write_bytecode=True
assert socket.gethostname()=='monitor-phase11-lab' and os.getuid()==0
sys.path.insert(0,'/home/lab/backup-stream-tests')
from snapshot_preservation import validate_snapshot
source=pathlib.Path('/home/lab/backup-stream-tests/source-proof.py').read_text();parts=source.split('target=pathlib.Path(sys.argv[1])');assert len(parts)==2
ns={};exec(compile(parts[0],'lab_snapshot_functions','exec'),ns)
r=pathlib.Path('/var/lib/la-plata-it-monitor-pilot/backup-stream-rehearsal');old=json.loads((r/'SOURCE-PRE-STATIC.json').read_text());current=json.loads((r/'SOURCE-BEFORE.json').read_text());bounds=json.loads((r/'SOURCE-BEFORE-BOUNDS.json').read_text())
pre_bounds=r/'SOURCE-PRE-STATIC-BOUNDS.json';candidate=int(json.loads(pre_bounds.read_text())['auditMaxId']) if pre_bounds.exists() else int(old['public.monitoring_audit']['rows']);end=int(bounds['auditMaxId']);assert ns['audit_max']()==end
prefix=ns['digest_table']('public','monitoring_audit','WHERE t.id<='+str(candidate));append=ns['digest_table']('public','monitoring_audit','WHERE t.id>'+str(candidate)+' AND t.id<='+str(end))
meta=json.loads(ns['sql']("SELECT json_build_object('actions',json_agg(DISTINCT action),'only_lifecycle',bool_and(action IN('runtime_stop','runtime_restart','runtime_restore') AND branch_id IS NULL AND device_id IS NULL AND interval_seconds IS NULL)) FROM monitoring_audit WHERE id>"+str(candidate)+' AND id<='+str(end)))
assert validate_snapshot(old,current,prefix,append,meta['only_lifecycle'])==old
result={'allPreexistingRowsPreserved':True,'allSnapshotTablesFullyHashed':True,'tables':len(old),'checks':old['public.checks']['rows'],'preStaticAuditRows':old['public.monitoring_audit']['rows'],'snapshotAuditRows':current['public.monitoring_audit']['rows'],'auditAppends':append,'actions':meta['actions'],'reference':'quiescent isolated source after maintenance; compared in full against restored backup','sampling':False,'rowLimit':None}
ns['write'](r/'REFERENCE-CORRECTION.json',result);print(json.dumps(result))

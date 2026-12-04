"""Lab only: hashes every row; no row data, credentials or plaintext dump emitted."""
import pathlib,os,socket,json,importlib.util,sys
sys.dont_write_bytecode=True
assert socket.gethostname()=='monitor-phase11-lab' and os.getuid()==0
pkg=pathlib.Path('/var/lib/la-plata-it-monitor-pilot/staging/backup-stream-r4/cas')
spec=importlib.util.spec_from_file_location('restore',pkg/'restore-proof.py');m=importlib.util.module_from_spec(spec);spec.loader.exec_module(m)
args=['/usr/sbin/runuser','-u','postgres','--','/usr/bin/env','PGOPTIONS='+m.ENV['PGOPTIONS'],'/usr/lib/postgresql/16/bin/psql','-XqAt','-v','ON_ERROR_STOP=1','-d','laplata_monitor_pilot']
def sql(q):return m.run(args,q,timeout=300).stdout.strip()
tables=json.loads(sql("SELECT json_agg(json_build_array(schemaname,tablename) ORDER BY schemaname,tablename) FROM pg_tables WHERE schemaname='public'"));result={}
for schema,table in tables:
 name=m.quoted(schema)+'.'+m.quoted(table)
 keys=json.loads(sql("SELECT coalesce(json_agg(a.attname ORDER BY k.pos),'[]') FROM pg_index i CROSS JOIN LATERAL unnest(i.indkey) WITH ORDINALITY k(attnum,pos) JOIN pg_attribute a ON a.attrelid=i.indrelid AND a.attnum=k.attnum WHERE i.indisprimary AND i.indrelid=to_regclass('"+name+"')"))
 order=','.join('t.'+m.quoted(k) for k in keys) if keys else 'to_jsonb(t)::text COLLATE "C"'
 fp=m.cursor_digest(args,'SELECT to_jsonb(t)::text FROM '+name+' t ORDER BY '+order,timeout=1800)
 assert fp['rows']==int(sql('SELECT count(*) FROM '+name))
 result[schema+'.'+table]={k:fp[k] for k in ['rows','bytes','sha256']}
target=pathlib.Path(__import__('sys').argv[1]);assert target.parent==pathlib.Path('/var/lib/la-plata-it-monitor-pilot/backup-stream-rehearsal')
if target.name=='SOURCE-AFTER.json':
 resources=json.loads((target.parent/'RESOURCE-METRICS.json').read_text())['units']
 backup=resources['la-plata-it-monitor-pilot-backup.service'];assert backup['samples']>0 and int(backup['memoryMax'])==192*1024**2
 assert len([k for k in resources if '-decode-snapshot_' in k])==2
 for row in resources.values():assert row['oomKillObserved']==0 and row['oomObserved']==0
 proof=target.parent/'RESOURCE-VERIFIED.json';proof.write_text(json.dumps({'verified':True,'noOOM':True,'resources':resources},indent=2));os.chmod(proof,0o600)
fd=os.open(target,os.O_WRONLY|os.O_CREAT|os.O_EXCL,0o600)
with os.fdopen(fd,'w') as f:json.dump(result,f,indent=2)
print(json.dumps({'tables':len(result),'checks':result['public.checks']['rows'],'allRows':True,'rowLimit':None,'sampling':False}))

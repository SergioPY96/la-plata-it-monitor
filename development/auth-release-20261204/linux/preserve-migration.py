"""Isolated test hook: compare every pre-existing row with its original columns."""
import pathlib,os,socket,sys,json,importlib.util,hashlib
assert os.getuid()==0 and socket.gethostname()=='monitor-phase11-lab'
assert pathlib.Path('/sys/class/dmi/id/sys_vendor').read_text().strip()=='QEMU'
sys.dont_write_bytecode=True
spec=importlib.util.spec_from_file_location('bounded_restore','/var/lib/la-plata-it-monitor-pilot/staging/backup-stream-r4/cas/restore-proof.py')
m=importlib.util.module_from_spec(spec);spec.loader.exec_module(m)
args=['/usr/sbin/runuser','-u','postgres','--','/usr/bin/env','PGOPTIONS='+m.ENV['PGOPTIONS'],'/usr/lib/postgresql/16/bin/psql','-XqAt','-v','ON_ERROR_STOP=1','-d','laplata_monitor_pilot']
work=pathlib.Path('/var/lib/la-plata-it-monitor-pilot/auth-release-rehearsal')
assert sys.argv[1:] in (['before'],['after'])
def sql(q):return m.run(args,q,timeout=300).stdout.strip()
def write(name,v):
 fd=os.open(work/name,os.O_CREAT|os.O_EXCL|os.O_WRONLY,0o600)
 with os.fdopen(fd,'w') as f:json.dump(v,f,indent=2)
if sys.argv[1]=='before':
 tables=json.loads(sql("SELECT json_agg(json_build_object('schema',n.nspname,'table',c.relname,'columns',(SELECT json_agg(a.attname ORDER BY a.attnum) FROM pg_attribute a WHERE a.attrelid=c.oid AND a.attnum>0 AND NOT a.attisdropped),'keys',coalesce((SELECT json_agg(a.attname ORDER BY k.pos) FROM pg_index i CROSS JOIN LATERAL unnest(i.indkey) WITH ORDINALITY k(attnum,pos) JOIN pg_attribute a ON a.attrelid=i.indrelid AND a.attnum=k.attnum WHERE i.indisprimary AND i.indrelid=c.oid),'[]'))) FROM pg_class c JOIN pg_namespace n ON n.oid=c.relnamespace WHERE n.nspname='public' AND c.relkind='r'"))
else:tables=json.loads((work/'MIGRATION-DATA-BEFORE.json').read_text())['tables']
result={}
for t in tables:
 name=m.quoted(t['schema'])+'.'+m.quoted(t['table']);cols=','.join(m.quoted(c) for c in t['columns'])
 order=','.join('t.'+m.quoted(c) for c in t['keys']) if t['keys'] else 'to_jsonb(t)::text COLLATE "C"'
 where=" WHERE name<>'021_persistent_support_auth.sql'" if t['table']=='schema_migrations' else ''
 q='SELECT to_jsonb(t)::text FROM (SELECT '+cols+' FROM '+name+where+') t ORDER BY '+order
 row=m.cursor_digest(args,q,timeout=1800)
 result[name]={k:row[k] for k in ('rows','bytes','sha256')}
if sys.argv[1]=='before':write('MIGRATION-DATA-BEFORE.json',{'tables':tables,'fingerprints':result,'sampling':False,'rowLimit':None})
else:
 expected=json.loads((work/'MIGRATION-DATA-BEFORE.json').read_text())['fingerprints']
 assert result==expected,'existing_row_content_changed'
 write('MIGRATION-DATA-VERIFIED.json',{'verified':True,'allExistingRowsAndColumns':True,'tables':len(result),'rows':sum(v['rows'] for v in result.values()),'sampling':False,'rowLimit':None,'permittedAdditions':'new monitor_auth schema, additive target columns and ledger 021','fingerprints':result})
print(json.dumps({'verified':sys.argv[1]=='after','tables':len(result),'rows':sum(v['rows'] for v in result.values()),'sampling':False}))

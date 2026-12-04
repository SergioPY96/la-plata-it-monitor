"""Read-only progress metadata from this operation's isolated cluster only."""
import pathlib,json,subprocess,datetime
P=pathlib.Path;W=P('/var/lib/la-plata-it-monitor-pilot/backup-stream-production-20261130')
metrics=json.loads((W/'RESOURCE-METRICS.json').read_text())
tags=[n.removeprefix('laplata-019020-restore-').removesuffix('.service') for n in metrics['units'] if n.startswith('laplata-019020-restore-') and len(n)==len('laplata-019020-restore-')+12+len('.service')]
assert len(tags)==1 and all(c in '0123456789abcdef' for c in tags[0])
base=P('/var/lib/la-plata-it-monitor-pilot')/('restore-019020-batched-'+tags[0]);assert not base.is_symlink()
sql="""BEGIN READ ONLY;SET LOCAL statement_timeout='5s';
SELECT json_build_object('data_directory',current_setting('data_directory'),'tcp',current_setting('listen_addresses'),
'activity',(SELECT json_agg(x) FROM(SELECT datname,state,wait_event_type,wait_event,backend_type FROM pg_stat_activity WHERE pid<>pg_backend_pid())x),
'indexDefinitions',(SELECT json_agg(left(query,600)) FROM pg_stat_activity WHERE pid<>pg_backend_pid() AND query ~ '^CREATE (UNIQUE )?INDEX '),
'copy',(SELECT json_agg(x) FROM(SELECT datname,relid::regclass::text relation,command,type,bytes_processed,bytes_total,tuples_processed FROM pg_stat_progress_copy)x),
'index',(SELECT json_agg(x) FROM(SELECT datname,relid::regclass::text relation,index_relid,command,phase,blocks_done,blocks_total,tuples_done,tuples_total FROM pg_stat_progress_create_index)x));ROLLBACK;"""
args=['/usr/lib/postgresql/16/bin/psql','-XwqAt','-v','ON_ERROR_STOP=1','-h',str(base/'socket'),'-p','55429','-U','lp_restore_6542','-d','snapshot_reference']
r=subprocess.run(args,input=sql,capture_output=True,text=True,timeout=15,env={'PATH':'/usr/bin:/bin','LANG':'C.UTF-8'})
assert r.returncode==0,'isolated_progress_query_failed'
row=json.loads(r.stdout);assert row['data_directory']==str(base/'data') and row['tcp']==''
row['at']=datetime.datetime.now(datetime.timezone.utc).isoformat();row['memAvailableKiB']=int(next(l for l in P('/proc/meminfo').read_text().splitlines() if l.startswith('MemAvailable:')).split()[1]);row['load']=P('/proc/loadavg').read_text().strip()
print(json.dumps(row))

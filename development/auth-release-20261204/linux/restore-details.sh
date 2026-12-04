set -euo pipefail
test "$(hostname)" = monitor-phase11-lab
test "$(cat /sys/class/dmi/id/sys_vendor)" = QEMU
sudo python3 <<'PY'
import pathlib,subprocess,json
base=pathlib.Path('/var/lib/la-plata-it-monitor-pilot/restore-019020-batched-00a5eb7e0c90')
args=['/usr/lib/postgresql/16/bin/psql','-XAt','-h',str(base/'socket'),'-p','55429','-U','lp_restore_6542','-d','snapshot_reference','-c']
for label,q in [('activities',"SELECT coalesce(json_agg(json_build_object('phase',CASE WHEN query~*'^ALTER TABLE' THEN 'constraint' WHEN query~*'^CREATE.*INDEX' THEN 'index' WHEN query~*'^COPY' THEN 'copy' WHEN query~*'^FETCH' THEN 'fetch' WHEN query~*'^SELECT' THEN 'select' ELSE 'other' END,'state',state,'wait',wait_event,'seconds',extract(epoch from now()-query_start)::int,'blockers',cardinality(pg_blocking_pids(pid)))),'[]') FROM pg_stat_activity WHERE datname='snapshot_reference' AND pid<>pg_backend_pid()"),('copy',"SELECT coalesce(json_agg(json_build_object('table',relid::regclass::text,'command',command,'bytes_processed',bytes_processed,'bytes_total',bytes_total,'tuples_processed',tuples_processed)),'[]') FROM pg_stat_progress_copy"),('indexes',"SELECT coalesce(json_agg(json_build_object('phase',phase,'blocks_done',blocks_done,'blocks_total',blocks_total,'tuples_done',tuples_done,'tuples_total',tuples_total)),'[]') FROM pg_stat_progress_create_index"),('sizes',"SELECT json_build_object('database_bytes',pg_database_size(current_database()),'tables',(SELECT count(*) FROM pg_tables WHERE schemaname='public'))")]:
 r=subprocess.run(args+[q],text=True,capture_output=True,timeout=15)
 print(json.dumps({label:json.loads(r.stdout) if r.returncode==0 else 'unavailable'}))
PY

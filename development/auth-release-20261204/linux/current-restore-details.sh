set -euo pipefail
test "$(hostname)" = monitor-phase11-lab
test "$(cat /sys/class/dmi/id/sys_vendor)" = QEMU
sudo python3 <<'PY'
import pathlib, subprocess, json
for base in pathlib.Path('/var/lib/la-plata-it-monitor-pilot').glob('restore-019020-batched-*'):
    if not (base/'socket'/'.s.PGSQL.55429').exists():
        continue
    args=['/usr/lib/postgresql/16/bin/psql','-XAt','-h',str(base/'socket'),'-p','55429','-U','lp_restore_6542','-d','postgres','-c']
    q="SELECT coalesce(json_agg(json_build_object('database',datname,'phase',CASE WHEN query~*'^ALTER TABLE' THEN 'constraint' WHEN query~*'^CREATE.*INDEX' THEN 'index' WHEN query~*'^COPY' THEN 'copy' WHEN query~*'^FETCH' THEN 'fetch' WHEN query~*'^SELECT' THEN 'select' ELSE 'other' END,'state',state,'wait',wait_event,'seconds',extract(epoch from now()-query_start)::int,'blockers',cardinality(pg_blocking_pids(pid)))),'[]') FROM pg_stat_activity WHERE datname IN ('snapshot_reference','snapshot_restored')"
    r=subprocess.run(args+[q],text=True,capture_output=True,timeout=15)
    print(json.dumps({'cluster':base.name,'activities':json.loads(r.stdout) if r.returncode==0 else 'unavailable'}))
    q="SELECT coalesce(json_agg(json_build_object('command',command,'bytes_processed',bytes_processed,'bytes_total',bytes_total,'tuples_processed',tuples_processed)),'[]') FROM pg_stat_progress_copy"
    r=subprocess.run(args+[q],text=True,capture_output=True,timeout=15)
    print(json.dumps({'copy':json.loads(r.stdout) if r.returncode==0 else 'unavailable'}))
PY

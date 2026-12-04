set -eu
test "$(hostname)" = monitor-phase11-lab
sudo python3 <<'PY'
import pathlib,subprocess,json
r=pathlib.Path('/var/lib/la-plata-it-monitor-pilot')
for d in r.glob('restore-019020-batched-*'):
 if (d/'data/postmaster.pid').exists():
  cmd=['/usr/lib/postgresql/16/bin/psql','-XqAt','-h',str(d/'socket'),'-p','55429','-U','lp_restore_6542','-d','postgres','-c',"SELECT json_build_object('state',state,'wait_type',wait_event_type,'wait',wait_event,'query_kind',left(query,90)) FROM pg_stat_activity WHERE pid<>pg_backend_pid() AND datname IN('snapshot_reference','snapshot_restored')"]
  p=subprocess.run(cmd,capture_output=True,text=True,timeout=8);print(p.stdout.strip())
  cmd[-1]="SELECT json_build_object('history_rows_copied',p.tuples_processed,'bytes_received',p.bytes_processed) FROM pg_stat_progress_copy p JOIN pg_stat_activity a ON a.pid=p.pid WHERE a.query LIKE 'COPY public.checks (%'"
  p=subprocess.run(cmd,capture_output=True,text=True,timeout=8);print(p.stdout.strip())
PY

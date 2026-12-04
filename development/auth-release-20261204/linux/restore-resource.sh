set -euo pipefail
test "$(hostname)" = monitor-phase11-lab
test "$(cat /sys/class/dmi/id/sys_vendor)" = QEMU
sudo systemctl list-units --all --no-pager 'laplata-019020-restore-*'
sudo python3 <<'PY'
import pathlib,subprocess,json
for base in pathlib.Path('/var/lib/la-plata-it-monitor-pilot').glob('restore-019020-batched-*'):
 sock=base/'socket'
 if not (base/'data'/'postmaster.pid').exists():continue
 q="SELECT coalesce(json_agg(json_build_object('state',state,'wait',wait_event_type,'event',wait_event,'age_seconds',extract(epoch from now()-query_start)::int)),'[]') FROM pg_stat_activity WHERE datname='snapshot_reference'"
 r=subprocess.run(['/usr/lib/postgresql/16/bin/psql','-XAt','-h',str(sock),'-p','55429','-U','lp_restore_6542','-d','postgres','-c',q],capture_output=True,text=True,timeout=10)
 print(json.dumps({'isolated_cluster':base.name,'activities':json.loads(r.stdout) if r.returncode==0 else 'unavailable'}))
PY

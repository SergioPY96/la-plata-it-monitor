set -euo pipefail
test "$(hostname)" = monitor-phase11-lab
test "$(cat /sys/class/dmi/id/sys_vendor)" = QEMU
run=$(mktemp -d /var/tmp/auth-maintenance-lab-XXXXXXXX)
sudo chown postgres:postgres "$run"
sudo chmod 700 "$run"
pg=/usr/lib/postgresql/16/bin
sudo -u postgres "$pg/initdb" -D "$run/pg" -U auth_lab -A trust --encoding=UTF8 --locale=C >/dev/null
finish(){ sudo -u postgres "$pg/pg_ctl" -D "$run/pg" -w -m fast stop >/dev/null; }
sudo -u postgres "$pg/pg_ctl" -D "$run/pg" -l "$run/pg.log" -o '-h 127.0.0.1 -p 25465 -c max_connections=8 -c shared_buffers=16MB' -w start >/dev/null
trap finish EXIT
sudo -u postgres "$pg/psql" -h 127.0.0.1 -p 25465 -U auth_lab -d postgres -v ON_ERROR_STOP=1 -c 'CREATE DATABASE maintenance_lab' >/dev/null
sudo env AUTH_MAINTENANCE_PORT=25465 AUTH_MAINTENANCE_DIR="$run" node /home/lab/auth-release-input/development/auth-release-20261204/linux/maintenance-test.mjs

set -euo pipefail
test "$(hostname)" = monitor-phase11-lab
test "$(cat /sys/class/dmi/id/sys_vendor)" = QEMU
run=$(mktemp -d /var/tmp/laplata-membership-XXXXXXXX)
sudo chown postgres:postgres "$run"
sudo -u postgres /usr/lib/postgresql/16/bin/initdb -D "$run/pg" -U auth_lab -A trust --encoding=UTF8 --locale=C >/dev/null
started=0
finish(){ if test "$started" = 1; then sudo -u postgres /usr/lib/postgresql/16/bin/pg_ctl -D "$run/pg" -w -m fast stop >/dev/null; fi; }
trap finish EXIT
sudo -u postgres /usr/lib/postgresql/16/bin/pg_ctl -D "$run/pg" -l "$run/log" -o "-h '' -k $run -p 25475 -c shared_buffers=16MB -c max_connections=8" -w start >/dev/null
started=1
sudo -u postgres /usr/lib/postgresql/16/bin/psql -h "$run" -p 25475 -U auth_lab -d postgres -v ON_ERROR_STOP=1 -c 'CREATE DATABASE auth_membership_lab' >/dev/null
sudo env AUTH_TEST_SOCKET="$run" node /home/lab/auth-release-input/development/auth-release-20261204/linux/membership-test.mjs

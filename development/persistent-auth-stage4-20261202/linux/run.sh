#!/bin/bash
set -euo pipefail
test "$(hostname)" = monitor-phase11-lab
. /etc/os-release
test "$ID" = ubuntu && test "$VERSION_ID" = 24.04
test "$(systemd-detect-virt)" = qemu
test "$(node -p 'process.versions.node.split(`.`)[0]')" = 24
test "$(/usr/lib/postgresql/16/bin/postgres --version | cut -d' ' -f3 | cut -d. -f1)" = 16
src=/home/lab/auth4-src-20261202
test -f "$src/development/persistent-auth-stage4-20261202/linux/auth.test.cjs"
run=$(mktemp -d /var/tmp/laplata-auth4-XXXXXXXX)
case "$run" in /var/tmp/laplata-auth4-????????) ;; *) exit 20 ;; esac
pg=/usr/lib/postgresql/16/bin
sudo chown postgres:postgres "$run"
sudo chmod 700 "$run"
sudo -u postgres "$pg/initdb" -D "$run/pg" -U auth_lab -A trust --encoding=UTF8 --locale=C > /dev/null
started=0
finish(){ if test "$started" = 1; then sudo -u postgres "$pg/pg_ctl" -D "$run/pg" -w -m fast stop > /dev/null; fi; }
trap finish EXIT
sudo -u postgres "$pg/pg_ctl" -D "$run/pg" -l "$run/postgresql.log" -o '-h 127.0.0.1 -p 25464 -c max_connections=12 -c shared_buffers=16MB' -w start > /dev/null
started=1
sudo -u postgres "$pg/psql" -h 127.0.0.1 -p 25464 -U auth_lab -d postgres -v ON_ERROR_STOP=1 -c 'CREATE DATABASE laplata_auth_modules' > /dev/null
# Only fictitious lab TLS material. No trust-store or operational certificate changes.
sudo chmod 750 "$run"
sudo chgrp "$(id -gn)" "$run"
sudo install -d -o "$(id -un)" -g "$(id -gn)" -m 700 "$run/results"
openssl req -x509 -newkey rsa:2048 -nodes -days 1 -subj /CN=LaPlataStage4Lab -addext subjectAltName=IP:127.0.0.1 -keyout "$run/results/key.pem" -out "$run/results/cert.pem" 2>/dev/null
sudo cp "$run/results/key.pem" "$run/key.pem"
sudo cp "$run/results/cert.pem" "$run/cert.pem"
sudo chown "$(id -un):$(id -gn)" "$run/key.pem" "$run/cert.pem"
sudo chmod 600 "$run/key.pem" "$run/cert.pem"
sudo chown "$(id -un):postgres" "$run"
cd "$src"
set +e
AUTH4_RUN="$run" AUTH4_PORT=25464 node --test development/persistent-auth-stage4-20261202/linux/auth.test.cjs > "$run/results/TESTS.log" 2>&1
status=$?
set -e
finish
started=0
if test -f "$run/RESULTADO.json"; then cp "$run/RESULTADO.json" "$src/development/persistent-auth-stage4-20261202/LINUX-METRICS.json"; fi
cp "$run/results/TESTS.log" "$src/development/persistent-auth-stage4-20261202/LINUX.log"
printf '{"exitCode":%s,"clusterStopped":true,"run":"%s","productionContact":false}\n' "$status" "$run" > "$src/development/persistent-auth-stage4-20261202/LINUX-EXIT.json"
printf 'AUTH4_LINUX_EXIT=%s\n' "$status"
tail -n 14 "$run/results/TESTS.log"
exit "$status"

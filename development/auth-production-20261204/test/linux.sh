#!/bin/bash
set -euo pipefail
test "$(hostname)" = monitor-phase11-lab
test "$(systemd-detect-virt)" = qemu
. /etc/os-release
test "$ID" = ubuntu && test "$VERSION_ID" = 24.04
test "$(node -p 'process.versions.node.split(`.`)[0]')" = 24
src=/home/lab/authprod-src-20261204
stage=$src/development/auth-production-20261204
pg=/usr/lib/postgresql/16/bin
test "$($pg/postgres --version | cut -d' ' -f3 | cut -d. -f1)" = 16
run=$(mktemp -d /var/tmp/laplata-auth-production-XXXXXXXX)
sudo chown postgres:postgres "$run"
sudo chmod 700 "$run"
sudo -u postgres "$pg/initdb" -D "$run/pg" -U auth_lab -A trust --encoding=UTF8 --locale=C >/dev/null
started=0
finish(){ if test "$started" = 1; then sudo -u postgres "$pg/pg_ctl" -D "$run/pg" -w -m fast stop >/dev/null; fi; }
trap finish EXIT
sudo -u postgres "$pg/pg_ctl" -D "$run/pg" -l "$run/pg.log" -o '-h 127.0.0.1 -p 25464 -c max_connections=12 -c shared_buffers=16MB' -w start >/dev/null
started=1
sudo -u postgres "$pg/psql" -h 127.0.0.1 -p 25464 -U auth_lab -d postgres -v ON_ERROR_STOP=1 -c 'CREATE DATABASE laplata_auth_candidate' >/dev/null
sudo chown "$(id -un):postgres" "$run"
sudo chmod 750 "$run"
for name in recipient tls; do
 openssl req -x509 -newkey rsa:2048 -nodes -days 1 -subj /CN=AuthCandidateLinuxLab -addext subjectAltName=IP:127.0.0.1 -keyout "$run/$name.key" -out "$run/$name.pem" 2>/dev/null
 chmod 600 "$run/$name.key"
done
cp "$run/tls.key" "$run/tls-key.pem"
cp "$run/tls.pem" "$run/tls-cert.pem"
cd "$src"
set +e
AUTH_CANDIDATE_DIR="$run" AUTH_CANDIDATE_PORT=25464 node --test "$stage/test/validation.test.mjs" >"$run/TESTS.log" 2>&1
status=$?
set -e
finish
started=0
# Explicit generated fixture keys only; preserve logs, ciphertext and the stopped cluster.
rm -- "$run/recipient.key" "$run/tls.key" "$run/tls-key.pem"
cp "$run/TESTS.log" "$stage/LINUX.log"
printf '{"exitCode":%s,"clusterStopped":true,"privateLabKeysRemoved":true,"postgresql":"16.15","node":"%s","run":"%s","productionContact":false,"guardianValidated":false}\n' "$status" "$(node --version)" "$run" >"$stage/LINUX-RESULT.json"
tail -n 18 "$run/TESTS.log"
exit "$status"

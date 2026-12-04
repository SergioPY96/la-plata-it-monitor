set -eu
test "$(hostname)" = monitor-phase11-lab
test -f /home/lab/setup-complete
cd /home/lab
if test ! -d /home/lab/project-v2; then
  tar --no-same-owner --no-same-permissions -xzf project-v2.tar.gz
fi
mkdir -p /home/lab/.npm
cp -a /home/lab/project-v2/lab-npm-cache/_cacache /home/lab/.npm/
cd project-v2
mkdir -p /home/lab/results
{
  cat /etc/os-release
  node --version
  /usr/lib/postgresql/16/bin/postgres --version
  systemd --version | head -1
  printf 'EMULATED=YES; PRODUCTION_HOST_ACCESSED=NO\n'
} > /home/lab/results/ENVIRONMENT.txt
# Every test process and its PostgreSQL children get loopback only. QEMU also
# denies external networking; package setup used a public-only host proxy.
sudo -n systemd-run --quiet --wait --pipe --collect --unit=laplata-phase11-functional \
  --uid=lab --gid=lab --working-directory=/home/lab/project-v2 \
  -p PrivateNetwork=yes -p MemoryMax=2G -p TasksMax=256 \
  --setenv=PHASE11_RESULTS_DIR=/home/lab/results --setenv=TEST_PHASE11_EMULATED=1 \
  /usr/local/bin/node backend/scripts/test-monitoring-phase1.cjs \
  monitoring-phase11.integration.test.js monitoring-phase1.integration.test.js \
  clock.integration.test.js monitoring.integration.test.js monitoring-persistence.integration.test.js \
  monitoring-65.integration.test.js incidents.integration.test.js automatic-recordings.integration.test.js \
  managed-connectivity.integration.test.js managed-icmp.integration.test.js isapi-cache.integration.test.js \
  diagnostics.integration.test.js recordings.integration.test.js alerts.integration.test.js \
  admin-authorizations.integration.test.js dashboard.integration.test.js dvr-inventory.integration.test.js \
  dvr-offline.integration.test.js dvr-overview.integration.test.js \
  > /home/lab/results/INTEGRATION-UBUNTU.log 2>&1
sudo -n systemd-run --quiet --wait --pipe --collect --unit=laplata-phase11-unit \
  --uid=lab --gid=lab --working-directory=/home/lab/project-v2 \
  -p PrivateNetwork=yes -p MemoryMax=2G -p TasksMax=256 \
  /opt/node/bin/npm test > /home/lab/results/BACKEND-UBUNTU.log 2>&1
printf 'NATIVE_FUNCTIONAL_COMPLETE\n'

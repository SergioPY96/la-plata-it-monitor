set -eu
test "$(hostname)" = monitor-phase11-lab
cd /home/lab/project-v2
# Run alone: do not mix representative metrics with the functional/unit suites.
while test -f /home/lab/results/PHASE11-FUNCTIONAL-RUNNING || test -f /home/lab/results/PHASE11-SUPPLEMENT-RUNNING || sudo -n systemctl is-active --quiet laplata-phase11-functional || sudo -n systemctl is-active --quiet laplata-phase11-migration || sudo -n systemctl is-active --quiet laplata-phase11-unit || sudo -n systemctl is-active --quiet laplata-phase11-critical || sudo -n systemctl is-active --quiet laplata-phase11-supplement; do sleep 3; done
test -f /home/lab/results/BACKEND-UBUNTU.log
grep -q '^# fail 0' /home/lab/results/BACKEND-UBUNTU.log
if node -e "process.exit(require('./backend/scripts/build-monitoring-phase11.cjs').VERSION.endsWith('-r3')?0:1)"; then
  grep -q '^# fail 0' /home/lab/results/BACKEND-UBUNTU-R3-CRITICAL.log
  grep -q '^# fail 0' /home/lab/results/SUPPLEMENT-UBUNTU.log
fi
sudo -n systemd-run --quiet --wait --pipe --collect --unit=laplata-phase11-load \
  --uid=lab --gid=lab --working-directory=/home/lab/project-v2 \
  -p PrivateNetwork=yes -p MemoryMax=2G -p TasksMax=256 \
  --setenv=PHASE11_RESULTS_DIR=/home/lab/results --setenv=TEST_PHASE11_LOAD=1 \
  /usr/local/bin/node backend/scripts/test-monitoring-phase1.cjs monitoring-phase11-load.integration.test.js \
  > /home/lab/results/LOAD-UBUNTU.log 2>&1
printf 'NATIVE_LOAD_COMPLETE\n'

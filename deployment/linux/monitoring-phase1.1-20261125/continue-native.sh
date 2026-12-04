set -eu
test "$(hostname)" = monitor-phase11-lab
cd /home/lab/project-v2
touch /home/lab/results/PHASE11-FUNCTIONAL-RUNNING
trap 'rm -f /home/lab/results/PHASE11-FUNCTIONAL-RUNNING' EXIT
sudo -n systemd-run --quiet --wait --pipe --collect --unit=laplata-phase11-migration \
  --uid=lab --gid=lab --working-directory=/home/lab/project-v2 \
  -p PrivateNetwork=yes -p MemoryMax=2G -p TasksMax=256 \
  --setenv=PHASE11_RESULTS_DIR=/home/lab/results --setenv=TEST_PHASE11_EMULATED=1 \
  /usr/local/bin/node backend/scripts/test-monitoring-phase1.cjs monitoring-phase11.integration.test.js \
  > /home/lab/results/MIGRATION-UBUNTU-FINAL.log 2>&1
sudo -n systemd-run --quiet --wait --pipe --collect --unit=laplata-phase11-unit \
  --uid=lab --gid=lab --working-directory=/home/lab/project-v2 \
  -p PrivateNetwork=yes -p MemoryMax=2G -p TasksMax=256 \
  /usr/local/bin/node --test --test-reporter=tap backend/test/*.test.js \
  > /home/lab/results/BACKEND-UBUNTU.log 2>&1
printf 'NATIVE_FUNCTIONAL_COMPLETE\n'

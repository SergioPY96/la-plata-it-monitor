set -eu
test "$(hostname)" = monitor-phase11-lab
cd /home/lab/project-v2
test -f /home/lab/results/LOAD-UBUNTU.log
grep -q '^# fail 0' /home/lab/results/LOAD-UBUNTU.log
mkdir -p /home/lab/results/expanded
sudo -n systemd-run --quiet --wait --pipe --collect --unit=laplata-phase11-migration-expanded \
  --uid=lab --gid=lab --working-directory=/home/lab/project-v2 \
  -p PrivateNetwork=yes -p MemoryMax=2G -p TasksMax=256 \
  --setenv=PHASE11_RESULTS_DIR=/home/lab/results/expanded --setenv=TEST_PHASE11_EMULATED=1 \
  /usr/local/bin/node backend/scripts/test-monitoring-phase1.cjs monitoring-phase11.integration.test.js \
  > /home/lab/results/MIGRATION-EXPANDED-UBUNTU.log 2>&1
printf 'NATIVE_MIGRATION_EXPANDED_COMPLETE\n'

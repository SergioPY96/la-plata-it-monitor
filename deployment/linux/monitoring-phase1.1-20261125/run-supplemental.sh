set -eu
test "$(hostname)" = monitor-phase11-lab
cd /home/lab/project-v2
touch /home/lab/results/PHASE11-SUPPLEMENT-RUNNING
trap 'rm -f /home/lab/results/PHASE11-SUPPLEMENT-RUNNING' EXIT
sudo -n install -d -o root -g lab -m 0750 /var/lib/phase11-reader-proof
printf '{"version":1}\n' | sudo -n tee /var/lib/phase11-reader-proof/reader.json >/dev/null
sudo -n chown root:lab /var/lib/phase11-reader-proof/reader.json
sudo -n chmod 0640 /var/lib/phase11-reader-proof/reader.json
if test -f /home/lab/results/READER-PROOF-UBUNTU.log && ! grep -q '^# fail 0' /home/lab/results/READER-PROOF-UBUNTU.log; then
  test ! -f /home/lab/results/READER-PROOF-UBUNTU-PERMISSIONS-FAILED.log
  mv /home/lab/results/READER-PROOF-UBUNTU.log /home/lab/results/READER-PROOF-UBUNTU-PERMISSIONS-FAILED.log
fi
digest=$(sha256sum /var/lib/phase11-reader-proof/reader.json | cut -d ' ' -f1)
sudo -n systemd-run --quiet --wait --pipe --collect --unit=laplata-phase11-reader-proof \
  --uid=lab --gid=lab --working-directory=/home/lab/project-v2 \
  -p PrivateNetwork=yes -p MemoryMax=512M -p TasksMax=128 \
  --setenv=TEST_READER_CONFIG_FILE=/var/lib/phase11-reader-proof/reader.json \
  --setenv=TEST_READER_CONFIG_SHA256="$digest" \
  /usr/local/bin/node --test --test-reporter=tap backend/test/reader-config.test.js \
  > /home/lab/results/READER-PROOF-UBUNTU.log 2>&1
sudo -n systemd-run --quiet --wait --pipe --collect --unit=laplata-phase11-supplement \
  --uid=lab --gid=lab --working-directory=/home/lab/project-v2 \
  -p PrivateNetwork=yes -p MemoryMax=2G -p TasksMax=256 \
  --setenv=TEST_READER_POSTGRES=1 \
  /usr/local/bin/node backend/scripts/test-monitoring-phase1.cjs \
  monitoring-phase1.integration.test.js \
  branches.integration.test.js channel-discovery.integration.test.js discovery-streaming.integration.test.js \
  discovery.integration.test.js inventory.integration.test.js manual-isapi-targets.integration.test.js \
  notifications.integration.test.js reader-postgres.integration.test.js signals.integration.test.js \
  target-control.integration.test.js vpn-discovery.integration.test.js windows-service.integration.test.js \
  clock-five-minute.integration.test.js global-interval.integration.test.js \
  linux-deployment.integration.test.js linux-production-plan.integration.test.js linux-pilot-6518.integration.test.js \
  > /home/lab/results/SUPPLEMENT-UBUNTU.log 2>&1
printf 'NATIVE_SUPPLEMENT_COMPLETE\n'

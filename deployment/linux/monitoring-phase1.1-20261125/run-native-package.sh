set -eu
test "$(hostname)" = monitor-phase11-lab
cd /home/lab/project-v2
sudo -n systemd-run --quiet --wait --pipe --collect --unit=laplata-phase11-package \
  --uid=lab --gid=lab --working-directory=/home/lab/project-v2 \
  -p PrivateNetwork=yes -p MemoryMax=1G -p TasksMax=128 \
  /usr/local/bin/node --test --test-reporter=tap --test-concurrency=1 backend/test/phase11-package.test.js backend/test/phase11-provenance.test.js \
  > /home/lab/results/PACKAGE-NATIVE-TEST.log 2>&1
node backend/scripts/build-monitoring-phase11.cjs artifacts/phase11-native-r3 artifacts/phase11-native-r3.zip > /home/lab/results/PACKAGE-NATIVE.json

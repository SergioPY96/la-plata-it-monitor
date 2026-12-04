set -eu
test "$(hostname)" = monitor-phase11-lab
cd /home/lab/project-v2
node -e "const b=require('./backend/scripts/build-monitoring-phase11.cjs');if(!b.VERSION.endsWith('-r3'))throw Error('Wrong source version');require('./backend/scripts/verify-phase11-succession.cjs').verify(process.cwd())"
test ! -f /home/lab/results/LOAD-UBUNTU-R2.log
mv /home/lab/results/LOAD-UBUNTU.log /home/lab/results/LOAD-UBUNTU-R2.log
if test -f /home/lab/results/NATIVE-LOAD.json; then mv /home/lab/results/NATIVE-LOAD.json /home/lab/results/NATIVE-LOAD-R2.json; fi
sudo -n systemd-run --quiet --wait --pipe --collect --unit=laplata-phase11-critical \
  --uid=lab --gid=lab --working-directory=/home/lab/project-v2 \
  -p PrivateNetwork=yes -p MemoryMax=2G -p TasksMax=256 \
  /usr/local/bin/node --test --test-reporter=tap --test-concurrency=1 \
  backend/test/database-observability.test.js backend/test/phase11-provenance.test.js \
  backend/test/phase11-package.test.js backend/test/alert-cards-provenance.test.js \
  backend/test/dev-reader-provenance.test.js backend/test/linux-delivery-6517.test.js \
  backend/test/linux-pilot-6518.test.js backend/test/native-test-provenance.test.js \
  backend/test/channel-evidence.test.js backend/test/discovery-communication.test.js \
  backend/test/discovery-streaming.test.js \
  > /home/lab/results/BACKEND-UBUNTU-R3-CRITICAL.log 2>&1
printf 'NATIVE_R3_CRITICAL_COMPLETE\n'

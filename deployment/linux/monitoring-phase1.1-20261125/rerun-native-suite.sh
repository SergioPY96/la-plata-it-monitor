set -eu
test "$(hostname)" = monitor-phase11-lab
while sudo -n systemctl is-active --quiet laplata-phase11-unit.service; do sleep 3; done
cd /home/lab/project-v2
if test -f /home/lab/results/BACKEND-UBUNTU-PARALLEL.log; then
  if test -f /home/lab/results/BACKEND-UBUNTU-SERIAL-BUDGET-FAILED.log; then
    if test -f /home/lab/results/BACKEND-UBUNTU-SERIAL-DIGEST-FAILED.log; then
      test ! -f /home/lab/results/BACKEND-UBUNTU-SERIAL-HEADERS-FAILED.log
      mv /home/lab/results/BACKEND-UBUNTU.log /home/lab/results/BACKEND-UBUNTU-SERIAL-HEADERS-FAILED.log
    else
      mv /home/lab/results/BACKEND-UBUNTU.log /home/lab/results/BACKEND-UBUNTU-SERIAL-DIGEST-FAILED.log
    fi
  else
    mv /home/lab/results/BACKEND-UBUNTU.log /home/lab/results/BACKEND-UBUNTU-SERIAL-BUDGET-FAILED.log
  fi
else
  mv /home/lab/results/BACKEND-UBUNTU.log /home/lab/results/BACKEND-UBUNTU-PARALLEL.log
fi
touch /home/lab/results/PHASE11-FUNCTIONAL-RUNNING
trap 'rm -f /home/lab/results/PHASE11-FUNCTIONAL-RUNNING' EXIT
sudo -n systemd-run --quiet --wait --pipe --collect --unit=laplata-phase11-unit \
  --uid=lab --gid=lab --working-directory=/home/lab/project-v2 \
  -p PrivateNetwork=yes -p MemoryMax=2G -p TasksMax=256 \
  /usr/local/bin/node --test --test-reporter=tap --test-concurrency=2 backend/test/*.test.js \
  > /home/lab/results/BACKEND-UBUNTU.log 2>&1
printf 'NATIVE_SERIAL_COMPLETE\n'

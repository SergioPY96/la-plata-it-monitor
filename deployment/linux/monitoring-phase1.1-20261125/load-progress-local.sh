set -eu
test "$(hostname)" = monitor-phase11-lab
ls -l /home/lab/results/PHASE11-FUNCTIONAL-RUNNING 2>/dev/null || true
for name in functional migration unit load worker; do
  printf '%s ' "$name"
  sudo -n systemctl show "laplata-phase11-$name.service" -p ActiveState -p MainPID --value | tr '\n' ' '
  printf '\n'
done
test ! -f /home/lab/results/LOAD-UBUNTU.log || tail -12 /home/lab/results/LOAD-UBUNTU.log
for root in /tmp/laplata-replacement-514-phase11-*; do
  test ! -d "$root" || find "$root" -maxdepth 2 -name metrics.jsonl -exec tail -1 {} \;
done

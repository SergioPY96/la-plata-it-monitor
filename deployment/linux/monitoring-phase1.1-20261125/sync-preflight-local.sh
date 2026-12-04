set -eu
test "$(hostname)" = monitor-phase11-lab
for name in unit load worker migration; do
  if sudo -n systemctl is-active --quiet "laplata-phase11-$name.service"; then
    printf 'Cannot replace test sources while a laboratory unit is running\n' >&2
    exit 1
  fi
done
grep -q '^# fail 0' /home/lab/results/LOAD-UBUNTU.log
printf 'LOCAL_LAB_SOURCE_REPLACEMENT_SAFE\n'

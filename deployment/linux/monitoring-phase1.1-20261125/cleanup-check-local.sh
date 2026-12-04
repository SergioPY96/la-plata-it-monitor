set -eu
test "$(hostname)" = monitor-phase11-lab
active=0
for unit in functional migration migration-expanded unit load worker supplement critical package reader-proof; do
  if sudo -n systemctl is-active --quiet "laplata-phase11-$unit.service"; then active=$((active+1)); fi
done
clusters=0
for data in /tmp/laplata-replacement-514-phase11-*/data; do
  if test -f "$data/postmaster.pid"; then
    read -r test_pid < "$data/postmaster.pid"
    if test -r "/proc/$test_pid/cmdline"; then
      command_line=$(tr '\000' ' ' < "/proc/$test_pid/cmdline")
      case "$command_line" in *"$data"*) clusters=$((clusters+1));; esac
    fi
  fi
done
nodes=$(ps -eo comm,args | awk '$1 ~ /^(node|MainThread)$/ && ($0 ~ /backend\/scripts\/test-monitoring-phase1.cjs/ || $0 ~ /backend\/test\//) {n++} END {print n+0}')
{
  printf 'LAB_HOST=%s\n' "$(hostname)"
  printf 'ACTIVE_TRANSIENT_TEST_UNITS=%s\n' "$active"
  printf 'ACTIVE_TEMP_TEST_CLUSTERS=%s\n' "$clusters"
  printf 'ACTIVE_NODE_TEST_PROCESSES=%s\n' "$nodes"
  printf 'PREVIOUS_FAILURE_DIRECTORIES=PRESERVED_NOT_FORCIBLY_DELETED\n'
} > /home/lab/results/CLEANUP.txt
cat /home/lab/results/CLEANUP.txt
test "$active" = 0
test "$clusters" = 0
test "$nodes" = 0

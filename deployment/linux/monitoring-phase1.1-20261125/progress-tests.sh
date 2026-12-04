set -eu
test "$(hostname)" = monitor-phase11-lab
ps -eo pid,comm,etime,pcpu | tail -18
pgrep -a MainThread || true
sudo -n systemctl show laplata-phase11-functional -p ActiveState -p MemoryCurrent -p MainPID

set -eu
test "$(hostname)" = monitor-phase11-lab
sudo -n systemctl show laplata-phase11-functional -p ActiveState -p CPUUsageNSec -p MemoryCurrent -p MainPID
ps -eo pid,comm,etime,pcpu
du -sm /tmp/laplata-replacement-514-phase11-* 2>/dev/null || true
tail -8 /home/lab/results/INTEGRATION-UBUNTU.log

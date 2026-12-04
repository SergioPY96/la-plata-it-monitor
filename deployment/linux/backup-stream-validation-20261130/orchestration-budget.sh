set -eu
test "$(hostname)" = monitor-phase11-lab
# Lab test harness and its parallel test processes; production unit limits stay intact.
sudo systemctl set-property --runtime laplata-backup-stream-full.service MemoryMax=512M TasksMax=96
sudo systemctl show laplata-backup-stream-full.service -p MemoryMax -p TasksMax

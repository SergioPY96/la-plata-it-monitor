set -euo pipefail
test "$(hostname)" = monitor-phase11-lab
test "$(cat /sys/class/dmi/id/sys_vendor)" = QEMU
test "$(sudo systemctl show laplata-auth-manual-rollback.service -p ActiveState --value)" = inactive
test "$(sudo systemctl show laplata-auth-manual-rollback.service -p Result --value)" = success
sudo systemd-run --unit=laplata-auth-backup-overlap --property=MemoryMax=256M --property=TasksMax=64 --property=RuntimeMaxSec=2400 /usr/bin/node /home/lab/backup-overlap.cjs

set -euo pipefail
test "$(hostname)" = monitor-phase11-lab
test "$(cat /sys/class/dmi/id/sys_vendor)" = QEMU
sudo systemd-run --unit=laplata-auth-pre-restore-r2 --property=RuntimeMaxSec=11500 --property=MemoryMax=256M --property=MemorySwapMax=0 --property=TasksMax=64 /usr/bin/node /home/lab/auth-release-input/development/auth-release-20261204/linux/pre-restore.cjs

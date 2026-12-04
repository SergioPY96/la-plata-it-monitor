set -euo pipefail
test "$(hostname)" = monitor-phase11-lab
test "$(cat /sys/class/dmi/id/sys_vendor)" = QEMU
sudo test -s /var/lib/la-plata-it-monitor-pilot/auth-release-rehearsal/PRE-RESTORE.json
sudo systemd-run --unit=laplata-auth-integral-rehearsal-r2 --property=MemoryMax=256M --property=MemorySwapMax=0 --property=TasksMax=64 --property=RuntimeMaxSec=22000 /usr/bin/node /home/lab/auth-release-input/development/auth-release-20261204/linux/rehearsal.cjs
sudo systemd-run --unit=laplata-auth-post-restore-r2 --property=MemoryMax=256M --property=MemorySwapMax=0 --property=TasksMax=64 --property=RuntimeMaxSec=19000 /usr/bin/node /home/lab/auth-release-input/development/auth-release-20261204/linux/post-restore.cjs

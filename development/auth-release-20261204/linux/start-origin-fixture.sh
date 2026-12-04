set -euo pipefail
test "$(hostname)" = monitor-phase11-lab
test "$(cat /sys/class/dmi/id/sys_vendor)" = QEMU
sudo systemd-run --unit=laplata-auth-origin-fixture --property=RuntimeMaxSec=900 --property=MemoryMax=96M --property=MemorySwapMax=0 --property=CPUQuota=15% --property=TasksMax=32 --property=NoNewPrivileges=yes --property=ProtectSystem=strict --property=ProtectHome=read-only --property=PrivateTmp=yes /usr/bin/node /home/lab/auth-release-input/development/auth-release-20261204/linux/origin-fixture.mjs

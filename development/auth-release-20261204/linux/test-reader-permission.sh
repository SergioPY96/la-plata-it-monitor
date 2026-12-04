set -euo pipefail
test "$(hostname)" = monitor-phase11-lab
test "$(cat /sys/class/dmi/id/sys_vendor)" = QEMU
sudo node /home/lab/auth-release-input/development/auth-release-20261204/linux/reader-permission-test.mjs

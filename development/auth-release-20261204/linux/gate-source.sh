set -euo pipefail
test "$(hostname)" = monitor-phase11-lab
test "$(cat /sys/class/dmi/id/sys_vendor)" = QEMU
sudo grep -n -A5 'function gate' /opt/la-plata-it-monitor-pilot/tools/production-6518/managed.cjs
sudo grep -n 'gate' /opt/la-plata-it-monitor-pilot/tools/production-6518/managed.cjs | tail -n 4

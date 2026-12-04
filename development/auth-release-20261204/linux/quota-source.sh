set -euo pipefail
test "$(hostname)" = monitor-phase11-lab
test "$(cat /sys/class/dmi/id/sys_vendor)" = QEMU
sudo grep -n 'hardQuotas' /opt/la-plata-it-monitor-pilot/tools/production-6518/profile/{guard,storage}.cjs
sudo systemctl show la-plata-it-monitor-pilot.service -p CPUQuotaPerSecUSec,MemoryMax,MemoryHigh,TasksMax,ControlGroup

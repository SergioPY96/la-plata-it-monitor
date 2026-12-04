set -euo pipefail
test "$(hostname)" = monitor-phase11-lab
test "$(cat /sys/class/dmi/id/sys_vendor)" = QEMU
sudo cat /opt/la-plata-it-monitor-pilot/tools/production-6518/entry.cjs
sudo grep -nE 'function (authority|attestation)|module.exports' /opt/la-plata-it-monitor-pilot/tools/production-6518/target-policy.cjs
sudo cat /etc/systemd/system/la-plata-it-monitor-pilot.service | head -n 34

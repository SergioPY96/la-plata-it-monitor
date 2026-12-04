set -euo pipefail
test "$(hostname)" = monitor-phase11-lab
test "$(cat /sys/class/dmi/id/sys_vendor)" = QEMU
sudo cat /opt/la-plata-it-monitor-pilot/tools/production-6518/client-access.cjs
sudo sha256sum /opt/la-plata-it-monitor-pilot/tools/production-6518/target-controller.cjs
sudo grep -n 'tls\|TLS\|authority\|target-controller' /opt/la-plata-it-monitor-pilot/tools/production-6518/authorization.cjs

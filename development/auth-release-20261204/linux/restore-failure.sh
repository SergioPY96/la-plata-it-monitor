set -euo pipefail
test "$(hostname)" = monitor-phase11-lab
test "$(cat /sys/class/dmi/id/sys_vendor)" = QEMU
sudo journalctl -u laplata-auth-pre-restore.service -n 20 --no-pager -o cat
sudo journalctl -u la-plata-it-monitor-pilot-guard.service -n 20 --no-pager -o cat
sudo systemctl show la-plata-it-monitor-pilot.service la-plata-it-monitor-pilot-guard.service -p Id,ActiveState,Result,ExecMainStatus
sudo cat /run/la-plata-it-monitor-pilot/status.json
sudo find /opt/la-plata-it-monitor-pilot -xdev \( -type f -o -type d \) \( -perm /022 -o ! -user root \) -printf '%m %u %p\n' | head -n 15

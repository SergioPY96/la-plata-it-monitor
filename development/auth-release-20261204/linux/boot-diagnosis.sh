set -euo pipefail
test "$(hostname)" = monitor-phase11-lab
test "$(cat /sys/class/dmi/id/sys_vendor)" = QEMU
date -u
uptime
sudo systemctl show la-plata-it-monitor-pilot.service la-plata-it-monitor-pilot-guard.service la-plata-it-monitor-pilot-guard.timer la-plata-it-monitor-pilot-network.service postgresql@16-main.service -p Id,ActiveState,SubState,Result,UnitFileState,ConditionResult,ExecMainStatus
sudo systemctl list-jobs --no-pager
sudo journalctl -b -u la-plata-it-monitor-pilot.service -u la-plata-it-monitor-pilot-guard.service -n 30 --no-pager -o cat
sudo test ! -f /run/la-plata-it-monitor-pilot/status.json || sudo cat /run/la-plata-it-monitor-pilot/status.json

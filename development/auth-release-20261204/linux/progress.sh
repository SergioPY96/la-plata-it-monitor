set -euo pipefail
test "$(hostname)" = monitor-phase11-lab
test "$(cat /sys/class/dmi/id/sys_vendor)" = QEMU
sudo systemctl show laplata-auth-pre-restore-r4.service la-plata-it-monitor-pilot-backup.service -p Id,ActiveState,SubState,Result,ExecMainStatus,MemoryCurrent,MemoryPeak
sudo find /var/lib/la-plata-it-monitor-pilot/auth-release-rehearsal -maxdepth 2 -type f -name '*PROGRESS*' -exec cat {} \;
sudo test ! -f /var/lib/la-plata-it-monitor-pilot/auth-release-rehearsal/PRE-RESTORE-FAILED.json || sudo cat /var/lib/la-plata-it-monitor-pilot/auth-release-rehearsal/PRE-RESTORE-FAILED.json
sudo journalctl -u laplata-auth-pre-restore-r4.service -n 12 --no-pager -o cat

set -euo pipefail
test "$(hostname)" = monitor-phase11-lab
test "$(cat /sys/class/dmi/id/sys_vendor)" = QEMU
sudo systemctl show laplata-auth-integral-rehearsal-r2.service laplata-auth-post-restore-r2.service la-plata-it-monitor-pilot-backup.service -p Id,ActiveState,SubState,Result,ExecMainStatus,MemoryCurrent,MemoryPeak
sudo find /var/lib/la-plata-it-monitor-pilot/auth-release-rehearsal -maxdepth 2 -name RESTORE-PROGRESS.json -exec cat {} \;
sudo journalctl -u laplata-auth-post-restore-r2.service -n 6 --no-pager -o cat

set -euo pipefail
test "$(hostname)" = monitor-phase11-lab
test "$(cat /sys/class/dmi/id/sys_vendor)" = QEMU
sudo systemctl show laplata-auth-backup-overlap.service la-plata-it-monitor-pilot-backup.service -p Id,ActiveState,Result,ExecMainStatus,MemoryPeak
sudo journalctl -u laplata-auth-backup-overlap.service -n 5 --no-pager -o cat
sudo test ! -f /var/lib/la-plata-it-monitor-pilot/auth-release-rehearsal/BACKUP-OVERLAP-VERIFIED.json || sudo cat /var/lib/la-plata-it-monitor-pilot/auth-release-rehearsal/BACKUP-OVERLAP-VERIFIED.json

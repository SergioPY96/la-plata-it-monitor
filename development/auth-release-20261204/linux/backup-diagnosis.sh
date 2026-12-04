set -euo pipefail
test "$(hostname)" = monitor-phase11-lab
test "$(cat /sys/class/dmi/id/sys_vendor)" = QEMU
sudo systemctl show la-plata-it-monitor-pilot-backup.service laplata-auth-post-restore-r2.service -p Id,ActiveState,Result,ExecMainStatus,MemoryPeak
sudo journalctl --namespace=la-plata-it-monitor-pilot -u la-plata-it-monitor-pilot-backup.service -n 20 --no-pager -o cat
sudo journalctl -u laplata-auth-post-restore-r2.service -n 10 --no-pager -o cat
sudo find /var/lib/la-plata-it-monitor-pilot/auth-release-rehearsal -maxdepth 1 -name 'POST-RESTORE-FAILED-*.json' -exec cat {} \;
sudo sed -n '1,145p' /opt/la-plata-it-monitor-pilot/tools/production-6518/profile/bounded-backup.cjs

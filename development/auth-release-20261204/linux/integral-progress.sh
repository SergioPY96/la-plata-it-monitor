set -euo pipefail
test "$(hostname)" = monitor-phase11-lab
test "$(cat /sys/class/dmi/id/sys_vendor)" = QEMU
sudo systemctl show laplata-auth-integral-rehearsal-r2.service laplata-auth-post-restore-r2.service la-plata-it-monitor-pilot.service -p Id,ActiveState,SubState,Result,ExecMainStatus,MemoryCurrent,MemoryPeak
sudo journalctl -u laplata-auth-integral-rehearsal-r2.service -u laplata-auth-post-restore-r2.service -n 18 --no-pager -o cat
sudo find /var/lib/la-plata-it-monitor-pilot/auth-release-rehearsal -maxdepth 1 -name 'INTEGRAL*json' -exec cat {} \;
sudo test ! -f /var/lib/la-plata-it-monitor-pilot/auth-release-rehearsal/LAB-READY.json || sudo cat /var/lib/la-plata-it-monitor-pilot/auth-release-rehearsal/LAB-READY.json

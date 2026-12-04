set -euo pipefail
test "$(hostname)" = monitor-phase11-lab
test "$(cat /sys/class/dmi/id/sys_vendor)" = QEMU
sudo systemctl show laplata-auth-sealed-cli.service la-plata-it-monitor-pilot.service la-plata-it-monitor-pilot-backup.service -p Id,ActiveState,Result,ExecMainStatus,MemoryPeak
sudo journalctl -u laplata-auth-sealed-cli.service -n 8 --no-pager -o cat
sudo find /var/lib/la-plata-it-monitor-pilot/auth-release-rehearsal -maxdepth 1 -name 'CLI-*json' -exec cat {} \;

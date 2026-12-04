set -euo pipefail
test "$(hostname)" = monitor-phase11-lab
test "$(cat /sys/class/dmi/id/sys_vendor)" = QEMU
sudo journalctl -u laplata-auth-pre-restore-r2.service -n 20 --no-pager -o cat
sudo journalctl -k --no-pager -o cat | grep -E 'oom|Out of memory|Killed process|memory cgroup' | tail -n 12
sudo systemctl list-units --all --no-pager 'laplata-restore*'
sudo find /var/lib/la-plata-it-monitor-pilot/auth-release-rehearsal/pre20 -maxdepth 1 -type f -name '*PROGRESS*' -exec cat {} \;
sudo systemctl show la-plata-it-monitor-pilot.service la-plata-it-monitor-pilot-guard.timer -p Id,ActiveState

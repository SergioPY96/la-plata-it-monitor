set -euo pipefail
test "$(hostname)" = monitor-phase11-lab
test "$(cat /sys/class/dmi/id/sys_vendor)" = QEMU
sudo systemctl stop laplata-auth-post-restore.service
sudo test ! -f /var/lib/la-plata-it-monitor-pilot/auth-release-rehearsal/TLS-SETUP-FAILED.json || sudo cat /var/lib/la-plata-it-monitor-pilot/auth-release-rehearsal/TLS-SETUP-FAILED.json
sudo test ! -f /var/lib/la-plata-it-monitor-pilot/auth-release-rehearsal/ROLLBACK.json || sudo cat /var/lib/la-plata-it-monitor-pilot/auth-release-rehearsal/ROLLBACK.json
sudo cat /run/la-plata-it-monitor-pilot/status.json
sudo journalctl -u la-plata-it-monitor-pilot.service -u la-plata-it-monitor-pilot-guard.service -n 22 --no-pager -o cat
sudo journalctl --namespace=la-plata-it-monitor-pilot -u la-plata-it-monitor-pilot.service -n 12 --no-pager -o cat
sudo cat /opt/la-plata-it-monitor-pilot/deployment.json

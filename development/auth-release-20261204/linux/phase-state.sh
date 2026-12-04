set -euo pipefail
test "$(hostname)" = monitor-phase11-lab
test "$(cat /sys/class/dmi/id/sys_vendor)" = QEMU
sudo -u postgres psql -XqAt -v ON_ERROR_STOP=1 -d laplata_monitor_pilot -c 'SELECT count(*) FROM schema_migrations'
sudo systemctl show la-plata-it-monitor-pilot.service la-plata-it-monitor-pilot-backup.service laplata-auth-integral-rehearsal-r2.service -p Id,ActiveState,Result,ExecMainStatus,MemoryCurrent

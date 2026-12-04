set -euo pipefail
test "$(hostname)" = monitor-phase11-lab
test "$(cat /sys/class/dmi/id/sys_vendor)" = QEMU
node --version
/usr/lib/postgresql/16/bin/postgres --version
sudo systemctl show la-plata-it-monitor-pilot.service la-plata-it-monitor-pilot-guard.service -p Id,ActiveState,SubState,Result
sudo cat /opt/la-plata-it-monitor-pilot/deployment.json
sudo /usr/sbin/runuser -u postgres -- /usr/bin/psql -XAt -d laplata_monitor_pilot -c 'SELECT name,trim(checksum) FROM schema_migrations ORDER BY name'
sudo grep -nE 'verifyDeployment|module.exports|schemaHash|settings' /opt/la-plata-it-monitor-pilot/tools/production-6518/authorization.cjs
sudo grep -A14 '^def protected' /var/lib/la-plata-it-monitor-pilot/staging/backup-stream-r4/cas/r7/legacy-6532.py
sudo cat /run/la-plata-it-monitor-pilot/status.json || true

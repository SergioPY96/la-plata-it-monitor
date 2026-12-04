set -eu
test "$(hostname)" = monitor-phase11-lab
sudo -u postgres psql -XqAt -d laplata_monitor_pilot <<'SQL'
SELECT json_build_object('rows',count(*),'max_id',max(id),'last_at',max(created_at)) FROM monitoring_audit;
SELECT json_build_object('action',action,'rows',count(*),'first',min(created_at),'last',max(created_at)) FROM monitoring_audit WHERE id>54 GROUP BY action;
SQL
sudo cat /var/lib/la-plata-it-monitor-pilot/backup-stream-rehearsal/BACKUP-RESULT.json

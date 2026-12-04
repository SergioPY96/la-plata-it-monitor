set -eu
test "$(hostname)" = monitor-phase11-lab
sudo -u postgres psql -XqAt -d laplata_monitor_pilot <<'SQL'
SELECT json_build_object('checks',(SELECT count(*) FROM checks),'size',pg_database_size(current_database()));
SELECT column_name,data_type FROM information_schema.columns WHERE table_name='checks' ORDER BY ordinal_position;
SQL
sudo systemctl show la-plata-it-monitor-pilot-backup.service -p MemoryMax -p MemoryHigh -p CPUQuotaPerSecUSec
sudo cat /opt/la-plata-it-monitor-pilot/tools/production-6518/profile/policy.json

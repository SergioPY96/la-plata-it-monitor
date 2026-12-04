test "$(hostname)" = monitor-phase11-lab || exit 1
sudo systemctl show laplata-backup-stream-seed.service -p ActiveState -p Result -p ExecMainStatus
sudo journalctl -u laplata-backup-stream-seed --no-pager -n 5
sudo -u postgres psql -XqAt -d laplata_monitor_pilot <<'SQL'
SELECT pid,state,wait_event_type,wait_event,left(query,140) FROM pg_stat_activity WHERE datname=current_database() AND pid<>pg_backend_pid();
SQL

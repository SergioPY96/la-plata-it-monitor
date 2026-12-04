set -eu
test "$(hostname)" = monitor-phase11-lab
sudo -u postgres psql -XqAt -v ON_ERROR_STOP=1 -d laplata_monitor_pilot <<'SQL'
INSERT INTO incident_events(incident_id,event_type,actor,previous_status,status,note,created_at)
SELECT i.id,'failure_observed','automatic',i.status,i.status,'FICTITIOUS BACKUP RESTORE HISTORY',i.opened_at+n*interval '1 second' FROM incidents i CROSS JOIN generate_series(1,5)n WHERE NOT EXISTS(SELECT 1 FROM incident_events);
INSERT INTO incident_events(incident_id,event_type,actor,status,note,created_at)
SELECT id,'opened','automatic','open','FICTITIOUS BACKUP RESTORE NOTIFICATION',opened_at FROM incidents WHERE status='open' ORDER BY id LIMIT 1;
SELECT json_build_object('events',(SELECT count(*) FROM incident_events),'notifications',(SELECT count(*) FROM notifications));
SQL

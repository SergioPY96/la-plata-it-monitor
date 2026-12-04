set -eu
test "$(hostname)" = monitor-phase11-lab
test -f /home/lab/setup-complete
sudo -u postgres psql -XqAt -v ON_ERROR_STOP=1 -d laplata_monitor_pilot <<'SQL'
SET statement_timeout='600s';
INSERT INTO checks(device_id,check_type,method,status,started_at,finished_at,details)
SELECT d.id,'automatic_isapi','hikvision_isapi','ok','2026-11-01T00:00:00Z'::timestamptz+n*interval '1 second','2026-11-01T00:00:01Z'::timestamptz+n*interval '1 second',jsonb_build_object('state','verified','category','normal','source','fictitious_backup_stream_volume','fixture_entropy',md5(n::text)||md5((n+1400000)::text)||md5((n+2800000)::text)||md5((n+4200000)::text))
FROM generate_series(1,greatest(0,1400000-(SELECT count(*)::int FROM checks)))n CROSS JOIN LATERAL (SELECT id FROM devices ORDER BY id LIMIT 1)d;
-- More diverse synthetic values prevent a misleadingly tiny compressed dump.
UPDATE checks SET details=details||jsonb_build_object('fixture_entropy',md5(id::text)||md5((id+1400000)::text)||md5((id+2800000)::text)||md5((id+4200000)::text)) WHERE NOT details ? 'fixture_entropy';
SELECT json_build_object('checks',(SELECT count(*) FROM checks),'bytes',pg_database_size(current_database()),'branches',(SELECT count(*) FROM branches),'devices',(SELECT count(*) FROM devices),'channels',(SELECT count(*) FROM dvr_channels));
SQL

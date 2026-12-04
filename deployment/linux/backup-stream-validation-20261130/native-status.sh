set -eu
test "$(hostname)" = monitor-phase11-lab
sudo node -e 'const fs=require("fs"),d=JSON.parse(fs.readFileSync("/opt/la-plata-it-monitor-pilot/deployment.json")),g=JSON.parse(fs.readFileSync("/run/la-plata-it-monitor-pilot/status.json"));console.log(JSON.stringify({stage:d.stage,id:d.id,guard:g.ok,reasons:g.reasons}));'
sudo -u postgres psql -XqAt -d laplata_monitor_pilot <<'SQL'
SELECT json_build_object('state',state,'wait',wait_event,'seconds',extract(epoch from clock_timestamp()-query_start)::int,'query_kind',left(query,130)) FROM pg_stat_activity WHERE datname=current_database() AND state='active' AND pid<>pg_backend_pid();
SQL

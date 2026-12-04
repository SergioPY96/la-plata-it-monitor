set -e
test "$(hostname)" = monitor-phase11-lab
python3 - <<'PY'
import pathlib,hashlib,json,subprocess
r=pathlib.Path('/home/lab/pilotcas');names=['backend/src/monitoring/configuration-version.js','backend/src/monitoring/service.js','backend/src/routes/monitoring.js','backend/test/monitoring-configuration-version.test.js','deployment/linux/pilot-0103-concurrency-20261128/pilot-api.cjs','deployment/linux/pilot-0103-concurrency-20261128/native.test.cjs','deployment/linux/five-minute-pilot-0103-20261128/observer.cjs','deployment/linux/five-minute-pilot-0103-20261128/observer.test.cjs'];st=subprocess.run(['sudo','-u','postgres','/usr/lib/postgresql/16/bin/pg_ctl','-D','/var/lib/pilot-cas-lab/pg','status'],capture_output=True)
print(json.dumps({'os':dict(l.split('=',1) for l in pathlib.Path('/etc/os-release').read_text().splitlines() if '=' in l).get('PRETTY_NAME'),'node':subprocess.check_output(['node','--version']).decode().strip(),'postgres':subprocess.check_output(['/usr/lib/postgresql/16/bin/psql','--version']).decode().strip(),'isolatedPostgresStopped':st.returncode==3,'sourceHashes':{f:hashlib.sha256((r/f).read_bytes()).hexdigest() for f in names},'migrationFiles':len(list((r/'database/migrations').glob('*.sql')))}))
PY
sudo poweroff

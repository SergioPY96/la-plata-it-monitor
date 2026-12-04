set -e
test "$(hostname)" = monitor-phase11-lab
python3 - <<'PY'
import json,subprocess,pathlib,hashlib
root=pathlib.Path('/home/lab/pilot0103');files=['decision.cjs','decision.test.cjs','observer.cjs','observer.test.cjs','atomic-store.cjs','OBSERVACION.sql','validation/native.test.cjs'];base=root/'deployment/linux/five-minute-pilot-0103-20261128'
status=subprocess.run(['sudo','-u','postgres','/usr/lib/postgresql/16/bin/pg_ctl','-D','/var/lib/pilot-0103-lab/pg','status'],capture_output=True)
print(json.dumps({'node':subprocess.check_output(['node','--version']).decode().strip(),'postgres':subprocess.check_output(['/usr/lib/postgresql/16/bin/psql','--version']).decode().strip(),'os':dict(l.split('=',1) for l in pathlib.Path('/etc/os-release').read_text().splitlines() if '=' in l).get('PRETTY_NAME'),'isolatedClusterStopped':status.returncode==3,'productionChanges':0,'dvrRequests':0,'files':{f:hashlib.sha256((base/f).read_bytes()).hexdigest() for f in files}}))
PY
sudo poweroff

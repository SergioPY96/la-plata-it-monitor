set -eu
test "$(hostname)" = monitor-phase11-lab
sudo python3 <<'PY'
import pathlib,json
root=pathlib.Path('/var/lib/la-plata-it-monitor-pilot')
for d in root.glob('restore-019020-batched-*'):
 p=d/'data/postmaster.pid'
 if p.exists():
  pid=p.read_text().splitlines()[0];cmd=pathlib.Path('/proc/'+pid+'/cmdline');raw=cmd.read_bytes() if cmd.exists() else b''
  print(json.dumps({'directory':d.name,'pidFile':True,'matchingPostgresProcess':b'postgres' in raw and str(d/'data').encode() in raw}))
print(json.dumps({'currentTrialDirectoryExists':(root/'restore-019020-batched-c0e813eb3e09').exists()}))
PY

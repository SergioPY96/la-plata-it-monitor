set -eu
test "$(hostname)" = monitor-phase11-lab
sudo python3 <<'PY'
import pathlib,json
root=pathlib.Path('/var/lib/la-plata-it-monitor-pilot/staging/backup-stream-r3')
for p in [root,root/'cas']:
 m=json.loads((p/'MANIFEST.json').read_text());rows=m.get('files',[])+m.get('support',[]);want={x['file'] for x in rows}|{'MANIFEST.json'};actual={str(f.relative_to(p)) for f in p.rglob('*') if f.is_file()};print(json.dumps({'root':str(p),'extras':sorted(actual-want),'missing':sorted(want-actual)}))
PY

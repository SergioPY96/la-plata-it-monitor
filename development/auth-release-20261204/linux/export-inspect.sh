set -euo pipefail
test "$(hostname)" = monitor-phase11-lab
test "$(cat /sys/class/dmi/id/sys_vendor)" = QEMU
sudo python3 <<'PY'
import pathlib,json,re
b=pathlib.Path('/opt/la-plata-it-monitor-pilot/candidates/auth-release-r1')
for r in json.loads((b/'MANIFEST.json').read_text())['files']:
 data=(b/r['file']).read_bytes()
 if any(v in data for v in (b'-----BEGIN PRIVATE KEY-----',b'-----BEGIN RSA PRIVATE KEY-----',b'-----BEGIN ENCRYPTED PRIVATE KEY-----')):
  print(json.dumps({'file':r['file'],'complete_private_pem':bool(re.search(rb'-----BEGIN (?:RSA |ENCRYPTED )?PRIVATE KEY-----\r?\n[A-Za-z0-9+/=\r\n]{64,}-----END (?:RSA |ENCRYPTED )?PRIVATE KEY-----',data))}))
print(pathlib.Path('/var/lib/la-plata-it-monitor-pilot/auth-release-rehearsal/PRE-RESTORE.json').read_text())
PY

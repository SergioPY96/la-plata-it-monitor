set -euo pipefail
test "$(hostname)" = monitor-phase11-lab
test "$(cat /sys/class/dmi/id/sys_vendor)" = QEMU
sudo python3 <<'PY'
import pathlib,json
for p in pathlib.Path('/proc').iterdir():
 if not p.name.isdigit():continue
 try:
  a=(p/'cmdline').read_bytes().split(b'\0')
  if len(a)>2 and a[0]==b'/usr/bin/node' and a[1].endswith(b'/provision-cli.cjs'):
   print(json.dumps({'cliAction':a[2].decode(),'pid':int(p.name)}))
 except (FileNotFoundError,PermissionError,ProcessLookupError):pass
PY
sudo -u postgres psql -XqAt -v ON_ERROR_STOP=1 -d laplata_monitor_pilot -c "SELECT json_build_object('accounts',count(*),'enabled',coalesce(bool_or(enabled),false)) FROM monitor_auth.accounts"

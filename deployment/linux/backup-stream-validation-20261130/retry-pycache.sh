set -eu
test "$(hostname)" = monitor-phase11-lab
sudo systemctl stop laplata-backup-stream-full.service
sudo systemctl stop laplata-backup-stream-metrics.service || true
sudo python3 <<'PY'
import pathlib,json,stat,os
r=pathlib.Path('/var/lib/la-plata-it-monitor-pilot/backup-stream-rehearsal')
assert json.loads((r/'PROGRESS.json').read_text())['phase']=='tooling_fault_and_automatic_rollback'
assert not pathlib.Path('/var/lib/la-plata-it-monitor-pilot/backup-stream-update-20261130').exists()
p=pathlib.Path('/var/lib/la-plata-it-monitor-pilot/staging/backup-stream-r3/cas/__pycache__/restore-proof.cpython-312.pyc')
s=p.lstat();assert stat.S_ISREG(s.st_mode) and s.st_uid==0 and s.st_nlink==1 and not p.is_symlink()
p.unlink();p.parent.rmdir()
target=r.with_name(r.name+'-pycache-attempt2');assert not target.exists();r.rename(target)
PY
sudo systemctl reset-failed laplata-backup-stream-full.service

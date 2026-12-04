set -eu
test "$(hostname)" = monitor-phase11-lab
sudo systemctl stop laplata-backup-stream-full.service
sudo systemctl stop laplata-backup-stream-metrics.service || true
sudo python3 <<'PY'
import pathlib,json
r=pathlib.Path('/var/lib/la-plata-it-monitor-pilot/backup-stream-rehearsal')
assert json.loads((r/'PROGRESS.json').read_text())['phase']=='package_negatives_and_crypto_tests'
assert not pathlib.Path('/var/lib/la-plata-it-monitor-pilot/backup-stream-update-20261130').exists()
target=r.with_name(r.name+'-reporter-attempt1');assert not target.exists();r.rename(target)
PY
sudo systemctl reset-failed laplata-backup-stream-full.service

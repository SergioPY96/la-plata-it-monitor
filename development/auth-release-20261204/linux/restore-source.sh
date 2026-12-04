set -euo pipefail
test "$(hostname)" = monitor-phase11-lab
test "$(cat /sys/class/dmi/id/sys_vendor)" = QEMU
sudo sed -n '260,390p' /var/lib/la-plata-it-monitor-pilot/staging/backup-stream-r4/cas/restore-proof.py
sudo grep -n 'WORK\|progress\|fingerprint' /var/lib/la-plata-it-monitor-pilot/auth-release-rehearsal/restore20-proof.py
sudo find /var/lib/la-plata-it-monitor-pilot -maxdepth 3 -name RESTORE-PROGRESS.json -exec sh -c 'echo "$1"; cat "$1"' sh {} \;

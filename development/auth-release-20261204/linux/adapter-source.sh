set -euo pipefail
test "$(hostname)" = monitor-phase11-lab
test "$(cat /sys/class/dmi/id/sys_vendor)" = QEMU
sudo grep -n -A38 -B3 'function publishRelease\|function snapshotRelease\|function unchangedProtections' /opt/la-plata-it-monitor-pilot/candidates/auth-release-r1/profile-adapter/updater.cjs
sudo grep -n 'pg_dump\|schema\|tables' /opt/la-plata-it-monitor-pilot/tools/production-6518/profile/bounded-backup.cjs
sudo sed -n '1,22p' /opt/la-plata-it-monitor-pilot/candidates/auth-release-r1/profile-adapter/updater.cjs

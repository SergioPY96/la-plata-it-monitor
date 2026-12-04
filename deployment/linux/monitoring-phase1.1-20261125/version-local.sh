set -eu
test "$(hostname)" = monitor-phase11-lab
cd /home/lab/project-v2
node -e "const p=require('./backend/scripts/verify-phase11-succession.cjs');p.verify(process.cwd());console.log(require('./backend/scripts/build-monitoring-phase11.cjs').VERSION,p.reviews.runtime.sha256)"

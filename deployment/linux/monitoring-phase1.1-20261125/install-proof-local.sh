set -eu
test "$(hostname)" = monitor-phase11-lab
tar --no-same-owner --no-same-permissions -xzf /home/lab/proof-closure.tar.gz -C /home/lab/project-v2
if test -f /home/lab/historical-proof.tar.gz; then
  tar --no-same-owner --no-same-permissions -xzf /home/lab/historical-proof.tar.gz -C /home/lab/project-v2
fi
cd /home/lab/project-v2
node -e "console.log(require('./backend/scripts/verify-phase11-succession.cjs').verify(process.cwd()).deploymentApproved)"

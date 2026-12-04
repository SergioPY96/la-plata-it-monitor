set -eu
test "$(hostname)" = monitor-phase11-lab
if sudo -n systemctl is-active --quiet laplata-phase11-supplement.service; then exit 1; fi
test ! -f /home/lab/results/SUPPLEMENT-UBUNTU-POLICY-FAILED.log
mv /home/lab/results/SUPPLEMENT-UBUNTU.log /home/lab/results/SUPPLEMENT-UBUNTU-POLICY-FAILED.log

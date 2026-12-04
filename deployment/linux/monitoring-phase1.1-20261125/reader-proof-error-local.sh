set -eu
test "$(hostname)" = monitor-phase11-lab
cat /home/lab/results/READER-PROOF-UBUNTU.log
tail -10 /home/lab/results/BACKEND-UBUNTU-R3-CRITICAL.log

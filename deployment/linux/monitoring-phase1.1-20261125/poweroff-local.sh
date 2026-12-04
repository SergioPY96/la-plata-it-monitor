set -eu
test "$(hostname)" = monitor-phase11-lab
grep -qx 'ACTIVE_TRANSIENT_TEST_UNITS=0' /home/lab/results/CLEANUP.txt
grep -qx 'ACTIVE_TEMP_TEST_CLUSTERS=0' /home/lab/results/CLEANUP.txt
grep -qx 'ACTIVE_NODE_TEST_PROCESSES=0' /home/lab/results/CLEANUP.txt
printf 'Powering off only disposable local laboratory\n'
sudo -n systemctl poweroff

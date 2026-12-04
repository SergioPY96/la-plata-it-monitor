set -eu
test "$(hostname)" = monitor-phase11-lab
cat /home/lab/results/INTEGRATION-UBUNTU.log
sudo -n journalctl -u laplata-phase11-functional -n 12 --no-pager
find /tmp -maxdepth 2 -name postgres.log -path '*laplata-replacement-514-phase11-*' -exec tail -8 {} \;
id
node --version

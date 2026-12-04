set -eu
test "$(hostname)" = monitor-phase11-lab
test "$(sudo -n systemctl show laplata-phase11-unit.service -p WorkingDirectory --value)" = /home/lab/project-v2
sudo -n systemctl stop laplata-phase11-unit.service
printf 'Stopped only disposable laboratory test suite. Production not accessed.\n'

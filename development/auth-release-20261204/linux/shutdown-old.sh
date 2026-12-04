set -euo pipefail
test "$(hostname)" = monitor-phase11-lab
test "$(cat /sys/class/dmi/id/sys_vendor)" = QEMU
sudo node -e "const fs=require('fs');if(JSON.parse(fs.readFileSync('/run/la-plata-it-monitor-pilot/status.json')).ok!==true)throw Error('guard_not_ready');"
sudo shutdown -h now

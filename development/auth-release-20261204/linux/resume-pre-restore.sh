set -euo pipefail
test "$(hostname)" = monitor-phase11-lab
test "$(cat /sys/class/dmi/id/sys_vendor)" = QEMU
sudo node <<'JS'
const fs=require('fs'),base='/var/lib/la-plata-it-monitor-pilot/auth-release-rehearsal';if(fs.existsSync(base+'/pre20')){if(fs.existsSync(base+'/pre20/RESTORE-VERIFIED.json'))throw Error('already_verified');fs.renameSync(base+'/pre20',base+'/pre20-r3-incomplete-preserved');}
JS
sudo systemd-run --unit=laplata-auth-pre-restore-r4 --property=RuntimeMaxSec=11500 --property=MemoryMax=256M --property=MemorySwapMax=0 --property=TasksMax=64 /usr/bin/node /home/lab/auth-release-input/development/auth-release-20261204/linux/pre-restore.cjs

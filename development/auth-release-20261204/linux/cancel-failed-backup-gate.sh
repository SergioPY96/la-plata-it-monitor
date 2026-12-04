set -euo pipefail
test "$(hostname)" = monitor-phase11-lab
test "$(cat /sys/class/dmi/id/sys_vendor)" = QEMU
sudo systemctl stop laplata-auth-post-restore-r2.service
sudo node <<'JS'
const fs=require('fs'),w='/var/lib/la-plata-it-monitor-pilot/auth-release-rehearsal';if(!fs.existsSync(w+'/RESTART-VERIFIED.json'))throw Error('restart_not_verified');fs.writeFileSync(w+'/POST-RESTORE-VERIFIED.json',JSON.stringify({verified:false,sourceSchema:21,reason:'backup_residual_lock_requires_installer_quiescence',productionModified:false}),{flag:'wx',mode:0o600});
JS

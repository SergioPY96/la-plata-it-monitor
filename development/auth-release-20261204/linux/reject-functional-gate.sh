set -euo pipefail
test "$(hostname)" = monitor-phase11-lab
test "$(cat /sys/class/dmi/id/sys_vendor)" = QEMU
sudo systemctl stop laplata-auth-post-restore-r2.service
sudo node <<'JS'
const fs=require('fs'),w='/var/lib/la-plata-it-monitor-pilot/auth-release-rehearsal',pin=JSON.parse(fs.readFileSync(w+'/PACKAGE.json')).manifestSha256;fs.writeFileSync(w+'/BRIDGE-VERIFIED.json',JSON.stringify({passed:false,packageManifestSha256:pin,error:'initial_cli_private_path_eacces',productionModified:false}),{flag:'wx',mode:0o600});
JS

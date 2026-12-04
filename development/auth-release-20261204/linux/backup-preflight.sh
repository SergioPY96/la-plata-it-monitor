set -euo pipefail
test "$(hostname)" = monitor-phase11-lab
test "$(cat /sys/class/dmi/id/sys_vendor)" = QEMU
sudo node <<'JS'
const fs=require('fs'),root='/opt/la-plata-it-monitor-pilot/tools/production-6518',S=require(root+'/profile/storage.cjs'),P=require(root+'/profile/policy.json'),b='/var/backups/la-plata-it-monitor-pilot',g=JSON.parse(fs.readFileSync('/run/la-plata-it-monitor-pilot/status.json'));const snapshot={...g.snapshot};snapshot.backups=S.scan(b);const disk=fs.statfsSync('/');snapshot.freeBytes=Number(disk.bavail)*Number(disk.bsize);let capacity,error;try{capacity=S.backupCapacity(snapshot);}catch(e){error=e.message;}console.log(JSON.stringify({guard:g.ok,guardAgeSeconds:(Date.now()-fs.statSync('/run/la-plata-it-monitor-pilot/status.json').mtimeMs)/1000,backupBytes:snapshot.backups,backupPolicy:P.backup,capacity,error,lockExists:fs.existsSync('/run/la-plata-it-monitor-pilot/backup.lock'),files:fs.readdirSync(b).map(n=>({name:n,bytes:fs.statSync(b+'/'+n).size}))}));
JS

set -eu
test "$(hostname)" = monitor-phase11-lab
sudo systemctl show laplata-backup-stream-seed.service -p ActiveState -p Result -p ExecMainStatus
sudo node <<'JS'
const H=require('/var/lib/la-plata-it-monitor-pilot/staging/backup-stream-r4/backup-update.cjs');
const crypto=require('crypto'),fs=require('fs'),p='/var/lib/la-plata-it-monitor-pilot/staging/backup-stream-r4/MANIFEST.json';
const pin=crypto.createHash('sha256').update(fs.readFileSync(p)).digest('hex');
try{const r=H.preflight(pin);console.log(JSON.stringify({preflight:true,tooling:r.deployment.toolingHash,ledger:r.settings.migrations.length}));}catch(e){console.error(e.stack);process.exitCode=1;}
JS
sudo systemctl show la-plata-it-monitor-pilot-backup.service -p MemoryAccounting -p CPUAccounting

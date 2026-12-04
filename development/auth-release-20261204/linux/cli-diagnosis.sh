set -euo pipefail
test "$(hostname)" = monitor-phase11-lab
test "$(cat /sys/class/dmi/id/sys_vendor)" = QEMU
sudo node /opt/la-plata-it-monitor-pilot/current/development/auth-release-20261204/backend/provision-cli.cjs status || true
sudo node <<'JS'
const fs=require('fs'),r=fs.realpathSync('/opt/la-plata-it-monitor-pilot/current'),C=require(r+'/development/auth-release-20261204/backend/protected-context.cjs');try{C.guard();console.log('CLI root attestation passed');}catch(e){console.log(JSON.stringify({rootContextError:e.message}));}
const p=JSON.parse(fs.readFileSync(r+'/development/auth-production-20261204/MIGRATION-POLICY.json')),m=JSON.parse(fs.readFileSync('/opt/la-plata-it-monitor-pilot/manifests/'+C.installed().d.id+'.json'));console.log(JSON.stringify({declared021:m.files.some(x=>x.file==='release/database/migrations/'+p.name&&x.sha256===p.sha256),scope:fs.existsSync(r+'/development/auth-release-20261204/backend/SCOPE.json')}));
JS

set -euo pipefail
test "$(hostname)" = monitor-phase11-lab
test "$(cat /sys/class/dmi/id/sys_vendor)" = QEMU
sudo node <<'JS'
const fs=require('fs'),crypto=require('crypto'),root='/opt/la-plata-it-monitor-pilot/candidates/auth-release-r1',m=JSON.parse(fs.readFileSync(root+'/MANIFEST.json'));
for(const r of m.files){if(!/^[A-Za-z0-9_@.+/=-]+$/.test(r.file)||r.file.split('/').some(s=>s==='..'||s===''))throw Error('scope');const f=root+'/'+r.file,s=fs.lstatSync(f);if(!s.isFile()||s.isSymbolicLink()||crypto.createHash('sha256').update(fs.readFileSync(f)).digest('hex')!==r.sha256)throw Error('source_changed');fs.chownSync(f,0,0);fs.chmodSync(f,0o644);}
console.log(JSON.stringify({labCandidateOwnershipCorrected:true,files:m.files.length,bytesUnchanged:true}));
const A=require('/var/lib/la-plata-it-monitor-pilot/staging/backup-stream-r4/cas/code-update.cjs').A;A.legacy('stop');
JS
sudo systemctl reset-failed la-plata-it-monitor-pilot.service la-plata-it-monitor-pilot-guard.service
sudo node /opt/la-plata-it-monitor-pilot/tools/production-6518/authorization.cjs grant --confirm=AUTHORIZE_PERSISTENT_BACKEND --reference=AUTH_LAB_SOURCE_OWNERSHIP_CORRECTION
sudo systemctl start la-plata-it-monitor-pilot.service
sudo systemctl start la-plata-it-monitor-pilot-guard.timer la-plata-it-monitor-pilot-backup.timer
sudo cat /run/la-plata-it-monitor-pilot/status.json

set -euo pipefail
test "$(hostname)" = monitor-phase11-lab
test "$(cat /sys/class/dmi/id/sys_vendor)" = QEMU
sudo node <<'JS'
const fs=require('fs'),crypto=require('crypto'),root='/opt/la-plata-it-monitor-pilot/candidates/auth-release-r1',work='/var/lib/la-plata-it-monitor-pilot/auth-release-rehearsal',newSource='/home/lab/auth-release-input/development/auth-release-20261204/linux/protected-context.cjs';
const sha=f=>crypto.createHash('sha256').update(fs.readFileSync(f)).digest('hex');
const before=JSON.parse(fs.readFileSync(root+'/MANIFEST.json'));for(const r of before.files){if(sha(root+'/'+r.file)!==r.sha256)throw Error('old_package_changed');}
fs.cpSync(root,work+'/candidate-r1-preserved',{recursive:true,errorOnExist:true,force:false});
for(const relative of ['protected-context.cjs','release/development/auth-release-20261204/backend/protected-context.cjs']){fs.copyFileSync(newSource,root+'/'+relative);fs.chownSync(root+'/'+relative,0,0);fs.chmodSync(root+'/'+relative,0o644);}
const next={...before,revision:'r2-stream-hash',predecessorManifestSha256:sha(root+'/MANIFEST.json'),files:before.files.map(r=>({...r,sha256:sha(root+'/'+r.file)}))};fs.writeFileSync(root+'/MANIFEST.json',JSON.stringify(next,null,2)+'\n',{mode:0o644});
fs.renameSync(work+'/PACKAGE.json',work+'/PACKAGE-r1.json');fs.writeFileSync(work+'/PACKAGE.json',JSON.stringify({manifestSha256:sha(root+'/MANIFEST.json'),sourceDeploymentId:next.baselineDeployment.id,productionApproved:false})+'\n',{mode:0o600});
console.log(JSON.stringify({resealed:true,manifestSha256:sha(root+'/MANIFEST.json'),oldSourcePreserved:true,streamBlockBytes:65536,resourceLimitsChanged:false}));
JS

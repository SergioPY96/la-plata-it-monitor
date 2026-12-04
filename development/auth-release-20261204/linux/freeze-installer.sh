set -euo pipefail
test "$(hostname)" = monitor-phase11-lab
test "$(cat /sys/class/dmi/id/sys_vendor)" = QEMU
sudo node <<'JS'
const fs=require('fs'),crypto=require('crypto'),root='/opt/la-plata-it-monitor-pilot/candidates/auth-release-r1',work='/var/lib/la-plata-it-monitor-pilot/auth-release-rehearsal',source='/home/lab/auth-release-input/development/auth-release-20261204/linux';const sha=f=>crypto.createHash('sha256').update(fs.readFileSync(f)).digest('hex'),before=JSON.parse(fs.readFileSync(root+'/MANIFEST.json'));
for(const r of before.files)if(sha(root+'/'+r.file)!==r.sha256)throw Error('package_changed');fs.cpSync(root,work+'/candidate-r4-preserved',{recursive:true,errorOnExist:true,force:false});
fs.writeFileSync(root+'/update.cjs',fs.readFileSync(source+'/update.cjs'),{mode:0o644});
const p=JSON.parse(fs.readFileSync(root+'/release/package.json')),lock=JSON.parse(fs.readFileSync(root+'/release/package-lock.json'));p.version='6.5.42-auth.20261204.5';lock.version=p.version;lock.packages[''].version=p.version;fs.writeFileSync(root+'/release/package.json',JSON.stringify(p,null,2)+'\n');fs.writeFileSync(root+'/release/package-lock.json',JSON.stringify(lock,null,2)+'\n');
const next={...before,revision:'r5-protected-cli',version:p.version,predecessorManifestSha256:sha(root+'/MANIFEST.json'),files:before.files.map(r=>({...r,sha256:sha(root+'/'+r.file)}))};fs.writeFileSync(root+'/MANIFEST.json',JSON.stringify(next,null,2)+'\n',{mode:0o644});fs.renameSync(work+'/PACKAGE.json',work+'/PACKAGE-r4.json');fs.writeFileSync(work+'/PACKAGE.json',JSON.stringify({manifestSha256:sha(root+'/MANIFEST.json'),sourceDeploymentId:next.baselineDeployment.id,productionApproved:false})+'\n',{mode:0o600});
const update=require(root+'/update.cjs');update.packageCheck(sha(root+'/MANIFEST.json'));const check=update.preflight(sha(root+'/MANIFEST.json'));console.log(JSON.stringify({version:next.version,manifestSha256:sha(root+'/MANIFEST.json'),preflight:true,sourceSchema:check.settings.migrations.length,sourceRelease:check.deployment.id}));
JS

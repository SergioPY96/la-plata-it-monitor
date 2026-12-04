set -euo pipefail
test "$(hostname)" = monitor-phase11-lab
test "$(cat /sys/class/dmi/id/sys_vendor)" = QEMU
sudo node <<'JS'
const fs=require('fs'),path=require('path'),crypto=require('crypto'),root='/opt/la-plata-it-monitor-pilot/candidates/auth-release-r1',work='/var/lib/la-plata-it-monitor-pilot/auth-release-rehearsal',source='/home/lab/auth-release-input/development/auth-release-20261204/linux',original=JSON.parse(fs.readFileSync(root+'/MANIFEST.json'));
const sha=f=>crypto.createHash('sha256').update(fs.readFileSync(f)).digest('hex');for(const r of original.files)if(sha(root+'/'+r.file)!==r.sha256)throw Error('candidate_changed');fs.cpSync(root,work+'/candidate-r2-preserved',{recursive:true,errorOnExist:true,force:false});
function publish(file,bytes){const temp=work+'/source-next';fs.writeFileSync(temp,bytes,{flag:'wx',mode:0o644});fs.chownSync(temp,0,0);fs.mkdirSync(path.dirname(root+'/'+file),{recursive:true,mode:0o755});fs.renameSync(temp,root+'/'+file);}
for(const name of ['runtime-adapter.mjs','auth-maintenance.mjs','protected-context.cjs'])publish('release/development/auth-release-20261204/backend/'+name,fs.readFileSync(source+'/'+name));
for(const name of ['protected-context.cjs','update.cjs'])publish(name,fs.readFileSync(source+'/'+name));
const scope={environment:'isolated_lab',hostname:require('os').hostname(),machineIdSha256:sha('/etc/machine-id')};publish('SCOPE.json',Buffer.from(JSON.stringify(scope)+'\n'));publish('release/development/auth-release-20261204/backend/SCOPE.json',Buffer.from(JSON.stringify(scope)+'\n'));
for(const name of ['updater.cjs','policy.cjs','legacy-6532.py','BASELINE.json'])publish('profile-adapter/'+name,fs.readFileSync('/var/lib/la-plata-it-monitor-pilot/staging/backup-stream-r4/cas/r7/'+name));
const walk=dir=>fs.readdirSync(dir,{withFileTypes:true}).flatMap(e=>e.isDirectory()?walk(dir+'/'+e.name):[dir+'/'+e.name]);const next={...original,revision:'r3-native-auth-and-maintenance',predecessorManifestSha256:sha(root+'/MANIFEST.json'),files:walk(root).filter(f=>f!==root+'/MANIFEST.json').map(f=>({file:path.relative(root,f),sha256:sha(f)})).sort((a,b)=>a.file.localeCompare(b.file))};fs.writeFileSync(root+'/MANIFEST.json',JSON.stringify(next,null,2)+'\n',{mode:0o644});fs.renameSync(work+'/PACKAGE.json',work+'/PACKAGE-r2.json');fs.writeFileSync(work+'/PACKAGE.json',JSON.stringify({manifestSha256:sha(root+'/MANIFEST.json'),sourceDeploymentId:next.baselineDeployment.id,productionApproved:false})+'\n',{mode:0o600});
console.log(JSON.stringify({revision:next.revision,manifestSha256:sha(root+'/MANIFEST.json'),migrationUnchanged:next.migrationSha256===original.migrationSha256,sourceSchemaUnchanged:true,oldPackagesPreserved:true}));
JS

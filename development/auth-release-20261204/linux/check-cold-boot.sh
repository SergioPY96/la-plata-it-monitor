set -euo pipefail
test "$(hostname)" = monitor-phase11-lab
test "$(cat /sys/class/dmi/id/sys_vendor)" = QEMU
sudo node <<'JS'
const fs=require('fs'),assert=require('assert/strict'),D='/opt/la-plata-it-monitor-pilot/candidates/auth-release-r1',U=require(D+'/update.cjs'),C=require(D+'/protected-context.cjs'),W=U.WORK;
C.native();const b=JSON.parse(fs.readFileSync(W+'/BOOT-BEFORE.json')),bootId=fs.readFileSync('/proc/sys/kernel/random/boot_id','utf8').trim();assert.notEqual(bootId,b.bootId);C.guard();assert.equal(U.A.state().id,b.deployment.id);assert.deepEqual(U.A.legacy('settings'),b.settings);const health=U.A.legacy('health_wait');assert.equal(health.ready,true);assert.equal(health.scheduler_status,'active');assert.equal(health.tlsVerified,true);const units=U.A.unitStates();assert.ok(Object.values(units).every(v=>v.active==='active'&&v.enabled==='enabled'));const p={at:new Date().toISOString(),passed:true,coldBoot:true,bootIdChanged:true,packageManifestSha256:U.A.state().authPackageManifestSha256,guardian:true,https:true,scheduler:true,units,settingsPreserved:true,productionModified:false};fs.writeFileSync(W+'/POST-BOOT-VERIFIED.json',JSON.stringify(p,null,2),{flag:'wx',mode:0o600});console.log(JSON.stringify(p));
JS

const test=require('node:test'),assert=require('node:assert/strict');
const fs=require('node:fs'),crypto=require('node:crypto'),path=require('node:path');
const U=require('./updater.cjs');
const manifest=require('./package-r3/MANIFEST.json');
function installed(overrides={}){
 const migrations=manifest.files.filter(x=>/^release\/database\/migrations\//.test(x.file)&&x.file.endsWith('.sql')).slice(0,18).map(x=>({name:x.file.split('/').at(-1),checksum:x.sha256}));
 return {profileStage:'6.5.18',migrations,pilotPolicyHash:'a'.repeat(64),hostApprovalHash:'b'.repeat(64),toolingHash:'c'.repeat(64),unitHash:'d'.repeat(64),tlsHash:'e'.repeat(64),nftHash:'f'.repeat(64),inventoryHash:'1'.repeat(64),monitoringStateHash:'2'.repeat(64),monitoringEnabled:false,enabledDeviceCount:24,branchEnabledCount:22,deviceCount:24,checkCount:912,incidentCount:3,credentialCount:1,dataFingerprint:'3'.repeat(64),...overrides};
}
test('6542 update plan acepta exclusivamente perfil 6518 y migracion 018 a 019',()=>{const p=U.buildPlan(installed(),manifest);assert.equal(p.from,U.EXPECTED_FROM);assert.equal(p.to,U.EXPECTED_TO);assert.equal(p.toSha256,U.EXPECTED_TO_SHA);assert.equal(p.preserveEnabledState,true);assert.match(p.rollback,/retain additive migration/);});
test('6542 el expediente transporta el actualizador y su hash, sin declarar adaptador de producción inexistente',()=>{const root=path.dirname(require.resolve('./package-r3/MANIFEST.json')),file=path.join(root,manifest.updater.file),actual=crypto.createHash('sha256').update(fs.readFileSync(file)).digest('hex');assert.equal(actual,manifest.updater.sha256);assert.equal(manifest.updater.productionAdapterIncluded,false);});
test('6542 update plan rechaza perfil, historial, checksum y migrations extra',()=>{
 assert.throws(()=>U.buildPlan(installed({profileStage:'6.5.17'}),manifest),/unsupported_installed_profile/);
 assert.throws(()=>U.buildPlan(installed({migrations:installed().migrations.slice(0,17)}),manifest),/installed_schema_not_018/);
 const bad=installed();bad.migrations[4]={...bad.migrations[4],checksum:'0'.repeat(64)};assert.throws(()=>U.buildPlan(bad,manifest),/migration_history_mismatch/);
 assert.throws(()=>U.buildPlan(installed(),{...manifest,monitoringDefaultsChanged:true}),/release_metadata_mismatch/);
});
test('6542 revalidates exact state y no cambia policy/inventario/monitoreo tras upgrade',()=>{
 const before=installed(),plan=U.buildPlan(before,manifest),after={...before,migrations:[...before.migrations,{name:U.EXPECTED_TO,checksum:U.EXPECTED_TO_SHA}]};
 assert.doesNotThrow(()=>U.assertPreserved(before,after,plan));
 for(const key of ['pilotPolicyHash','hostApprovalHash','toolingHash','unitHash','tlsHash','nftHash','inventoryHash','monitoringStateHash','monitoringEnabled','enabledDeviceCount','branchEnabledCount','deviceCount','checkCount','incidentCount','credentialCount'])assert.throws(()=>U.assertPreserved(before,{...after,[key]:typeof before[key]==='boolean'?!before[key]:before[key]+1},plan),key);
});
test('6542 exige backup restaurado y verificado antes de detener el servicio',async()=>{
 const plan=U.buildPlan(installed(),manifest),calls=[];const ops={snapshot:async()=>({...installed(),dataFingerprint:'3'.repeat(64)}),verifyBackupAndRestore:async()=>({verified:false}),stopService:async()=>calls.push('stop')};
 await assert.rejects(()=>U.execute(plan,ops),/backup_restore_not_verified/);assert.deepEqual(calls,[]);
});
test('6542 ejecuta orden protegido: backup/restore, pausa, migracion, cambio atomico, inicio y salud',async()=>{
 const before=installed(),plan=U.buildPlan(before,manifest),calls=[];let current='old';const after={...before,migrations:[...before.migrations,{name:U.EXPECTED_TO,checksum:U.EXPECTED_TO_SHA}]};
 const ops={snapshot:async()=>calls.includes('switched')?after:before,verifyBackupAndRestore:async()=>{calls.push('backup_restore');return {verified:true,sourceFingerprint:before.dataFingerprint,restoredFingerprint:before.dataFingerprint};},stopService:async()=>calls.push('stop'),applyMigration:async(name,sha)=>{calls.push('migrate');return {name,checksum:sha};},switchReleaseAtomically:async()=>{calls.push('switch');current='new';calls.push('switched');},startService:async()=>calls.push('start'),healthCheck:async()=>calls.push('health')};
 const result=await U.execute(plan,ops);assert.equal(current,'new');assert.deepEqual(calls,['backup_restore','stop','migrate','switch','switched','start','health']);assert.equal(result.monitoringStatePreserved,true);
});
test('6542 falla salud y vuelve al release anterior sin borrar migration 019',async()=>{
 const before=installed(),plan=U.buildPlan(before,manifest),calls=[];let current='old',migration='018';
 const ops={snapshot:async()=>migration==='019'?{...before,migrations:[...before.migrations,{name:U.EXPECTED_TO,checksum:U.EXPECTED_TO_SHA}]}:before,verifyBackupAndRestore:async()=>({verified:true,sourceFingerprint:before.dataFingerprint,restoredFingerprint:before.dataFingerprint}),stopService:async()=>calls.push('stop'),applyMigration:async(name,sha)=>{migration='019';calls.push('migrate');return {name,checksum:sha};},switchReleaseAtomically:async()=>{current='new';calls.push('switch');},startService:async()=>{calls.push('start');if(current==='old'&&migration==='019')return;},healthCheck:async()=>{calls.push('health');if(current==='new')throw Error('simulated_readiness_failure');},restorePreviousReleaseAtomically:async()=>{current='old';calls.push('rollback')}};
 await assert.rejects(()=>U.execute(plan,ops),/upgrade_failed:simulated_readiness_failure/);assert.equal(current,'old');assert.equal(migration,'019');assert.deepEqual(calls,['stop','migrate','switch','start','health','stop','rollback','start']);
});

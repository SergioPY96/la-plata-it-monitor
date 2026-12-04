const test=require('node:test'),assert=require('node:assert/strict'),fs=require('node:fs'),path=require('node:path'),crypto=require('node:crypto');
const root=path.resolve(__dirname,'../../..'),dir=root+'/artifacts/la-plata-linux-pilot-cas-20261128-r1-final',base=root+'/artifacts/la-plata-linux-phase11-019-020-20261126-r7';
const read=p=>JSON.parse(fs.readFileSync(p,'utf8')),hash=p=>crypto.createHash('sha256').update(fs.readFileSync(p)).digest('hex'),m=read(dir+'/MANIFEST.json');
test('delivery is the installed r7 runtime plus only CAS code and release version metadata',()=>{
 const old=read(base+'/MANIFEST.json'),previous=new Map(old.files.map(r=>[r.file,r.sha256]));
 const changed=m.files.filter(r=>previous.get(r.file)!==r.sha256).map(r=>r.file).sort();
 assert.deepEqual(changed,['release/backend/src/monitoring/configuration-version.js','release/backend/src/monitoring/service.js','release/backend/src/routes/monitoring.js','release/node_modules/.package-lock.json','release/package-lock.json','release/package.json'].sort());
 assert.equal(old.files.filter(r=>!m.files.some(n=>n.file===r.file&&n.sha256===r.sha256)&&!changed.includes(r.file)).length,0);
 assert.equal(m.files.length,898);assert.equal(m.support.length,13);
 for(const name of ['monitoring/service.js','routes/monitoring.js','monitoring/configuration-version.js'])assert.equal(hash(dir+'/release/backend/src/'+name),hash(root+'/backend/src/'+name));
 for(const r of m.files.filter(r=>/^release\/(backend\/src|database\/migrations)\//.test(r.file)))assert.equal(hash(dir+'/'+r.file),hash(root+'/'+r.file.slice(8)),r.file);
});
test('all twenty SQL files and all locked dependencies remain identical to the approved baseline',()=>{
 const old=read(base+'/MANIFEST.json');assert.deepEqual(m.files.filter(r=>r.file.startsWith('release/database/migrations/')),old.files.filter(r=>r.file.startsWith('release/database/migrations/')));
 for(const r of old.files.filter(r=>r.file.startsWith('release/node_modules/')&&!r.file.endsWith('/.package-lock.json')))assert.equal(hash(dir+'/'+r.file),r.sha256,r.file);
 assert.equal(m.schema,20);assert.equal(m.intervalsChanged,false);assert.equal(m.securityToolsReplaced,false);assert.equal(m.productionDeploymentApproved,false);
});
test('disabled observer support is complete and loads without credentials or a running timer',()=>{
 const observer=require(dir+'/pilot-disabled/observer.cjs'),client=require(dir+'/pilot-disabled/pilot-api.cjs');assert.equal(typeof observer.createObserver,'function');assert.equal(typeof client.createPilotIntervalClient,'function');
 const plan=read(dir+'/pilot-disabled/PLAN.json');assert.equal(plan.activationAuthorized,false);assert.deepEqual(plan.targets.map(x=>[x.deviceId,x.expectedIntervalSeconds,x.pilotIntervalSeconds]),[['5',900,300],['11',900,300]]);
 assert.equal(plan.durationSeconds,86400);
});
test('r5 approved source set and executable are preserved byte for byte',()=>{
 const source=read(root+'/design/alerts-production-20261127/SOURCE-MANIFEST.json');for(const r of source.files)assert.equal(hash(root+'/'+r.file),r.sha256,r.file);
 assert.equal(hash(root+'/artifacts/LaPlataITMonitor-visual-20261127-r5.exe'),'619776f532b009a4359c467cd35e4337cd430ceb19f084e2033785f3c8dcf3fc');
});

// Local verification of read-only native receipts. No network or production actions.
const fs=require('node:fs'),assert=require('node:assert/strict'),crypto=require('node:crypto'),path=require('node:path');
const dir=__dirname,root=path.resolve(dir,'../../..'),a=require('./EVIDENCIA.json');
const hash=p=>crypto.createHash('sha256').update(fs.readFileSync(p)).digest('hex');
const candidate='deployment/linux/pilot-latency-evidence-20261202/',manifest=require('../pilot-latency-evidence-20261202/DEV-MANIFEST.json');
for(const f of manifest.files)assert.equal(hash(path.join(root,candidate,f.file)),f.sha256,'candidate changed: '+f.file);
for(const [file,sha]of Object.entries(a.sourceHashes))assert.equal(hash(path.join(root,file)),sha,'native input changed: '+file);
const sorted=rows=>rows.slice().sort((x,y)=>Number(x.id)-Number(y.id));
for(const q of a.historicalQueries){
 assert.equal(q.status,0);assert.equal(q.data.length,2);const [old,next]=q.data;
 for(const r of [old,next]){assert.equal(r.identity.readonly,'on');assert.equal(r.identity.superuser,false);assert.equal(r.identity.role,'lp_monitor_pilot_backup');}
 assert.deepEqual(sorted(old.devices),sorted(next.devices.map(({latency_evidence,...row})=>row)));
 assert.deepEqual(old.configuration,next.configuration);
 for(const row of next.devices){assert.equal(row.latency_evidence.length,12);assert.ok(row.latency_evidence.every(e=>typeof e.id==='string'&&e.real_device_query===true));}
 assert.ok(Math.abs(next.devices.find(d=>d.id==='11').p95_ms-1018.05)<1e-8);
}
assert.deepEqual(a.before.hashes,a.after.hashes);assert.deepEqual(a.before.units,a.after.units);
assert.deepEqual(a.databaseBefore.data[0].intervals,a.databaseAfter.data[0].intervals);
assert.equal(a.databaseBefore.data[0].version.split('.')[0],'16');assert.match(a.nativeNode.stdout,/^v24\./);
assert.equal(a.nativeTests.status,0);for(const [name,count]of [['tests',61],['pass',61],['fail',0],['skipped',0]])assert.match(a.nativeTests.stdout,new RegExp('\\b'+name+' '+count+'\\b'));
assert.equal(a.queryPlan.status,0);assert.equal(a.before.guardian.ok,true);assert.equal(a.after.guardian.ok,true);
const config=a.historicalQueries[0].data[1].configuration;
for(const q of a.historicalQueries)assert.deepEqual(q.data[1].configuration,config);
const result={candidate:manifest.version,validatedAt:a.finishedAt,ubuntu:'24.04.4 LTS',node:a.nativeNode.stdout.trim(),postgresql:a.databaseBefore.data[0].version,nativeTests:{passed:61,failed:0,skipped:0},historicalWindows:3,pairedSqlElapsedMs:a.historicalQueries.map(q=>q.elapsedMs),sqlResultsEquivalent:true,configurationRows:config.length,enabledDVR:config.filter(d=>d.device_type==='dvr'&&d.enabled&&d.branch_enabled&&d.lifecycle_status==='active').length,intervals:a.databaseAfter.data[0].intervals,serviceStateUnchanged:true,protectedFilesUnchanged:true,productionInstalled:false,deviceQueries:0,technicalCompatibilityPassed:true,installationReady:false,remaining:['Protected package including latency-evidence.cjs, decision.cjs, observer.cjs and ops.cjs; new integrity manifest and verified rollback artifact','Deployment authorization; separate authorization to activate any pilot'],limits:'Native policy tests used in-memory synthetic adapters and historical files; no real restoration or deployment was executed.'};
fs.writeFileSync(path.join(dir,'RESULTADO.json'),JSON.stringify(result,null,2)+'\n');console.log(JSON.stringify(result,null,2));

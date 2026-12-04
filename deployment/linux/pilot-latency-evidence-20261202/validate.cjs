// Local regression entry point; no SSH, production executor or device requests.
const fs=require('node:fs'),path=require('node:path'),cp=require('node:child_process'),crypto=require('node:crypto'),assert=require('node:assert/strict');
const root=path.resolve(__dirname,'../../..'),hash=p=>crypto.createHash('sha256').update(fs.readFileSync(p)).digest('hex');
const manifestPath=path.join(root,'artifacts/pilot-observer-0103-20261130-r3/MANIFEST.json'),manifest=JSON.parse(fs.readFileSync(manifestPath));
for(const entry of manifest.files)assert.equal(hash(path.join(path.dirname(manifestPath),entry.file)),entry.sha256,'historical artifact changed: '+entry.file);
const baselineFiles=['decision.cjs','observer.cjs','atomic-store.cjs','PLAN.json'];
for(const name of baselineFiles)assert.equal(hash(path.join(root,'deployment/linux/five-minute-pilot-0103-20261128',name)),manifest.files.find(e=>e.file===name).sha256,'original source changed: '+name);
assert.equal(hash(path.join(root,'deployment/linux/pilot-operational-20261130/ops.cjs')),manifest.files.find(e=>e.file==='ops.cjs').sha256);
const timingDir=path.join(root,'deployment/linux/pilot-latency-diagnosis-20261202');
const recordedTimingHash=fs.readFileSync(path.join(timingDir,'SHA256SUMS.txt'),'utf8').split(/\r?\n/).find(line=>line.endsWith('  TIMINGS.json'))?.slice(0,64);
assert.equal(hash(path.join(timingDir,'TIMINGS.json')),recordedTimingHash,'historical timing evidence changed');
const files=['decision.test.cjs','observer.test.cjs','runtime.test.cjs','replay.test.cjs'].map(f=>path.join(__dirname,f));
files.push(...['decision.test.cjs','observer.test.cjs'].map(f=>path.join(root,'deployment/linux/five-minute-pilot-0103-20261128',f)));
const tests=cp.spawnSync(process.execPath,['--test',...files],{cwd:root,encoding:'utf8',windowsHide:true,timeout:60000});
fs.writeFileSync(__dirname+'/TESTS.log',tests.stdout+(tests.stderr||''));assert.equal(tests.status,0,'regression failed; see TESTS.log');
const count=name=>Number(new RegExp('^# '+name+' (\\d+)$','m').exec(tests.stdout)?.[1]);
const replay=require('./replay.cjs').analyze();fs.writeFileSync(__dirname+'/REPLAY.json',JSON.stringify(replay,null,2)+'\n');
const receipt={version:'pilot-observer-latency-evidence-20261202-dev1',at:new Date().toISOString(),node:process.version,tests:{total:count('tests'),passed:count('pass'),failed:count('fail'),skipped:count('skipped')},originalSourcesAndArtifactUnchanged:true,historicalSamples:replay.samples,productionContact:false,productionChanges:false,activation:false,nativeUbuntuPostgresql16Validated:false};
fs.writeFileSync(__dirname+'/VALIDATION.json',JSON.stringify(receipt,null,2)+'\n');console.log(JSON.stringify(receipt,null,2));

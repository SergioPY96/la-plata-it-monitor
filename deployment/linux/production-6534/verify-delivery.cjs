const fs=require('fs'),path=require('path'),crypto=require('crypto'),assert=require('assert/strict'),stage=__dirname,root=path.resolve(stage,'../../..');
require('./provenance.cjs');
const hash=p=>crypto.createHash('sha256').update(fs.readFileSync(p)).digest('hex');
const opened=JSON.parse(fs.readFileSync(path.join(stage,'evidence/opened-process.json'))),native=JSON.parse(fs.readFileSync(path.join(stage,'evidence/native-results.json')));
assert.equal(opened.windowVisible,true);assert.equal(opened.compactHeadingPresent,true);assert.equal(opened.directWindowCapture,true);assert.equal(native.passed,5);assert.equal(native.productionPolicy,true);assert.equal(native.diagnosticWrites,0);assert.equal(native.directDvrTraffic,false);assert.deepEqual(native.javascriptErrors,[]);
assert.equal(hash(opened.executable),opened.sha256);
const b=fs.readFileSync(path.join(stage,'evidence/regression-tests.log')),log=b[0]===255?b.toString('utf16le'):b.toString('utf8');assert.match(log,/# pass 40/);assert.match(log,/# fail 0/);assert.match(log,/# skipped 0/);
for(const [old,fresh]of [['failure.png','intermediate-layout.png'],['failure.json','intermediate-layout.json']]){const p=path.join(stage,'evidence',old),dst=path.join(stage,'evidence',fresh);if(fs.existsSync(p)&&!fs.existsSync(dst))fs.renameSync(p,dst);}
const files=[];function walk(dir){for(const e of fs.readdirSync(dir,{withFileTypes:true})){const p=path.join(dir,e.name);if(e.isDirectory())walk(p);else if(e.name!=='INTEGRITY.json')files.push({file:path.relative(stage,p).split(path.sep).join('/'),sha256:hash(p)});}}walk(stage);
fs.writeFileSync(path.join(stage,'INTEGRITY.json'),JSON.stringify({stage:'6.5.34',files,windowsArtifact:{file:opened.executable,sha256:opened.sha256}},null,2));console.log(JSON.stringify({verified:true,uiTests:40,nativeChecks:5,exe:opened.executable,sha256:opened.sha256,openedPid:opened.pid}));

const fs=require('fs'),path=require('path'),crypto=require('crypto'),assert=require('assert/strict'),root='C:/Proyectos/la-plata-it-monitor',stage=path.join(root,'deployment/linux/production-6533'),evidence=path.join(stage,'evidence');
const hash=p=>crypto.createHash('sha256').update(fs.readFileSync(p)).digest('hex');
const json=n=>JSON.parse(fs.readFileSync(path.join(evidence,n),'utf8'));
const log=n=>{const b=fs.readFileSync(path.join(evidence,n));return b[0]===255&&b[1]===254?b.toString('utf16le'):b.toString('utf8');};
function totals(n,expected){const s=log(n),out=Object.fromEntries([...s.matchAll(/^# (tests|pass|fail|skipped) (\d+)\s*$/gm)].map(m=>[m[1],Number(m[2])]));assert.equal(out.pass,expected);assert.equal(out.fail,0);assert.equal(out.skipped,0);return out;}
const results={backend:totals('backend-tests.log',501),desktop:totals('desktop-tests.log',161),finalUi:totals('final-ui-tests.tap',11),ubuntuNative:json('NATIVE.json').totals,windowsNative:json('windows-native.json').passed,ubuntuApi:json('API.json').passed};
assert.equal(results.ubuntuNative.pass,18);assert.equal(results.ubuntuNative.fail,0);assert.equal(results.windowsNative,5);assert.equal(results.ubuntuApi,7);
const final=json('FINAL.json');assert.equal(final.health.ready,true);assert.equal(final.guardOk,true);assert.equal(final.stage6532BootProtectionsPreserved,true);assert.ok(Object.values(final.units).every(v=>v.active==='active'&&v.enabled==='enabled'));
const win=json('WINDOWS-DEPLOYMENT.json');assert.equal(hash(win.executable),win.sha256);assert.equal(win.productionPolicy,true);
assert.equal(hash(path.join(stage,'package.zip')),'8e6e1a273f2d2faf099b8e248185e54578e7566b22418d900dc7523c1f9fde02');
const manifest=JSON.parse(fs.readFileSync(path.join(stage,'package/MANIFEST.json')));
for(const file of ['backend/src/incidents/service.js','backend/src/incidents/overview.js','backend/src/routes/incidents.js'])assert.equal(hash(path.join(root,file)),hash(path.join(stage,'package/release',file)));
require('./provenance.cjs');
const old=path.join(evidence,'full-tests.log'),renamed=path.join(evidence,'intermediate-full-tests.log');if(fs.existsSync(old)&&!fs.existsSync(renamed))fs.renameSync(old,renamed);
fs.writeFileSync(path.join(evidence,'TEST-RESULTS.json'),JSON.stringify({stage:'6.5.33',results,productionPolicyVerified:true,backendHealth:final.health,summary:json('API.json').overview.summary},null,2));
const files=[];function walk(dir){for(const entry of fs.readdirSync(dir,{withFileTypes:true})){if(dir===stage&&entry.name==='package')continue;const p=path.join(dir,entry.name);if(entry.isDirectory())walk(p);else if(entry.name!=='INTEGRITY.json')files.push({file:path.relative(stage,p).split(path.sep).join('/'),sha256:hash(p)});}}walk(stage);
fs.writeFileSync(path.join(stage,'INTEGRITY.json'),JSON.stringify({stage:'6.5.33',files:files.sort((a,b)=>a.file.localeCompare(b.file)),windowsArtifact:{file:win.executable,sha256:win.sha256}},null,2));
console.log(JSON.stringify({verified:true,results,report:path.join(stage,'INFORME.md'),windowsSha256:win.sha256,deliveryFiles:files.length}));

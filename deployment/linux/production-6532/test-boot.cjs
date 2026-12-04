const test=require('node:test'),assert=require('node:assert/strict'),fs=require('node:fs'),path=require('node:path'),os=require('node:os'),vm=require('node:vm');
const project=path.resolve(__dirname,'../../..'),tmp=fs.mkdtempSync(path.join(os.tmpdir(),'laplata-6532-'));
require(path.join(project,'backend/scripts/build-linux-6518.cjs')).render(project,tmp);
const p=JSON.parse(fs.readFileSync(path.join(tmp,'profile/policy.json'))),source=fs.readFileSync(path.join(tmp,'profile/storage.cjs'),'utf8');
test.after(()=>fs.rmSync(tmp,{recursive:true,force:true}));
const unit=n=>fs.readFileSync(path.join(tmp,'profile/units/la-plata-it-monitor-pilot'+n),'utf8');
test('network has bounded cold boot timeout, retries and online ordering',()=>{const s=unit('-network.service');assert.match(s,/TimeoutStartSec=180/);assert.match(s,/Restart=on-failure/);assert.match(s,/Wants=network-online.target/);assert.match(s,/StartLimitBurst=3/);assert.match(s,/CPUQuota=5%/);});
test('guard pulls PostgreSQL and retains fail-closed action',()=>{const s=unit('-guard.service');assert.match(s,/Requires=postgresql@16-main.service/);assert.match(s,/After=postgresql@16-main.service/);assert.match(s,/TimeoutStartSec=180/);assert.match(s,/OnFailure=la-plata-it-monitor-pilot-block.service/);assert.match(s,/MemoryMax=96M/);assert.match(s,/CPUQuota=5%/);});
test('backend restores backup timer and keeps attestation gate',()=>{const s=unit('.service');assert.match(s,/Wants=.*la-plata-it-monitor-pilot-backup.timer/);assert.match(s,/Requires=postgresql@16-main.service la-plata-it-monitor-pilot-network.service/);assert.match(s,/guard.cjs attestation/);assert.match(s,/BindsTo=la-plata-it-monitor-pilot-guard.timer/);assert.match(s,/MemoryMax=512M/);});
test('backup remains persistent; guard cadence and capacity limits preserved',()=>{assert.match(unit('-backup.timer'),/Persistent=true/);assert.match(unit('-guard.timer'),/OnUnitInactiveSec=60s/);assert.equal(p.storage.scanDeadlineMs,60000);assert.equal(p.storage.maxScanEntries,100000);assert.equal(p.attestationMaxAgeSeconds,240);assert.equal(p.storage.minimumFreeGiB,12);assert.equal(p.storage.areas.application.stopGiB,1.7);});
function scanner({symlink=false,mode=0o644,dev=1,delay=0}={}){
 let time=0;const f={lstatSync(name){time+=delay;return {dev:name==='/root'?1:dev,uid:0,mode:name==='/root'?0o755:mode,ino:name==='/root'?1:2,size:10,blocks:1,isDirectory:()=>name==='/root',isFile:()=>name!=='/root',isSymbolicLink:()=>name!=='/root'&&symlink};},readdirSync(){return ['a','b'];},realpathSync(){return '/approved';}};
 const m={exports:{}};vm.runInNewContext(source,{require:n=>n==='node:fs'?f:n==='./policy.json'?p:n==='node:path'?path.posix:require(n),module:m,process:{hrtime:{bigint:()=>BigInt(time)*1000000n}}});return m.exports;
}
test('scan counts shared inode once and allocated bytes',()=>assert.equal(scanner().scan('/root',{immutable:true}),512));
test('entry cap fails closed with distinct diagnostics',()=>assert.throws(()=>scanner().scan('/root',{maxEntries:1}),e=>e.message==='scan_limit'&&e.scanFailure.kind==='queue'));
test('monotonic deadline fails closed with measured elapsed time',()=>assert.throws(()=>scanner({delay:31000}).scan('/root'),e=>e.message==='scan_limit'&&e.scanFailure.kind==='deadline'&&e.scanFailure.elapsedMs>60000));
test('unexpected symlinks still rejected',()=>assert.throws(()=>scanner({symlink:true}).scan('/root'),/unexpected_link/));
test('only approved root-owned selector is accepted',()=>assert.equal(scanner({symlink:true}).scan('/root',{links:{'/root/a':'/approved','/root/b':'/approved'}}),0));
test('cross-device entries still rejected',()=>assert.throws(()=>scanner({dev:2}).scan('/root'),/unexpected_storage_entry/));
test('writable immutable files still rejected',()=>assert.throws(()=>scanner({mode:0o666}).scan('/root',{immutable:true}),/unsafe_immutable_file/));
test('storage exhaustion remains blocking',()=>{const s=scanner();assert.equal(s.evaluate({freeBytes:1,freeInodes:1}).ok,false);});
test('guard publishes scan metadata without weakening reason',()=>{const s=fs.readFileSync(path.join(tmp,'profile/guard.cjs'),'utf8');assert.match(s,/if\(error.scanFailure\)result.scanFailure=error.scanFailure/);assert.match(s,/'scan_limit'/);});

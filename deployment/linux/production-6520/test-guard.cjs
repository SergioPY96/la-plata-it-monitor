const test=require('node:test'),assert=require('node:assert/strict'),fs=require('node:fs'),vm=require('node:vm'),crypto=require('node:crypto'),path=require('node:path');
const source=fs.readFileSync(path.join(__dirname,'guard-reviewed.cjs'),'utf8');
const policy=require('../../../artifacts/la-plata-linux-6518-r3/linux/production-6518/profile/policy.json');
const M=require('../production-6518/manual.cjs');const hash=b=>crypto.createHash('sha256').update(b).digest('hex');
function context({backup=true,badHash=false,expired=false,stale=false,missing=false}={}){
 const ref={version:1,phase:'manual_pilot',transport:'blocked',approvalReference:'FIXTURE6520',expiresAt:new Date(Date.now()+(expired?-1000:3600000)).toISOString()};const privateData=Buffer.from(JSON.stringify(ref)),adminData=Buffer.from(JSON.stringify({...ref,uid:999,ioDevice:'8:0'})),policyData=Buffer.from(JSON.stringify(policy));
 const row={ok:true,ioDevice:'8:0',policySha256:hash(policyData),pilotPolicyHash:hash(privateData),hostApprovalHash:hash(adminData)};if(badHash){if(backup)row.hostApprovalHash='0'.repeat(64);else row.pilotPolicyHash='0'.repeat(64);}if(missing)delete row.hostApprovalHash;
 const reads=[];const fakeFs={readFileSync(p){reads.push(p);if(p.endsWith('/host-approval.json'))return adminData;if(p.endsWith('/pilot.json')){if(backup)throw Error('EACCES: PRIVATE intentionally inaccessible');return privateData;}if(p.endsWith('/status.json'))return Buffer.from(JSON.stringify(row));if(p==='/virtual/profile/policy.json')return policyData;throw Error('Unexpected read '+p);}};
 const requireMock=name=>{if(name==='node:fs')return fakeFs;if(name==='./storage.cjs')return {securePath(){return {mtimeMs:Date.now()-(stale?121000:0)};}};if(name==='./network.cjs')return {};if(name==='./limits.cjs')return {self(unit,device){assert.equal(device,'8:0');}};if(name==='./policy.json')return policy;if(name==='../manual.cjs')return M;return require(name);};
 const module={exports:{}};vm.runInNewContext(source,{require:requireMock,module,exports:module.exports,__dirname:'/virtual/profile',process,console,Buffer});return {guard:module.exports,reads};
}
test('backup validates admin approval without reading inaccessible PRIVATE',()=>{const c=context();assert.equal(c.guard.attestation('la-plata-it-monitor-pilot-backup.service').preflightVerified,true);assert.ok(!c.reads.some(p=>p.endsWith('/pilot.json')));});
test('backup rejects changed approval hash',()=>assert.throws(()=>context({badHash:true}).guard.attestation('la-plata-it-monitor-pilot-backup.service')));
test('backup rejects expired approval',()=>assert.throws(()=>context({expired:true}).guard.attestation('la-plata-it-monitor-pilot-backup.service')));
test('backup rejects old attestation missing host hash',()=>assert.throws(()=>context({missing:true}).guard.attestation('la-plata-it-monitor-pilot-backup.service')));
test('backup rejects stale attestation',()=>assert.throws(()=>context({stale:true}).guard.attestation('la-plata-it-monitor-pilot-backup.service')));
test('backend keeps PRIVATE hash verification',()=>{const c=context({backup:false});assert.equal(c.guard.attestation().preflightVerified,true);assert.ok(c.reads.some(p=>p.endsWith('/pilot.json')));assert.throws(()=>context({backup:false,badHash:true}).guard.attestation());});

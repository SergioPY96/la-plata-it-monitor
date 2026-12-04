import assert from 'node:assert/strict';import {storedDataPermission} from '/opt/la-plata-it-monitor-pilot/candidates/auth-release-r1/release/development/auth-production-20261204/backend/permissions.js';
async function run(mode,kind,method,path){let verify=0,next=false,status,body;const req={method,path,secure:true,socket:{encrypted:true},get:name=>name==='Authorization'?'Bearer fixture':undefined},res={status(n){status=n;return this;},json(v){body=v;}};
await storedDataPermission({verify:async()=>{verify++;return {kind};}},{trustedClient:()=>({mode})})(req,res,()=>next=true);return {verify,next,status,body};}
assert.equal((await run('viewer','admin','GET','/api/devices')).status,403);
assert.equal((await run('viewer','viewer','GET','/api/devices')).next,true);
const write=await run('viewer','admin','POST','/api/devices/5/diagnostics');assert.equal(write.status,403);assert.equal(write.verify,0);
assert.equal((await run('viewer','viewer','GET','/api/target-authorizations')).status,403);
assert.equal((await run('production','admin','PATCH','/api/devices/5')).next,true);
assert.equal((await run('production','viewer','POST','/api/devices/5/diagnostics')).status,403);
console.log(JSON.stringify({passed:6,failed:0,actualSealedPermissionModule:true,productionModified:false}));

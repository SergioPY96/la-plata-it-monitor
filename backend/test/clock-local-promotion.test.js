import test from 'node:test';import assert from 'node:assert/strict';import fs from 'node:fs';import {createRequire} from 'node:module';
const require=createRequire(import.meta.url),root=new URL('../../deployment/linux/clock-local-review/',import.meta.url),load=n=>JSON.parse(fs.readFileSync(new URL(n,root)));
test('local-clock publication requires exactly two distinct, natively tested existing modules and unchanged security evidence',t=>{
 const {validatePatch}=require('../../deployment/linux/clock-local-review/promote.cjs'),patch=load('PATCH.json'),receipt=load('NATIVE.json');t.mock.method(Date,'now',()=>Date.parse(receipt.at)+1000);
 validatePatch(patch,receipt);
 for(const bad of [patch.slice(1),[patch[0],patch[0]],[...patch,patch[0]],patch.map((p,i)=>i?p:{...p,file:'backend/src/monitoring/service.js'}),patch.map((p,i)=>i?p:{...p,beforeSha256:null}),patch.map((p,i)=>i?p:{...p,content:p.content+'tamper'})])assert.throws(()=>validatePatch(bad,receipt));
 for(const bad of [{...receipt,privateNetwork:false},{...receipt,productionModified:true},{...receipt,totals:{...receipt.totals,skipped:1}},{...receipt,at:new Date(Date.now()-86400001).toISOString()}])assert.throws(()=>validatePatch(patch,bad));
});

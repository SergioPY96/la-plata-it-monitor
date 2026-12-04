import test from 'node:test';import assert from 'node:assert/strict';import fs from 'node:fs';import {createRequire} from 'node:module';import {fileURLToPath} from 'node:url';import path from 'node:path';
const require=createRequire(import.meta.url),dir=fileURLToPath(new URL('../../deployment/linux/dvr-administration-review/',import.meta.url));
test('DVR code-only promotion pins native results, exact scope and only one explicit new file',t=>{
 const promote=require(path.join(dir,'promote.cjs')),patch=JSON.parse(fs.readFileSync(path.join(dir,'PATCH.json'))),receipt=JSON.parse(fs.readFileSync(path.join(dir,'NATIVE.json')));
 t.mock.method(Date,'now',()=>Date.parse(receipt.at)+1000);
 promote.validatePatch(patch,receipt);assert.equal(patch.filter(p=>p.beforeSha256===null).length,1);
 assert.throws(()=>promote.validatePatch(patch.slice(1),receipt));assert.throws(()=>promote.validatePatch(patch.map((p,i)=>i?p:{...p,beforeSha256:null}),receipt));
 assert.throws(()=>promote.validatePatch(patch.map((p,i)=>i?p:{...p,content:p.content+'changed'}),receipt));
 for(const change of [{privateNetwork:false},{temporaryClusterRemoved:false},{productionModified:true},{passed:false},{totals:{...receipt.totals,skipped:1}}])assert.throws(()=>promote.validatePatch(patch,{...receipt,...change}));
 const code=fs.readFileSync(path.join(dir,'promote.cjs'),'utf8');assert.ok(code.includes('migrate:async()=>{}'));assert.ok(code.includes('rollbackRetainingSchema:async()=>'));assert.ok(code.includes("require(WORK+'/verify-api.cjs').verify()"));assert.ok(code.includes("files.push({file:'release/'+p.file,sha256:hash(p.content)})"));
});

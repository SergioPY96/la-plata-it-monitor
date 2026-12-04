import test from 'node:test';import assert from 'node:assert/strict';import fs from 'node:fs';import os from 'node:os';import path from 'node:path';import {createRequire} from 'node:module';import {fileURLToPath} from 'node:url';
const require=createRequire(import.meta.url),revision=require('../scripts/verify-dvr-administration-revision.cjs'),project=fileURLToPath(new URL('../../',import.meta.url));
test('DVR inventory provenance preserves pinned predecessors and rejects tampered source, snapshot and prior evidence',()=>{
 const dir=fs.mkdtempSync(path.join(os.tmpdir(),'laplata-dvr-inventory-proof-'));
 try{
  for(const[file,p]of Object.entries(revision.pins)){
   const next=file==='frontend/index.html'?require('../scripts/verify-clock-local-revision.cjs').pin:null;
   const files=[file,'deployment/linux/dvr-administration-review/baseline/'+p.snapshot,'deployment/linux/dvr-administration-review/SOURCE-CHANGES.json',...p.dependencies.map(x=>x.file),...(next?['deployment/linux/clock-local-review/SOURCE-CHANGES.json','deployment/linux/clock-local-review/baseline/frontend__index.html',...next.dependencies.map(x=>x.file)]:[])];
   for(const f of files){fs.mkdirSync(path.dirname(path.join(dir,f)),{recursive:true});const current=require('../scripts/verify-visual-dev-revision.cjs').pins[f];fs.copyFileSync(path.join(project,current?current.snapshot:f),path.join(dir,f));}
   const base={file,sha256:p.base};assert.equal(revision.approved(dir,base),true);
   for(const f of files){const target=path.join(dir,f),before=fs.readFileSync(target);fs.appendFileSync(target,'tampered');assert.equal(revision.approved(dir,base),false);fs.writeFileSync(target,before);}
   assert.equal(revision.approved(dir,{file,sha256:'0'.repeat(64)}),false);
  }
  assert.equal(revision.approved(dir,{file:'backend/src/server.js',sha256:'0'.repeat(64)}),false);
 }finally{const resolved=path.resolve(dir),parent=path.resolve(os.tmpdir());if(path.dirname(resolved)!==parent||!path.basename(resolved).startsWith('laplata-dvr-inventory-proof-'))throw Error('Unexpected cleanup path');fs.rmSync(resolved,{recursive:true,force:true});}
});

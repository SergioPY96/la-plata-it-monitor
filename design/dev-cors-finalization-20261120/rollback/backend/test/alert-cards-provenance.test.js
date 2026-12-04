import test from 'node:test';import assert from 'node:assert/strict';import fs from 'node:fs';import path from 'node:path';import os from 'node:os';import {createRequire} from 'node:module';import {fileURLToPath} from 'node:url';
const require=createRequire(import.meta.url),revision=require('../scripts/verify-alert-cards-revision.cjs'),project=fileURLToPath(new URL('../../',import.meta.url)),proof=JSON.parse(fs.readFileSync(path.join(project,'deployment/linux/production-6516/CHANGES.json')));
test('reviewed alert UI and explicit history-browser interaction keep exact original and predecessor hashes',()=>{
 // The current index has a subsequent, independently pinned DVR inventory revision.
 // Its exact predecessor and unchanged prior approvals are checked transitively.
 assert.equal(require('../scripts/verify-dvr-administration-revision.cjs').approved(project,proof.files.find(f=>f.file==='frontend/index.html')),true);
 assert.equal(revision.approved(project,proof.files.find(f=>f.file==='desktop/test/replacement-e2e.test.js')),true);
 assert.equal(revision.approved(project,{file:'backend/src/server.js',sha256:'0'.repeat(64)}),false);
});
test('UI provenance rejects altered bytes, review records and prior authorizations',()=>{
 const root=fs.mkdtempSync(path.join(os.tmpdir(),'laplata-alert-provenance-')),files=['frontend/index.html','deployment/linux/alert-cards-review/SOURCE-CHANGES.json','deployment/linux/clock-five-minute-review/SOURCE-CHANGES.json'];
 try{for(const file of files){fs.mkdirSync(path.dirname(path.join(root,file)),{recursive:true});fs.copyFileSync(path.join(project,file==='frontend/index.html'?'deployment/linux/camera-recording-review/baseline/index.html':file),path.join(root,file));}const base=proof.files.find(f=>f.file===files[0]);assert.equal(revision.approved(root,base),true);fs.appendFileSync(path.join(root,files[0]),'tampered');assert.equal(revision.approved(root,base),false);fs.copyFileSync(path.join(project,'deployment/linux/camera-recording-review/baseline/index.html'),path.join(root,files[0]));const p=path.join(root,files[1]),review=JSON.parse(fs.readFileSync(p));fs.writeFileSync(p,JSON.stringify({...review,backendChanged:true}));assert.equal(revision.approved(root,base),false);fs.writeFileSync(p,JSON.stringify(review));const priorPath=path.join(root,files[2]),prior=JSON.parse(fs.readFileSync(priorPath));fs.writeFileSync(priorPath,JSON.stringify({...prior,authorization:'UNAPPROVED'}));assert.equal(revision.approved(root,base),false);
 }finally{fs.rmSync(root,{recursive:true,force:true});}
});

import test from 'node:test';import assert from 'node:assert/strict';import fs from 'node:fs';import path from 'node:path';import os from 'node:os';import {fileURLToPath} from 'node:url';import {createRequire} from 'node:module';
const require=createRequire(import.meta.url),revision=require('../scripts/verify-native-test-revision.cjs'),verifier=require('../scripts/verify-client-provenance.cjs'),project=fileURLToPath(new URL('../../',import.meta.url));
test('provenance: reviewed 65-device fixture revision follows the original 6516→6541→r5 hashes',()=>{
 const base=JSON.parse(fs.readFileSync(path.join(project,'deployment/linux/production-6516/CHANGES.json'))).files.find(f=>f.file==='backend/test/monitoring-65.integration.test.js');assert.equal(revision.approved(project,base),true);assert.equal(verifier.verify(project).stage,'6.5.16');
});
test('provenance: a different source, modified test or altered review record never gains approval',()=>{
 const root=fs.mkdtempSync(path.join(os.tmpdir(),'laplata-reviewed-test-'));
 try{
  const paths=['backend/test/monitoring-65.integration.test.js','deployment/linux/production-6541/SOURCE-CHANGES.json','deployment/linux/production-6542-r5/TEST-CHANGES.json'];for(const p of paths){fs.mkdirSync(path.dirname(path.join(root,p)),{recursive:true});fs.copyFileSync(path.join(project,p),path.join(root,p));}
  const base=JSON.parse(fs.readFileSync(path.join(project,'deployment/linux/production-6516/CHANGES.json'))).files.find(f=>f.file===paths[0]);
  assert.equal(revision.approved(root,base),true);assert.equal(revision.approved(root,{...base,file:'backend/src/server.js'}),false);assert.equal(revision.approved(root,{...base,sha256:'0'.repeat(64)}),false);
  fs.appendFileSync(path.join(root,paths[0]),'\n// tampered');assert.equal(revision.approved(root,base),false);fs.copyFileSync(path.join(project,paths[0]),path.join(root,paths[0]));
  const p=path.join(root,paths[2]),review=JSON.parse(fs.readFileSync(p));fs.writeFileSync(p,JSON.stringify({...review,beforeSha256:'0'.repeat(64)}));assert.equal(revision.approved(root,base),false);
  fs.writeFileSync(p,JSON.stringify({...review,afterSha256:'0'.repeat(64)}));assert.equal(revision.approved(root,base),false);
  fs.writeFileSync(p,JSON.stringify(review));const priorPath=path.join(root,paths[1]),prior=JSON.parse(fs.readFileSync(priorPath));prior.authorization='UNAPPROVED';fs.writeFileSync(priorPath,JSON.stringify(prior));assert.equal(revision.approved(root,base),false);
 }finally{fs.rmSync(root,{recursive:true,force:true});}
});

import test from 'node:test';
import assert from 'node:assert/strict';
import {createRequire} from 'node:module';
import {createHash} from 'node:crypto';
import {readFileSync} from 'node:fs';
const require=createRequire(import.meta.url),{validatePatch,waitForBackup}=require('../../deployment/linux/dvr38-review/promote.cjs'),policy=require('../../deployment/linux/production-6542-r5/policy.cjs');
const files=['backend/src/adapters/recorders/hikvision/discovery.js','backend/src/adapters/recorders/hikvision/parse.js','backend/src/adapters/recorders/hikvision/transport.js','backend/src/inventory/discovery.js'];
test('DVR promotion requires exactly the four tested files and native Node24/PG16 evidence',()=>{
 const patch=files.map(file=>({file,beforeSha256:'a'.repeat(64),content:'FICTITIOUS'})),receipt={at:new Date().toISOString(),passed:true,nodeMajor:24,postgresMajor:16,privateNetwork:true,temporaryClusterRemoved:true,productionModified:false,totals:{pass:31,fail:0,skipped:0},patchHashes:Object.fromEntries(files.map(file=>[file,createHash('sha256').update('FICTITIOUS').digest('hex')]))};
 assert.doesNotThrow(()=>validatePatch(patch,receipt));
 for(const changed of [patch.slice(1),[...patch.slice(1),{...patch[0],file:'backend/src/server.js'}],patch.map((p,i)=>i?p:{...p,content:'UNTESTED'})])assert.throws(()=>validatePatch(changed,receipt));
 for(const changed of [{passed:false},{privateNetwork:false},{productionModified:true},{temporaryClusterRemoved:false},{postgresMajor:18},{nodeMajor:22},{totals:{pass:31,fail:1,skipped:0}},{at:new Date(Date.now()-86400001).toISOString()}])assert.throws(()=>validatePatch(patch,{...receipt,...changed}));
});
test('DVR promotion preserves schema, clock5 baseline and existing security primitives',()=>{
 const source=readFileSync(new URL('../../deployment/linux/dvr38-review/promote.cjs',import.meta.url),'utf8');
 assert.match(source,/deployment.stage!=='6\.5\.42-clock5'/);assert.match(source,/6\.5\.42-dvr-streaming/);assert.match(source,/migrate:async\(\)=>\{\}/);assert.doesNotMatch(source,/clockIntervalSeconds:900/);assert.match(source,/a\.integrity\(deployment\)/);assert.match(source,/a\.unchangedProtections\(before\)/);assert.match(source,/await waitForBackup\(a\)/);assert.match(source,/backup_checksum/);assert.match(source,/a\.verifyAfter\(before\)/);
});
test('backup and orchestrator fail closed; a simulated failed start recovers the previous release',async()=>{
 await assert.rejects(()=>waitForBackup({run:()=> 'ActiveState=failed\nResult=exit-code'},{sleep:async()=>{}}),/backup_failed/);
 let stopped=0,switched=0,rolledBack=0,started=0;
 const ops={validate:async()=>{},stop:async()=>{stopped++;},migrate:async()=>{},switchRelease:async()=>{switched++;},authorizeAndStart:async()=>{started++;},verify:async()=>{throw Error('simulated unhealthy candidate');},rollbackRetainingSchema:async()=>{rolledBack++;},verifyRollback:async()=>{},failClosed:async()=>{throw Error('unexpected');}};
 await assert.rejects(()=>policy.execute({...ops,validate:async()=>{throw Error('bad evidence');}}),/bad evidence/);assert.equal(stopped,0);
 await assert.rejects(()=>policy.execute(ops),/previous_runtime_recovered/);assert.equal(stopped,2);assert.equal(switched,1);assert.equal(rolledBack,1);assert.equal(started,2);
});

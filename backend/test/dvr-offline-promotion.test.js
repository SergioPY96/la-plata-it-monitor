import test from 'node:test';import assert from 'node:assert/strict';import {createRequire} from 'node:module';import {createHash} from 'node:crypto';import {readFileSync} from 'node:fs';
const require=createRequire(import.meta.url),{validatePatch}=require('../../deployment/linux/dvr-offline-review/promote.cjs');
test('offline promotion permits only the single native-tested read-only dashboard file',()=>{
 const file='backend/src/dashboard/service.js',patch=[{file,beforeSha256:'a'.repeat(64),content:'FICTITIOUS'}],receipt={at:new Date().toISOString(),passed:true,nodeMajor:24,postgresMajor:16,privateNetwork:true,temporaryClusterRemoved:true,productionModified:false,totals:{pass:40,fail:0,skipped:0},patchHashes:{[file]:createHash('sha256').update('FICTITIOUS').digest('hex')}};
 assert.doesNotThrow(()=>validatePatch(patch,receipt));for(const changed of [[],[{...patch[0],file:'backend/src/incidents/evaluate.js'}],[{...patch[0],content:'UNTESTED'}]])assert.throws(()=>validatePatch(changed,receipt));assert.throws(()=>validatePatch(patch,{...receipt,passed:false}));
});
test('offline promotion keeps the incident engine, schema, guardian, backup and rollback mechanisms intact',()=>{
 const source=readFileSync(new URL('../../deployment/linux/dvr-offline-review/promote.cjs',import.meta.url),'utf8');assert.match(source,/deployment.stage!=='6\.5\.42-dvr-messages'/);assert.match(source,/6\.5\.42-dvr-offline/);assert.match(source,/migrate:async\(\)=>\{\}/);assert.match(source,/a\.integrity\(deployment\)/);assert.match(source,/a\.unchangedProtections\(before\)/);assert.match(source,/await waitForBackup\(a\)/);assert.match(source,/rollbackRetainingSchema/);assert.doesNotMatch(source,/clockIntervalSeconds:900/);
});

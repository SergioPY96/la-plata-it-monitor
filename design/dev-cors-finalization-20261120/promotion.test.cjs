const test=require('node:test'),assert=require('node:assert/strict'),fs=require('fs'),path=require('path'),crypto=require('crypto');
const {appendOrigin,receiptValid}=require('./promote-dev-cors.cjs'),parse=require('../../node_modules/dotenv').parse;
const policy=require('../../deployment/linux/production-6542-r5/policy.cjs');
test('exact origin addition preserves all other fields; ambiguous or changed baselines fail closed',()=>{
 const source='HOST=127.0.0.1\r\nCORS_ALLOWED_ORIGINS="http://tauri.localhost,https://tauri.localhost"\r\nFICTITIOUS_SECRET=fake-only\r\n';
 const next=appendOrigin(source,parse);assert.equal(parse(next).FICTITIOUS_SECRET,'fake-only');assert.match(parse(next).CORS_ALLOWED_ORIGINS,/,http:\/\/127.0.0.1:1430$/);
 for(const invalid of ['',source+source,source.replace('http://tauri.localhost','*'),next])assert.throws(()=>appendOrigin(invalid,parse));
});
test('receipt binds exact native-tested middleware and isolated PostgreSQL16 checks',()=>{
 const patch=JSON.parse(fs.readFileSync(path.join(__dirname,'../dev-cors-20261120/PATCH.json'))).patch;
 const r={at:new Date().toISOString(),passed:true,nodeMajor:24,postgresMajor:16,privateNetwork:true,protectedProfile:true,temporaryClusterRemoved:true,productionModified:false,totals:{pass:40,fail:0,skipped:0},patchHashes:{[patch.file]:crypto.createHash('sha256').update(patch.content).digest('hex')}};
 assert.doesNotThrow(()=>receiptValid(r,patch));for(const change of [{privateNetwork:false},{productionModified:true},{postgresMajor:18},{at:'invalid'},{totals:{pass:40,fail:1,skipped:0}}])assert.throws(()=>receiptValid({...r,...change},patch));assert.throws(()=>receiptValid(r,{...patch,content:patch.content+' '}));
});
test('existing lifecycle rolls back configuration and release and reauthorizes on verify failure',async()=>{
 let env='old',release='old',running=true,restored=false;
 await assert.rejects(policy.execute({validate:async()=>{},stop:async()=>{running=false;},migrate:async()=>{},switchRelease:async()=>{env='new';release='new';},authorizeAndStart:async()=>{running=true;},verify:async()=>{throw Error('simulated_https_failure');},rollbackRetainingSchema:async()=>{env='old';release='old';},verifyRollback:async()=>{assert.equal(env,'old');assert.equal(release,'old');assert.equal(running,true);restored=true;},failClosed:async()=>{running=false;}}),/previous_runtime_recovered/);assert.equal(restored,true);
});

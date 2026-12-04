const test=require('node:test'),assert=require('node:assert/strict');
const {createRuntime,query}=require('./ops.cjs'),core=require('./observer.cjs'),api=require('../pilot-0103-concurrency-20261128/pilot-api.cjs');
const {sample,advance,T,plan}=require('./fixtures.cjs');
test('collector transports bounded stored evidence through runtime without writes, new API calls or diagnostics',async()=>{
 let frame=sample(),value={version:1,phase:'observing',start:T,end:T+86400000,targets:['5','11'],witnesses:{}},sqlCalls=0;
 const logs=[],requests=[],p={...structuredClone(plan),database:'synthetic_only',configuration:[]},version='"monitor-config-v1-'+ 'a'.repeat(64)+'"';
 for(const id of ['5','11'])value.witnesses[id]={version};
 const request=async(method,url)=>{requests.push({method,url});assert.equal(method,'GET');if(url==='/api/inventory/access')return {status:200,body:{authenticated:true}};const id=/devices\/(5|11)\//.exec(url)?.[1];assert.ok(id);return {status:200,headers:{etag:version},body:{configuration:{protocol:'atomic-if-match-v1',device_id:id,branch_number:id==='5'?1:3,device_enabled:true,branch_enabled:true,lifecycle_status:'active',check_method:'isapi',configured:true,version,interval_seconds:300}}};};
 const runtime=createRuntime({plan:p,core,api,installedRelease:()=>p.expectedRelease,now:()=>frame.at,request,store:{read:async()=>structuredClone(value),write:async v=>value=structuredClone(v),append:async l=>logs.push(l)},host:async()=>({guardianOk:true,memoryBytes:70000000,cpuFractionOfCore:.01}),readSql:async text=>{
  sqlCalls++;assert.ok(text.startsWith('BEGIN ISOLATION LEVEL REPEATABLE READ READ ONLY;'));assert.match(text,/LIMIT 12/);assert.ok(text.endsWith('ROLLBACK;'));
  return {...frame,identity:{readonly:'on',superuser:false,role:'lp_monitor_pilot_backup',database:p.database},configuration:[],devices:frame.devices.map(r=>({id:r.id,n:r.n,latest_check_id:r.latestCheckId,p95_ms:r.p95Ms,timeouts:r.timeouts,last_finished_at:new Date(r.lastFinishedAt).toISOString(),latency_evidence:r.latencyEvidence.map(e=>({id:e.id,latency_ms:e.latencyMs,finished_at:new Date(e.finishedAt).toISOString(),real_device_query:e.realDeviceQuery}))}))};
 }});
 await runtime.step();for(const latency of [2290,141,166]){frame=structuredClone(frame);frame.at+=60000;advance(frame,'11',latency,{p95Ms:1018.05});await runtime.step();}
 assert.equal(value.phase,'observing');assert.equal(sqlCalls,4);assert.equal(requests.length,12);assert.deepEqual(logs.filter(l=>l.metrics).map(l=>l.latencyConfirmations[1].strikes),[0,1,0,0]);assert.ok(logs.filter(l=>l.metrics).every(l=>l.metrics.devices[1].latencyEvidence.length===12));
});
test('invalid SQL bounds are rejected before a query exists',()=>{for(const [a,b]of [[NaN,T],[T,T-1],[T,T+86400001]])assert.throws(()=>query(a,b),/invalid_observation_bounds/);});

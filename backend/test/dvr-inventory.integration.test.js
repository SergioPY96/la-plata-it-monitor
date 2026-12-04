import test from 'node:test';import assert from 'node:assert/strict';
import {dvrInventoryFixture} from './helpers/dvr-inventory-fixture.js';
import {createDvrInventory} from '../src/inventory/dvr-overview.js';
import {createApp} from '../src/app.js';
import {createInventoryAdmin} from '../src/inventory/admin.js';
import {createHash} from 'node:crypto';

test('DVR inventory PostgreSQL: 65 branches, independent DVR, stored errors, duplicates and no writes',{skip:process.env.TEST_REPLACEMENT_E2E!=='1',timeout:60000},async t=>{
 const fixture=await dvrInventoryFixture();const {pool,now,devices}=fixture;let active=true;
 try{const before=await fixture.snapshot(),service=createDvrInventory(pool,{runtime:()=>({active,status:active?'active':'paused'}),now:()=>now});
  await t.test('summary and pagination include empty branches and preserve replacement history',async()=>{
   const report=await service.report({limit:65});assert.deepEqual(report.summary,{registered_dvrs:6,current_dvrs:5,replaced_dvrs:1,enabled_dvrs:4,effective_dvrs:4,branches_with_dvr:4,pending_branches:61,total_branches:65});
   assert.equal(report.branches.length,65);assert.equal(report.branches[0].devices.length,2);assert.equal(report.branches[4].has_dvr,false);assert.equal(report.branches[4].devices[0].lifecycle_status,'replaced');
   assert.equal((await service.report({presence:'pending',offset:60})).branches.length,1);
   assert.equal((await service.report({branch_number:46})).branches[0].devices.length,0);
  });
  await t.test('auth, confirmed disconnection, stale and disabled remain independent',async()=>{
   assert.equal((await service.report({issue:'authentication'})).branches[0].number,2);
   const lost=(await service.report({branch_number:3})).branches[0].devices[0];assert.equal(lost.observation.communication.state,'offline');assert.equal(lost.observation.communication.confirmed,true);
   const stale=(await service.report({branch_number:4})).branches[0].devices[0];assert.equal(stale.observation.communication.state,'unverified');assert.equal(stale.observation.fresh,false);
   const good=(await service.report({branch_number:1})).branches[0].devices;assert.equal(good[0].observation.communication.state,'online');assert.equal(good[1].monitoring.enabled,false);
   active=false;assert.equal((await service.report()).summary.effective_dvrs,0);active=true;
  });
  await t.test('inventory duplicate protection remains enforced; refresh does not register or schedule missing DVR',async()=>{
   await assert.rejects(()=>fixture.inventory.create({branch_number:46,device_type:'dvr',name:'DUPLICADO FICTICIO',ip_address:devices.good.ip_address,port:80,protocol:'http'}),e=>e.code==='23505');
   for(let i=0;i<3;i++){const report=await service.report();assert.equal(report.read_only,true);assert.equal(report.network_requests,0);assert.doesNotMatch(JSON.stringify(report),/ciphertext|password|target_signature/);}
   assert.deepEqual(await fixture.snapshot(),before);
  });
  await t.test('65 populated branches plus multiple DVR remain paginated; inventory additions do not enable monitoring',async()=>{
   for(let number=1;number<=65;number++)if(![1,2,3,4].includes(number))await fixture.inventory.create({branch_number:number,device_type:'dvr',name:'ADICIONAL FICTICIO '+number,ip_address:'198.51.100.'+number,port:80,protocol:'http'});
   const beforeRead=await fixture.snapshot(),full=await service.report({limit:65});
   assert.equal(full.branches.length,65);assert.equal(full.summary.branches_with_dvr,65);assert.equal(full.summary.pending_branches,0);
   assert.equal(full.summary.registered_dvrs,67);assert.equal(full.summary.current_dvrs,66);assert.equal(full.summary.enabled_dvrs,4);
   assert.equal((await service.report({offset:60})).branches.length,5);assert.deepEqual(await fixture.snapshot(),beforeRead);
   assert.deepEqual(beforeRead.schedules,before.schedules);assert.deepEqual(beforeRead.branches,before.branches);assert.equal(beforeRead.counts.checks,before.counts.checks);assert.equal(beforeRead.counts.incidents,before.counts.incidents);
  });
 }finally{await fixture.close();}
});

test('DVR overview traverses the complete application router with PostgreSQL, authentication and all filters',{skip:process.env.TEST_REPLACEMENT_E2E!=='1',timeout:60000},async()=>{
 const fixture=await dvrInventoryFixture(),token='f'.repeat(43);let dispatches=0;
 const admin=createInventoryAdmin({production:false,tokenHash:createHash('sha256').update(token).digest('hex')});
 const monitoring={getRuntime:async()=>({active:true,status:'active'}),runtime:()=>({active:true,status:'active'})};
 const diagnosticService=new Proxy({}, {get:()=>()=>{dispatches++;throw Error('Read-only inventory must not dispatch diagnostics');}});
 const app=createApp({database:fixture.pool,allowedOrigins:['http://tauri.localhost'],inventoryAdmin:admin,monitoringService:monitoring,diagnosticService});
 const server=app.listen(0,'127.0.0.1');await new Promise(r=>server.once('listening',r));
 const url='http://127.0.0.1:'+server.address().port+'/api/inventory/dvr-overview';
 try{
  const before=await fixture.snapshot();assert.equal((await fetch(url)).status,401);
  for(const query of ['?limit=65','?presence=pending&limit=65','?issue=authentication&limit=65','?issue=connection&limit=65','?issue=diagnostic&limit=65']){
   const response=await fetch(url+query,{headers:{Authorization:'Bearer '+token,Origin:'http://tauri.localhost'}});
   assert.equal(response.status,200,query);const result=await response.json();
   assert.equal(result.read_only,true);assert.equal(result.network_requests,0);assert.equal(result.summary.registered_dvrs,6);
   assert.equal(result.runtime.active,true);
   if(query.includes('presence=pending'))assert.equal(result.total,61);
  }
  assert.equal(dispatches,0);assert.deepEqual(await fixture.snapshot(),before);
 }finally{server.closeAllConnections();await new Promise(r=>server.close(r));await fixture.close();}
});

import test from 'node:test';
import assert from 'node:assert/strict';
import express from 'express';
import {createHash} from 'node:crypto';
import {inventoryDvr,createDvrInventory,dvrInventoryFilters} from '../src/inventory/dvr-overview.js';
import {createInventoryRouter} from '../src/routes/inventory.js';
import {createInventoryAdmin} from '../src/inventory/admin.js';
const now=new Date('2026-11-13T12:00:00Z');
const base={number:1,branch_id:'1',branch_name:'SIMULADA',branch_enabled:true,device_id:'1',device_name:'SIMULADO',model:'TEST',manufacturer:'Hikvision',device_type:'dvr',lifecycle_status:'active',ip_address:'192.0.2.1',port:80,protocol:'http',device_enabled:true,schedule_configured:true,interval_seconds:900,check_method:'isapi',check_id:'10',source:'automatic',started_at:new Date('2026-11-13T11:59:00Z'),finished_at:new Date('2026-11-13T11:59:01Z'),check_status:'ok',category:'normal',device_state:'normal',authenticated:true,connection_incidents:0};
base.target_signature=createHash('sha256').update(JSON.stringify(['1','192.0.2.1','http',80])).digest('hex');
test('DVR inventory: communication uses existing two-reading confirmation, freshness and target matching',()=>{
 const view=change=>inventoryDvr({...base,...change},now,{active:true});
 assert.equal(view({}).observation.communication.state,'online');assert.equal(view({}).monitoring.interval_seconds,900);
 assert.equal(view({category:'authentication',device_state:'error'}).observation.issue,'authentication');
 const lost={category:'timeout',device_category:'timeout',device_state:'no_connection',connection_check_id:'10',connection_failures:1};
 assert.equal(view(lost).observation.communication.state,'pending');assert.equal(view(lost).observation.issue,'connection');
 assert.equal(view({...lost,connection_failures:2,connection_incidents:1}).observation.communication.state,'offline');
 for(const change of [{finished_at:new Date('2026-11-12T11:00:00Z')},{ip_address:'192.0.2.2'},{device_enabled:false},{lifecycle_status:'replaced'}])assert.equal(view(change).observation.communication.state,'unverified');
 assert.equal(view({ip_address:'192.0.2.2'}).observation.reason,'configuration_changed');
 assert.equal(view({finished_at:null}).observation.reason,'incomplete');
 assert.equal(view({check_id:null,finished_at:null}).observation.issue,'unverified');
 assert.equal(view({category:'timeout',device_state:'normal',check_status:'error'}).observation.issue,'diagnostic');
 assert.equal(view({job_error:'authentication',last_attempt_at:now}).observation.communication.state,'error');
 assert.equal(view({job_error:'authentication',last_attempt_at:now}).observation.issue,'authentication');
 assert.equal(inventoryDvr(base,now,{active:false}).monitoring.effective,false);
});
test('65 branches, multiple DVR and replaced history are distinct; report runs only a read-only transaction',async()=>{
 const rows=Array.from({length:65},(_,i)=>({number:i+1,branch_id:String(i+1),branch_name:'SIMULADA '+(i+1),branch_enabled:false,proposed_ip:'192.0.2.'+(i+1)}));
 rows[0]={...base};rows.push({...base,device_id:'2',device_enabled:false,check_id:null,finished_at:null});
 rows[34]={...base,number:35,device_id:'3',lifecycle_status:'replaced'};
 const queries=[];const client={query:async sql=>{queries.push(sql);return {rows:sql.startsWith('SELECT')?rows:[]};},release(){queries.push('release');}};
 const service=createDvrInventory({connect:async()=>client},{runtime:()=>({active:true,status:'active'}),now:()=>now});
 const result=await service.report({limit:65});assert.equal(result.read_only,true);assert.equal(result.network_requests,0);
 assert.deepEqual(result.summary,{registered_dvrs:3,current_dvrs:2,replaced_dvrs:1,enabled_dvrs:1,effective_dvrs:1,branches_with_dvr:1,pending_branches:64,total_branches:65});
 assert.equal(result.branches[0].devices.length,2);assert.equal(result.branches[34].has_dvr,false);assert.equal(result.branches[34].devices[0].lifecycle_status,'replaced');
 assert.equal((await service.report({presence:'pending'})).total,64);assert.equal((await service.report({branch_number:1})).total,1);
 assert.equal((await service.report({issue:'authentication'})).total,0);assert.equal((await service.report({offset:60})).branches.length,5);
 assert.ok(queries.includes('BEGIN ISOLATION LEVEL REPEATABLE READ READ ONLY'));assert.ok(queries.some(q=>q.includes("check_type IN ('manual_isapi','automatic_isapi','automatic_tcp','automatic_icmp')")));
 assert.ok(queries.every(q=>!/^\s*(UPDATE|INSERT|DELETE|ALTER|CREATE)/i.test(q)));
 assert.doesNotMatch(JSON.stringify(result),/target_signature|password|ciphertext|nonce/);
});
test('DVR inventory filters reject invalid scope, mutations and unbounded pages',()=>{
 assert.deepEqual(dvrInventoryFilters({branch_number:'65',presence:'pending',limit:'65'}),{limit:65,offset:0,branch_number:65,presence:'pending'});
 for(const q of [{limit:'66'},{offset:'-1'},{branch_number:'0'},{branch_number:'1 OR 1=1'},{issue:'raw_sql'},{presence:'offline'},{enabled:'true'}])assert.throws(()=>dvrInventoryFilters(q));
});
test('overview API requires administration and exact CORS; errors never expose internals',async()=>{
 const token='q'.repeat(43),admin=createInventoryAdmin({tokenHash:createHash('sha256').update(token).digest('hex'),production:false});let calls=0,fail=false;
 const app=express();app.use('/api',createInventoryRouter({allowedOrigins:['http://tauri.localhost'],inventoryAdmin:admin,
  dvrInventoryService:{report:async()=>{calls++;if(fail)throw Error('private_database_password');return {read_only:true,network_requests:0};}}}));
 const server=app.listen(0,'127.0.0.1');await new Promise(r=>server.once('listening',r));const base='http://127.0.0.1:'+server.address().port+'/api/inventory/dvr-overview';
 try{
  assert.equal((await fetch(base)).status,401);assert.equal(calls,0);
  assert.equal((await fetch(base,{headers:{Authorization:'Bearer '+token,Origin:'https://untrusted.example'}})).status,403);assert.equal(calls,0);
  const headers={Authorization:'Bearer '+token,Origin:'http://tauri.localhost'};
  const ok=await fetch(base,{headers});assert.equal(ok.status,200);assert.equal(ok.headers.get('cache-control'),'no-store');assert.equal((await ok.json()).network_requests,0);
  assert.equal((await fetch(base+'?limit=999',{headers})).status,400);assert.equal(calls,1);
  fail=true;const bad=await fetch(base,{headers});assert.equal(bad.status,503);assert.doesNotMatch(await bad.text(),/private_database|password/);
 }finally{server.closeAllConnections();await new Promise(r=>server.close(r));}
});

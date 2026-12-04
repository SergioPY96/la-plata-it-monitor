import test from 'node:test';import assert from 'node:assert/strict';
import {requireConfigurationVersion,conditionalOperation,readConfiguration,matchConfigurationVersion} from '../src/monitoring/configuration-version.js';
import {createApp} from '../src/app.js';import {createInventoryAdmin} from '../src/inventory/admin.js';import {DiagnosticError} from '../src/diagnostics/errors.js';import {createHash} from 'node:crypto';
const tag='"monitor-config-v1-'+'a'.repeat(64)+'"';
test('conditional header rejects missing required, weak, wildcard, multiple and malformed versions',()=>{assert.equal(requireConfigurationVersion(undefined),undefined);assert.throws(()=>requireConfigurationVersion(undefined,{required:true}),e=>e.status===428);for(const x of ['', '*','W/'+tag,tag+','+tag,'"old"'])assert.throws(()=>requireConfigurationVersion(x),e=>e.status===412);assert.equal(requireConfigurationVersion(tag),tag);assert.throws(()=>matchConfigurationVersion(tag,'different'),e=>e.status===412);});
test('idempotency identity is bounded and independent of credentials',()=>{assert.equal(conditionalOperation(undefined),undefined);assert.equal(conditionalOperation('00000000-0000-4000-8000-000000000001'),'00000000-0000-4000-8000-000000000001');for(const x of ['*','secret',5])assert.throws(()=>conditionalOperation(x),e=>e.status===400);});
const row=()=>({device_id:'5',branch_id:'1',branch_number:1,device_enabled:true,branch_enabled:true,lifecycle_status:'active',device_type:'dvr',manufacturer:'Hikvision',target_ip:'192.0.2.1',port:80,protocol:'http',configured:true,interval_seconds:900,check_method:'isapi',administrative_revision:'10'});
test('configuration version survives leases, telemetry and restart, changes with admin revision and identity',async()=>{let value=row();const queries=[],db={async query(q){queries.push(q);return {rows:[value]};}};const a=await readConfiguration(db,'5');value={...value,next_due_at:'later',lease_until:'later',status:'offline'};assert.equal((await readConfiguration(db,'5')).version,a.version);value={...value,administrative_revision:'11'};assert.notEqual((await readConfiguration(db,'5')).version,a.version);value={...row(),target_ip:'192.0.2.3'};assert.notEqual((await readConfiguration(db,'5')).version,a.version);assert.ok(!JSON.stringify(a).includes('192.0.2.'));assert.ok(queries.every(q=>!q.includes('FOR UPDATE')));});
test('version read takes monitor and branch locks only when requested',async()=>{const calls=[],db={async query(q){calls.push(q);return {rows:[row()]};}};await readConfiguration(db,'5',{lock:true});assert.ok(calls[0].includes('FOR UPDATE'));assert.ok(calls[1].includes('FOR SHARE OF b'));});
test('API conditional resource enforces headers, auth and exact CORS; r5 legacy requests remain valid',async()=>{
 const token='f'.repeat(43),admin=createInventoryAdmin({tokenHash:createHash('sha256').update(token).digest('hex'),production:false}),calls=[];
 const service={runtime:()=>({active:true}),configuration:async()=>({device_id:'5',version:tag,protocol:'atomic-if-match-v1'}),configureDevice:async(id,body,opts)=>{if(opts.ifMatch&&opts.ifMatch!==tag)throw new DiagnosticError('configuration_changed','Conflict',412);calls.push({id,body,opts});return {device_id:id,enabled:true,interval_seconds:body.interval_seconds,check_method:'isapi',configuration:{device_id:id,version:tag}};}};
 const app=createApp({allowedOrigins:['http://tauri.localhost','http://127.0.0.1:1430'],inventoryAdmin:admin,monitoringService:service}),server=app.listen(0,'127.0.0.1');await new Promise(r=>server.once('listening',r));
 const body={confirm:'CONFIGURE_MONITORING',enabled:true,interval_seconds:300,check_method:'isapi'},base='http://127.0.0.1:'+server.address().port+'/api/monitoring/devices/5';
 const call=(suffix='',{method='GET',auth=true,headers={},origin='http://tauri.localhost'}={})=>fetch(base+suffix,{method,headers:{Origin:origin,...(auth?{Authorization:'Bearer '+token}:{}),...(method==='PATCH'?{'Content-Type':'application/json'}:{}),...headers},body:method==='PATCH'?JSON.stringify(body):undefined});
 try{
  assert.equal((await call('/configuration',{auth:false})).status,401);
  const get=await call('/configuration');assert.equal(get.status,200);assert.equal(get.headers.get('etag'),tag);
  assert.equal((await call('/configuration',{method:'PATCH'})).status,428);
  assert.equal((await call('/configuration',{method:'PATCH',headers:{'If-Match':'W/'+tag}})).status,412);
  assert.equal((await call('/configuration',{method:'PATCH',headers:{'If-Match':tag.replaceAll('a','b')}})).status,412);
  assert.equal(calls.length,0);
  assert.equal((await call('/configuration',{method:'PATCH',headers:{'If-Match':tag}})).status,200);
  assert.equal((await call('',{method:'PATCH'})).status,200); // unchanged r5 body and no If-Match
  assert.equal((await call('',{method:'PATCH',headers:{'If-Match':'"old"'}})).status,412);
  assert.equal((await call('/configuration',{method:'PATCH',headers:{'If-Match':tag},origin:'http://127.0.0.1:1430'})).status,403);
  assert.equal((await call('/configuration',{method:'PATCH',headers:{'If-Match':tag},origin:'https://unapproved.invalid'})).status,403);
  assert.equal(calls.length,2);
 }finally{await new Promise(r=>server.close(r));}
});

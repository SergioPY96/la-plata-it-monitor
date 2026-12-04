import test from 'node:test';
import assert from 'node:assert/strict';
import {createHash} from 'node:crypto';
import {observedDevice,dashboardFilters} from '../src/dashboard/service.js';
import {createApp} from '../src/app.js';
import {createInventoryAdmin} from '../src/inventory/admin.js';
const now=new Date('2026-10-28T12:00:00Z');
function row(){return {device_id:'1',number:35,device_name:'DVR ficticio',ip_address:'203.0.113.35',port:80,protocol:'http',manufacturer:'Hikvision',branch_enabled:true,device_enabled:true,schedule_configured:true,interval_seconds:900,check_id:'10',finished_at:'2026-10-28T11:55:00Z',started_at:'2026-10-28T11:54:59Z',source:'automatic',target_signature:createHash('sha256').update(JSON.stringify(['1','203.0.113.35','http',80])).digest('hex'),device_state:'normal',authenticated:true,check_status:'ok',channel_count:4,channel_normal_count:4,no_video_count:0,disk_count:1,disk_normal_count:1,disk_error_count:0,storage_state:'normal',active_incidents:0};}
test('observaciones recientes, antiguas, incompletas y de otra configuración no inventan estado actual',()=>{
 const r=row();assert.equal(observedDevice(r,now,{active:true}).state,'normal');assert.equal(observedDevice({...r,finished_at:'2026-10-25T12:00:00Z'},now,{active:true}).state,'unverified');assert.equal(observedDevice({...r,finished_at:null},now,{active:true}).observation_reason,'incomplete');assert.equal(observedDevice({...r,ip_address:'203.0.113.36'},now,{active:true}).configuration_matches,false);assert.equal(observedDevice({...r,finished_at:'2026-10-29T12:00:00Z'},now,{active:true}).fresh,false);
 assert.equal(observedDevice({...r,device_enabled:false},now,{active:true}).state,'disabled');assert.equal(observedDevice(r,now,{active:false}).state,'disabled');assert.equal(observedDevice({...r,active_incidents:1},now,{active:true}).state,'issues');
});
test('fallas explícitas por componente; autenticación y respuestas desconocidas no son fallas físicas',()=>{
 const r={...row(),check_status:'critical',channel_normal_count:3,no_video_count:1,storage_state:'error',disk_normal_count:0,disk_error_count:1};
 const observed=observedDevice(r,now,{active:true});assert.equal(observed.state,'issues');assert.equal(observed.cameras_no_signal,1);assert.equal(observed.hdd_failures,1);
 for(const category of ['authentication','tls','interrupted','configuration_changed']){const v=observedDevice({...r,category},now,{active:true});assert.equal(v.state,'unverified');assert.equal(v.cameras_no_signal,0);assert.equal(v.hdd_failures,0);}
 const stale=observedDevice({...r,finished_at:'2026-01-01T12:00:00Z'},now,{active:true});assert.equal(stale.cameras_no_signal,0);assert.equal(stale.hdd_failures,0);
});
test('filtros y paginación estrictos, sin destinos ni opciones para ejecutar monitoreo',()=>{
 assert.deepEqual(dashboardFilters({branch_number:'26',state:'issues',incidents:'active'}),{limit:20,offset:0,branch_number:26,state:'issues',incidents:'active'});
 for(const q of [{branch_number:'66'},{branch_number:['26']},{limit:'51'},{offset:'-1'},{state:'online'},{incidents:'all'},{url:'http://bad'},{enabled:'true'}])assert.throws(()=>dashboardFilters(q));
});
test('API de panel solo GET, autorizada y CORS exacto; no ejecuta diagnósticos ni escrituras',async()=>{
 const token='p'.repeat(43),calls=[],service={report:async input=>{calls.push(input);return {branches:[],summary:{}};},devices:async(number,input)=>{calls.push({number,...input});return {devices:[]};}};
 const server=createApp({allowedOrigins:['http://tauri.localhost'],inventoryAdmin:createInventoryAdmin({tokenHash:createHash('sha256').update(token).digest('hex'),production:false}),dashboardService:service,diagnosticService:{run(){assert.fail('ISAPI from dashboard');}}}).listen(0,'127.0.0.1');await new Promise(r=>server.once('listening',r));
 const request=(route='',{method='GET',auth=token,origin='http://tauri.localhost',headers={}}={})=>fetch('http://127.0.0.1:'+server.address().port+'/api/dashboard'+route,{method,headers:{Origin:origin,...(auth?{Authorization:'Bearer '+auth}:{}),...headers}});
 try{
  assert.equal((await request('',{auth:''})).status,401);assert.equal((await request('',{origin:'https://evil.example'})).status,403);assert.equal((await request('',{headers:{'X-Forwarded-Proto':'https'}})).status,403);
  for(const route of ['?enabled=true','?limit=1000','/branches/66/devices','/branches/26/devices?state=issues'])assert.equal((await request(route)).status,400);
  for(const method of ['POST','PATCH','DELETE'])assert.equal((await request('',{method})).status,404);assert.deepEqual(calls,[]);
  const response=await request('?state=unverified');assert.equal(response.status,200);assert.equal(response.headers.get('cache-control'),'no-store');assert.equal(calls[0].state,'unverified');assert.equal((await request('/branches/26/devices?limit=5')).status,200);
  const options=await request('',{method:'OPTIONS',auth:''});assert.equal(options.status,204);assert.equal(options.headers.get('access-control-allow-origin'),'http://tauri.localhost');
 }finally{await new Promise(r=>server.close(r));}
});
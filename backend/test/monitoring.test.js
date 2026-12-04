import test from 'node:test';
import assert from 'node:assert/strict';
import {createHash} from 'node:crypto';
import {createApp} from '../src/app.js';
import {createInventoryAdmin} from '../src/inventory/admin.js';
import {createMonitoringService,monitoringInput} from '../src/monitoring/service.js';

const token='m'.repeat(43),admin=createInventoryAdmin({tokenHash:createHash('sha256').update(token).digest('hex'),production:false});
test('intervalos cerrados, booleanos estrictos y confirmación; no acepta destinos ni credenciales',()=>{
 for(const body of [{},null,[],{confirm:'CONFIGURE_MONITORING',enabled:1},{confirm:'CONFIGURE_MONITORING',enabled:true,ip:'203.0.113.1'}])assert.throws(()=>monitoringInput(body));
 for(const interval_seconds of [0,59,86401,900.5,'900',null])assert.throws(()=>monitoringInput({confirm:'CONFIGURE_MONITORING',enabled:true,interval_seconds},true));
 for(const interval_seconds of [60,900,86400])assert.doesNotThrow(()=>monitoringInput({confirm:'CONFIGURE_MONITORING',enabled:false,interval_seconds},true));
});
test('constructor no consulta; iniciar sin PostgreSQL bloquea el despacho, sin consultar equipos',async()=>{
 let calls=0;const db={async query(){calls++;throw Error('should not connect');}};
 for(let n=0;n<2;n++){
  const before=calls;const service=createMonitoringService(db,{diagnosticService:{},heartbeatMs:5});assert.equal(calls,before);await service.start();await new Promise(r=>setTimeout(r,20));await service.tick();assert.equal(service.runtime().active,false);await service.stop();
 }
 assert.ok(calls>0);
});
test('API de monitoreo exige autorización y CORS exacto; no permite destinos ni activar por GET',async()=>{
 const calls=[],service={runtime:()=>({active:false}),setRuntime:async value=>{calls.push(['runtime',value]);return {runtime:{active:value}};},status:async id=>({device_id:id}),configureDevice:async(id,body)=>{monitoringInput(body,true);calls.push(['device',id]);return {};},configureBranch:async(number,body)=>{monitoringInput(body);calls.push(['branch',number]);return {};}};
 const app=createApp({allowedOrigins:['http://tauri.localhost'],inventoryAdmin:admin,monitoringService:service});const server=app.listen(0,'127.0.0.1');await new Promise(r=>server.once('listening',r));
 const request=(route,{method='GET',body,auth=token,origin='http://tauri.localhost'}={})=>fetch('http://127.0.0.1:'+server.address().port+'/api/monitoring/'+route,{method,headers:{Origin:origin,...(auth?{Authorization:'Bearer '+auth}:{}),...(body?{'Content-Type':'application/json'}:{})},body:body?JSON.stringify(body):undefined});
 try{
  for(const route of ['runtime','devices/1'])assert.equal((await request(route,{auth:''})).status,401);
  assert.equal((await request('runtime',{method:'POST',auth:'',body:{enabled:true,confirm:'ACTIVATE_AUTOMATIC_MONITORING'}})).status,401);
  assert.equal((await request('runtime',{method:'POST',origin:'https://evil.example',body:{enabled:true,confirm:'ACTIVATE_AUTOMATIC_MONITORING'}})).status,403);
  for(const body of [{enabled:true},{enabled:'true',confirm:'ACTIVATE_AUTOMATIC_MONITORING'},{enabled:true,confirm:'ACTIVATE_AUTOMATIC_MONITORING',ip:'203.0.113.1'}])assert.equal((await request('runtime',{method:'POST',body})).status,400);
  assert.equal((await request('runtime?enabled=true')).status,400);
  assert.equal((await request('devices/1',{method:'PATCH',body:{enabled:true,confirm:'CONFIGURE_MONITORING',interval_seconds:900,url:'http://bad'}})).status,400);
  assert.equal((await request('branches/66',{method:'PATCH',body:{enabled:true,confirm:'CONFIGURE_MONITORING'}})).status,400);
  assert.equal((await request('runtime')).status,200);assert.deepEqual(calls,[]);
  assert.equal((await request('runtime',{method:'POST',body:{enabled:true,confirm:'ACTIVATE_AUTOMATIC_MONITORING'}})).status,200);
  assert.equal((await request('devices/1',{method:'PATCH',body:{enabled:true,confirm:'CONFIGURE_MONITORING',interval_seconds:900}})).status,200);
  assert.equal((await request('branches/35',{method:'PATCH',body:{enabled:false,confirm:'CONFIGURE_MONITORING'}})).status,200);
  const options=await request('runtime',{method:'OPTIONS',auth:''});assert.equal(options.status,204);assert.equal(options.headers.get('access-control-allow-origin'),'http://tauri.localhost');assert.deepEqual(calls,[['runtime',true],['device','1'],['branch',35]]);
 }finally{await new Promise(r=>server.close(r));}
});

import test from 'node:test';
import assert from 'node:assert/strict';
import { createHash } from 'node:crypto';
import { createApp } from '../src/app.js';
import { createInventoryAdmin } from '../src/inventory/admin.js';
const token='d'.repeat(43),admin=createInventoryAdmin({tokenHash:createHash('sha256').update(token).digest('hex'),production:false});
async function api(work,{inventoryAdmin=admin}={}) {
 const calls=[];const diagnosticService={runRecordings:async(id,options)=>{calls.push(['recordings',id,options]);return {check:{id:'54',status:'ok',details:{kind:'recordings'}}};},recordingHistory:async(id,page)=>{calls.push(['recordingHistory',id,page]);return {checks:[],total:0};},run:async id=>{calls.push(['run',id]);return {check:{id:'1',status:'ok'}};},configureCredentials:async(id,body)=>{calls.push(['credentials',id]);return {configured:true};},history:async(id,page)=>{calls.push(['history',id,page]);return {checks:[],total:0};}};
 const server=createApp({allowedOrigins:['http://tauri.localhost'],inventoryAdmin,diagnosticService}).listen(0,'127.0.0.1');await new Promise(r=>server.once('listening',r));
 const base='http://127.0.0.1:'+server.address().port;
 const request=(path,{method='POST',body,auth=token,origin='http://tauri.localhost'}={})=>fetch(base+'/api/devices/1/'+path,{method,headers:{Origin:origin,...(auth?{Authorization:'Bearer '+auth}:{}),...(body?{'Content-Type':'application/json'}:{})},body:body?JSON.stringify(body):undefined});
 try{await work(request,calls);}finally{await new Promise(r=>server.close(r));}
}
test('diagnósticos, credenciales e historial exigen administrador; denegados no llaman al servicio',async()=>{
 await api(async(request,calls)=>{for(const [path,method]of [['diagnostics','POST'],['credentials','POST'],['checks','GET'],['recordings','POST'],['recording-checks','GET']])assert.equal((await request(path,{method,auth:'',body:method==='POST'?{}:undefined})).status,401);assert.deepEqual(calls,[]);});
 await api(async(request,calls)=>{assert.equal((await request('diagnostics',{body:{confirm:'RUN_MANUAL_ISAPI'}})).status,503);assert.deepEqual(calls,[]);},{inventoryAdmin:createInventoryAdmin({tokenHash:null})});
});
test('solo confirmación explícita; rechaza URL, destino, consultas y paginación no válida',async()=>{
 await api(async(request,calls)=>{
 for(const body of [{},{confirm:'RUN_MANUAL_ISAPI',url:'http://evil.example'},{confirm:'no'}])assert.equal((await request('diagnostics',{body})).status,400);
 assert.equal((await request('diagnostics?url=http://evil.example',{body:{confirm:'RUN_MANUAL_ISAPI'}})).status,400);
 assert.equal((await request('checks?limit=500',{method:'GET'})).status,400);assert.equal(calls.length,0);
 assert.equal((await request('diagnostics',{body:{confirm:'RUN_MANUAL_ISAPI'}})).status,200);assert.equal(calls[0][0],'run');
 });
});
test('origen ajeno no inicia verificación y CORS permite Authorization sin comodines',async()=>{
 await api(async(request,calls)=>{assert.equal((await request('diagnostics',{origin:'https://evil.example',body:{confirm:'RUN_MANUAL_ISAPI'}})).status,403);assert.equal(calls.length,0);const result=await request('diagnostics',{method:'OPTIONS',auth:''});assert.equal(result.status,204);assert.equal(result.headers.get('access-control-allow-origin'),'http://tauri.localhost');assert.match(result.headers.get('access-control-allow-headers'),/Authorization/);});
});


test('grabaciones exige confirmación independiente, origen exacto y no admite destinos, tracks ni intervalos del cliente',async()=>{
 await api(async(request,calls)=>{
  for(const body of [{},{confirm:'RUN_MANUAL_ISAPI'},{confirm:'RUN_MANUAL_RECORDINGS',url:'http://evil.example'},{confirm:'RUN_MANUAL_RECORDINGS',track:101},{confirm:'RUN_MANUAL_RECORDINGS',start:'2020-01-01'}])assert.equal((await request('recordings',{body})).status,400);
  assert.equal((await request('recordings?track=101',{body:{confirm:'RUN_MANUAL_RECORDINGS'}})).status,400);
  assert.equal((await request('recordings',{origin:'https://evil.example',body:{confirm:'RUN_MANUAL_RECORDINGS'}})).status,403);
  assert.equal((await request('recording-checks?limit=101',{method:'GET'})).status,400);assert.equal(calls.length,0);
  const result=await request('recordings',{body:{confirm:'RUN_MANUAL_RECORDINGS'}});assert.equal(result.status,200);assert.equal(result.headers.get('cache-control'),'no-store');assert.deepEqual(calls[0],['recordings','1',{period:'15m'}]);
  assert.equal((await request('recording-checks?limit=10&offset=20',{method:'GET'})).status,200);assert.deepEqual(calls[1],['recordingHistory','1',{limit:10,offset:20}]);
  assert.equal((await request('recording-checks/',{method:'GET'})).status,200);assert.equal(calls[2][0],'recordingHistory');
 });
});


test('API admite únicamente períodos cerrados y conserva el valor elegido al ejecutar la búsqueda',async()=>{
 await api(async(request,calls)=>{
  for(const period of ['15m','24h','7d']){const response=await request('recordings',{body:{confirm:'RUN_MANUAL_RECORDINGS',period}});assert.equal(response.status,200);assert.deepEqual(calls.at(-1),['recordings','1',{period}]);}
  const before=calls.length;for(const period of ['30d',null,{},1440,'__proto__'])assert.equal((await request('recordings',{body:{confirm:'RUN_MANUAL_RECORDINGS',period}})).status,400);assert.equal(calls.length,before);
 });
});

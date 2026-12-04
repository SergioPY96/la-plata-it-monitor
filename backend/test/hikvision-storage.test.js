import test from 'node:test';
import assert from 'node:assert/strict';
import http from 'node:http';
import { parsePayload, storage } from '../src/adapters/recorders/hikvision/parse.js';
import { PATHS, createIsapiTransport } from '../src/adapters/recorders/hikvision/transport.js';
import { runHikvisionDiagnostic } from '../src/adapters/recorders/hikvision/index.js';
import { DiagnosticError } from '../src/diagnostics/errors.js';

const disk={id:1,status:'ok',capacity:1000,freeSpace:0};
const channelStatus={ChanStatus:[{chanNo:1,online:1,record:1,signal:0}]};
const info='<DeviceInfo><model>DS-7104HGHI-F1</model></DeviceInfo>';
function fixture(overrides={}) {
 const calls=[];
 const responses={[PATHS.info]:info,[PATHS.channels]:channelStatus,...overrides};
 const transport={async get(path){calls.push(path);const value=responses[path];if(value instanceof Error)throw value;if(value===undefined)throw new DiagnosticError('unsupported','Simulated unavailable endpoint');return {body:typeof value==='string'?value:JSON.stringify(value),authenticated:true};}};
 return {transport,calls};
}
const hddCalls=f=>f.calls.filter(path=>[PATHS.storage,PATHS.storageHdd,PATHS.hdd].includes(path));

test('HDD XML: raíces documentadas, alias solicitado, namespaces y disco único o lista',()=>{
 for(const root of ['Storage','storage','hddList','HDDList']){
  for(const count of [1,2]){
   const contents=Array.from({length:count},(_,n)=>'<hdd><id>'+String(n+1)+'</id><status> ok </status><freeSpace>0</freeSpace></hdd>').join('');
   const wrapped=['Storage','storage'].includes(root)?'<hddList>'+contents+'</hddList>':contents;
   const result=storage(parsePayload('<hk:'+root+' xmlns:hk="http://www.hikvision.com/ver20/XMLSchema">'+wrapped+'</hk:'+root+'>'));
   assert.equal(result.state,'normal');assert.equal(result.disks.length,count);assert.ok(result.disks.every(d=>d.free_space===0));
  }
 }
});
test('HDD JSON: reconoce Storage/storage.hddList.hdd y hddList/HDDList.hdd sin búsqueda recursiva',()=>{
 for(const body of [{Storage:{hddList:{hdd:disk}}},{storage:{hddList:{hdd:[disk]}}},{hddList:{hdd:disk}},{HDDList:{hdd:[disk]}}])assert.equal(storage(parsePayload(JSON.stringify(body))).state,'normal');
 assert.equal(storage({HDStatus:[{hdNo:1,status:'normal',freeSpace:0}]}).state,'normal');
 assert.throws(()=>storage({EventNotificationAlert:{HDDList:{hdd:disk}}}),e=>e.category==='invalid_response');
});
test('almacenamiento vacío, estado ausente o no validado: desconocido, nunca falla física',()=>{
 for(const body of ['<Storage/>','<storage><hddList/></storage>','<hddList/>','<HDDList/>',JSON.stringify({HDDList:{hdd:[]}}),JSON.stringify({Storage:{}}),JSON.stringify({HDStatus:[]})]){
  const result=storage(parsePayload(body));assert.equal(result.state,'unverified');assert.deepEqual(result.disks,[]);
 }
 for(const status of [undefined,null,0,1,2,'idle','unformatted','offline','mismatch','formating','notexist','unexpected'])assert.equal(storage({HDDList:{hdd:{id:1,status}}}).state,'unverified');
 assert.equal(storage({HDDList:{hdd:[disk,{id:2,status:'unformatted'}]}}).state,'unverified');
});
test('solo estados explícitos de falla producen error; espacio cero no determina salud',()=>{
 for(const status of ['error','abnormal','smartFailed',' ERROR '])assert.equal(storage({HDDList:{hdd:{...disk,status}}}).state,'error');
 for(const status of ['ok','normal',' NORMAL '])for(const freeSpace of [0,100,undefined])assert.equal(storage({Storage:{hddList:{hdd:{...disk,status,freeSpace}}}}).state,'normal');
 assert.equal(storage({HDDList:{hdd:[disk,{id:2,status:'smartFailed'}]}}).state,'error');
});
test('estructuras incorrectas, ambiguas o discos sin ID se rechazan de forma controlada',()=>{
 for(const body of [null,[],{}, {Storage:42},{Storage:null},{Storage:[]},{Storage:{hddList:'bad'}},{HDDList:[]},{HDDList:{hdd:'bad'}},{HDDList:{hdd:[null]}},{HDDList:{hdd:{status:'ok'}}},{HDDList:{hdd:[disk,disk]}},{Storage:{},HDDList:{hdd:disk}},{HDStatus:{}},{HDDList:{hdd:Array(129).fill(disk)}}])assert.throws(()=>storage(body),e=>e instanceof DiagnosticError&&e.category==='invalid_response');
});
test('regresión F1: invalid_response inicia alternativa /Storage/hdd, conserva NO VIDEO 04 y fechas',async()=>{
 const f=fixture({[PATHS.channels]:new DiagnosticError('unsupported','legacy'),[PATHS.legacyChannels]:'<VideoInputChannelList><VideoInputChannel><id>4</id><resDesc>NO VIDEO</resDesc></VideoInputChannel></VideoInputChannelList>',[PATHS.storage]:'<unexpected/>',[PATHS.storageHdd]:'<HDDList><hdd><id>1</id><status>ok</status><freeSpace>0</freeSpace></hdd></HDDList>'});
 let clock=Date.parse('2020-01-01T00:00:00Z');const result=await runHikvisionDiagnostic({...f,now:()=>new Date(clock+=10)});
 assert.equal(result.storage.state,'normal');assert.equal(result.storage_method,'storage_hdd');assert.equal(result.category,'normal');assert.equal(result.channels[0].state,'no_video');assert.equal(result.status,'critical');
 assert.deepEqual(hddCalls(f),[PATHS.storage,PATHS.storageHdd]);assert.ok(result.attempts.every(a=>a.started_at&&a.finished_at&&a.duration_ms===10));assert.equal(result.attempts.find(a=>a.path===PATHS.storage).category,'invalid_response');
});
test('alternativas acotadas: incompatible → formato inválido → hdStatus JSON compatible',async()=>{
 const f=fixture({[PATHS.storageHdd]:'<html>not HDD</html>',[PATHS.hdd]:{HDStatus:[{hdNo:1,status:'normal',freeSpace:0}]}});
 const result=await runHikvisionDiagnostic(f);assert.equal(result.storage.state,'normal');assert.equal(result.storage_method,'hdStatus');assert.equal(result.status,'ok');assert.equal(result.category,'normal');assert.deepEqual(hddCalls(f),[PATHS.storage,PATHS.storageHdd,PATHS.hdd]);
});
test('evidencia normal o de falla explícita detiene alternativas sin ocultar el resultado',async()=>{
 for(const [status,state,outcome]of [['ok','normal','ok'],['error','error','critical']]){
  const f=fixture({[PATHS.storage]:{Storage:{hddList:{hdd:{...disk,status}}}},[PATHS.storageHdd]:{HDDList:{hdd:disk}}});const result=await runHikvisionDiagnostic(f);assert.equal(result.storage.state,state);assert.equal(result.status,outcome);assert.deepEqual(hddCalls(f),[PATHS.storage]);
 }
});
test('vacío o estado desconocido puede buscar evidencia, con un máximo de tres endpoints',async()=>{
 const f=fixture({[PATHS.storage]:'<Storage/>',[PATHS.storageHdd]:{HDDList:{hdd:disk}}});assert.equal((await runHikvisionDiagnostic(f)).storage.state,'normal');assert.deepEqual(hddCalls(f),[PATHS.storage,PATHS.storageHdd]);
 const unknown=fixture({[PATHS.storage]:{Storage:{hddList:{hdd:{id:1,status:'idle'}}}},[PATHS.storageHdd]:'<hddList/>',[PATHS.hdd]:{HDStatus:[]}});const result=await runHikvisionDiagnostic(unknown);assert.equal(result.storage.state,'unverified');assert.equal(result.storage.disks.length,1);assert.equal(result.status,'warning');assert.equal(hddCalls(unknown).length,3);
});
test('respuestas incompatibles o inválidas agotadas: HDD desconocido, no defecto ni DVR desconectado',async()=>{
 for(const overrides of [{},{[PATHS.storage]:'not JSON',[PATHS.storageHdd]:{HDDList:{hdd:'bad'}},[PATHS.hdd]:'<broken>'}]){
  const f=fixture(overrides),result=await runHikvisionDiagnostic(f);assert.equal(result.storage.state,'unverified');assert.equal(result.device.state,'normal');assert.equal(result.status,'warning');assert.equal(result.storage.category,Object.keys(overrides).length?'invalid_response':'unsupported');assert.equal(hddCalls(f).length,3);assert.equal(new Set(hddCalls(f)).size,3);
 }
});
test('red, timeout, TLS o autenticación son comunicación, no falla física; no reintentan otros endpoints',async()=>{
 for(const category of ['no_connection','timeout','tls','authentication','device_error']){
  const f=fixture({[PATHS.storage]:new DiagnosticError(category,'PRIVATE_SECRET'),[PATHS.storageHdd]:{HDDList:{hdd:disk}}});const result=await runHikvisionDiagnostic(f);assert.equal(result.storage.state,'unverified');assert.equal(result.storage.category,category);assert.equal(result.storage.error_type,category==='device_error'?'query':'communication');assert.equal(result.status,'error');assert.equal(result.category,category);assert.deepEqual(hddCalls(f),[PATHS.storage]);assert.equal(JSON.stringify(result).includes('PRIVATE_SECRET'),false);
 }
});
test('resultado anterior no cambia por una verificación HDD inválida posterior',async()=>{
 const first=await runHikvisionDiagnostic(fixture({[PATHS.storage]:{Storage:{hddList:{hdd:disk}}}})),snapshot=JSON.stringify(first);
 const second=await runHikvisionDiagnostic(fixture({[PATHS.storage]:'broken'}));assert.equal(second.storage.state,'unverified');assert.equal(JSON.stringify(first),snapshot);assert.notEqual(first.attempts,second.attempts);
});
test('transporte admite únicamente GET al nuevo endpoint HDD, manteniendo prohibidas operaciones',async()=>{
 const calls=[];const server=http.createServer((req,res)=>{calls.push({path:req.url,method:req.method});res.end('<hddList/>');});await new Promise(r=>server.listen(0,'127.0.0.1',r));
 try{
  assert.equal(PATHS.storageHdd,'/ISAPI/ContentMgmt/Storage/hdd');const transport=createIsapiTransport({protocol:'http',ip:'127.0.0.1',port:server.address().port},{username:'fixture',password:'synthetic'});await transport.get(PATHS.storageHdd);assert.deepEqual(calls,[{path:PATHS.storageHdd,method:'GET'}]);for(const path of ['/ISAPI/ContentMgmt/Storage/hdd/1/format','/ISAPI/ContentMgmt/Storage/hdd/1/SMARTTest/start'])await assert.rejects(()=>transport.get(path),e=>e.category==='configuration');assert.equal(calls.length,1);
 }finally{server.closeAllConnections();await new Promise(r=>server.close(r));}
});

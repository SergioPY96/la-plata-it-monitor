import test from 'node:test';
import assert from 'node:assert/strict';
import {createHash} from 'node:crypto';
import {authorizeDiscovery,configuredDiscoveryTargets} from '../src/diagnostics/discovery-targets.js';
import {detectionInput} from '../src/inventory/discovery.js';
import {detectHikvision} from '../src/adapters/recorders/hikvision/discovery.js';
import {PATHS} from '../src/adapters/recorders/hikvision/transport.js';
import {DiagnosticError} from '../src/diagnostics/errors.js';
import {createApp} from '../src/app.js';
import {createInventoryAdmin} from '../src/inventory/admin.js';
const target={branch_number:26,ip_address:'172.168.126.8',port:80,protocol:'http'},entry={branch_number:26,ip:target.ip_address,port:80,protocol:'http',allow_insecure_http:true};
const credentials={username:'operator',password:'PRIVATE_SECRET'},token='d'.repeat(43);
for(const model of ['DS-7104HGHI-F1','DS-7104HGHI-M1/T','DS-7116HGHI-K1'])test('detección normalizada y HDD compatible: '+model,async()=>{
 const legacy=model.endsWith('F1'),count=model.endsWith('K1')?16:4,calls=[];
 const transport={async get(path){calls.push(path);if(path===PATHS.info)return {authenticated:true,body:'<DeviceInfo><manufacturer>Hikvision</manufacturer><model>'+model+'</model><firmwareVersion>V4.30.301</firmwareVersion><serialNumber>PRIVATE_SECRET</serialNumber></DeviceInfo>'};
  if(path===PATHS.channels){if(legacy)throw new DiagnosticError('unsupported','fixture');return {body:JSON.stringify({ChanStatus:Array.from({length:count},(_,i)=>({chanNo:i+1,online:1,signal:0,record:1}))})};}
  if(path===PATHS.legacyChannels)return {body:'<VideoInputChannelList>'+Array.from({length:count},(_,i)=>'<VideoInputChannel><id>'+(i+1)+'</id><resDesc>'+(i===3?'NO VIDEO':'HD720P25')+'</resDesc></VideoInputChannel>').join('')+'</VideoInputChannelList>'};
  if(legacy&&path===PATHS.storage)throw new DiagnosticError('unsupported','fixture');
  return {body:'<HDDList><hdd><id>1</id><status>normal</status><freeSpace>0</freeSpace></hdd></HDDList>'};}};
 const result=await detectHikvision({transport,credentials});assert.equal(result.model,model);assert.equal(result.firmware_version,'V4.30.301');assert.equal(result.channel_count,count);assert.equal(result.channel_capacity,count);assert.equal(result.storage.state,'normal');assert.ok(result.channels.every(c=>Object.keys(c).join()==='number'));assert.doesNotMatch(JSON.stringify(result),/PRIVATE_SECRET|serialNumber|password/);assert.ok(calls.every(p=>p!==PATHS.search));if(legacy)assert.ok(calls.includes(PATHS.storageHdd));
});
test('destinos requieren aprobación exacta del servidor; sin DNS, URL, metadata o loopback',()=>{
 assert.equal(authorizeDiscovery(target,[entry]).ip,target.ip_address);
 for(const ip_address of ['127.0.0.1','169.254.169.254','localhost','http://172.168.126.8','2130706433','172.168.126.8/32','224.0.0.1','::1','0.0.0.0','172.168.126.255'])assert.throws(()=>authorizeDiscovery({...target,ip_address},[entry]),e=>e.status===403);
 for(const changed of [{branch_number:35},{port:443},{protocol:'https'}])assert.throws(()=>authorizeDiscovery({...target,...changed},[entry]),e=>e.status===403);
 assert.throws(()=>authorizeDiscovery(target,[]));assert.throws(()=>authorizeDiscovery(target,[{...entry,allow_insecure_http:false}]));assert.throws(()=>configuredDiscoveryTargets('{}'));
});
test('formulario no admite credenciales incrustadas ni campos de autorización enviados por cliente',()=>{
 const body={...target,credentials,confirm:'DETECT_DEVICE'};assert.equal(detectionInput(body).branch_number,26);
 for(const changed of [{confirm:'RUN'},{allowed:true},{credentials:{...credentials,token:'SECRET'}},{port:'80'},{replace_device_id:0}])assert.throws(()=>detectionInput({...body,...changed}));
});
test('autenticación real es necesaria para la vista previa; identidad malformada nunca se registra',async()=>{
 for(const authenticated of [false,undefined])await assert.rejects(()=>detectHikvision({credentials,transport:{async get(){return {authenticated,body:'<DeviceInfo><model>DS-X</model></DeviceInfo>'};}}}),e=>e.category==='authentication');
 await assert.rejects(()=>detectHikvision({credentials,transport:{async get(){return {authenticated:true,body:'<DeviceInfo><model>PRIVATE_SECRET</model></DeviceInfo>'};}}}),e=>e.category==='invalid_response');
});
test('rutas administrativas: CORS exacto, confirmación y errores sin detalles internos',async()=>{
 let calls=0;const admin=createInventoryAdmin({tokenHash:createHash('sha256').update(token).digest('hex'),production:false}),server=createApp({allowedOrigins:['http://tauri.localhost'],inventoryAdmin:admin,discoveryService:{async detect(){calls++;return {preview_id:'fixture'};},async confirm(){calls++;throw Error('PRIVATE_SECRET SQL internal');}}}).listen(0,'127.0.0.1');await new Promise(r=>server.once('listening',r));
 const base='http://127.0.0.1:'+server.address().port+'/api';const post=(route,body,secret=token,origin='http://tauri.localhost')=>fetch(base+route,{method:'POST',headers:{Origin:origin,'Content-Type':'application/json',...(secret?{Authorization:'Bearer '+secret}:{})},body:JSON.stringify(body)});
 try{
  assert.equal((await post('/inventory/detections',{},'')).status,401);assert.equal(calls,0);assert.equal((await post('/inventory/detections',{},token,'https://evil.example')).status,403);assert.equal(calls,0);
  const ok=await post('/inventory/detections',{});assert.equal(ok.status,200);assert.equal(ok.headers.get('cache-control'),'no-store');assert.equal(ok.headers.get('access-control-allow-origin'),'http://tauri.localhost');
  assert.equal((await post('/devices/1/replace',{name:'DVR',confirm:'REPLACE_DVR',preview_id:'fixture',password:'PRIVATE_SECRET'})).status,400);
  const bad=await post('/inventory/detections/fixture/confirm',{});assert.equal(bad.status,503);assert.doesNotMatch(await bad.text(),/PRIVATE_SECRET|SQL|internal/);
 }finally{await new Promise(r=>server.close(r));}
});


test('campos no informados y consultas incompatibles permanecen desconocidos sin inventar canales',async()=>{
 const calls=[];const result=await detectHikvision({credentials,transport:{async get(path){calls.push(path);if(path===PATHS.info)return {authenticated:true,body:'<DeviceInfo><model>DS-X</model></DeviceInfo>'};throw new DiagnosticError('unsupported','fixture');}}});assert.equal(result.firmware_version,null);assert.equal(result.manufacturer_source,'isapi_adapter');assert.equal(result.channel_count,null);assert.deepEqual(result.channels,[]);assert.equal(result.storage.state,'unverified');assert.ok(calls.length<=7);
});


test('firmware con deviceInfo público requiere autenticación validada en otro GET compatible',async()=>{
 const result=await detectHikvision({credentials,transport:{async get(path){if(path===PATHS.info)return {authenticated:false,body:'<DeviceInfo><model>DS-X</model></DeviceInfo>'};if(path===PATHS.channels)return {authenticated:true,body:JSON.stringify({ChanStatus:[{chanNo:1,online:1,signal:0}]})};throw new DiagnosticError('unsupported','fixture');}}});assert.equal(result.model,'DS-X');assert.equal(result.channel_count,1);
});

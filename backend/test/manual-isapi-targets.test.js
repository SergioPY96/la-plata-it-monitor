import test from 'node:test';
import assert from 'node:assert/strict';
import {authorizeRegisteredTarget,saveManualTarget} from '../src/diagnostics/discovery-targets.js';
const device={id:'10',branch_id:'7',device_type:'dvr',manufacturer:'Hangzhou Hikvision Digital Technology Co., Ltd.',adapter_key:'hikvision_isapi',ip_address:'172.168.135.8',port:443,protocol:'https',lifecycle_status:'active'};
const grant={device_id:'10',branch_id:'7',branch_number:35,ip_address:'172.168.135.8',port:443,protocol:'https',allow_insecure_http:false,ca_file:'C:/server/trust/dvr-ca.pem',revoked_at:null,detection:{manufacturer:device.manufacturer}};
const client=row=>({async query(){return {rows:row?[row]:[]};}});
test('permiso persistente conserva CA y etiqueta completa del fabricante sin depender de listas',async()=>{
 const before=structuredClone(device),target=await authorizeRegisteredTarget(client(grant),device,[],[]);assert.equal(target.deviceId,'10');assert.equal(target.caFile,grant.ca_file);assert.equal(target.protocol,'https');assert.deepEqual(device,before);
});
test('permiso revocado, destino modificado y equipo retirado nunca caen a autorización de entorno',async()=>{
 const entries=[{device_id:'10',ip:device.ip_address,port:443,protocol:'https'}];
 for(const change of [{revoked_at:new Date()},{branch_id:'8'},{port:80},{ip_address:'172.168.135.9'},{protocol:'http'}])await assert.rejects(()=>authorizeRegisteredTarget(client({...grant,...change}),device,entries,[]),e=>e.status===403);
 await assert.rejects(()=>authorizeRegisteredTarget(client(grant),{...device,lifecycle_status:'replaced'},entries,[]),e=>e.status===409);
 for(const change of [{manufacturer:'Otro fabricante'},{adapter_key:null},{device_type:'router'}])await assert.rejects(()=>authorizeRegisteredTarget(client(grant),{...device,...change},entries,[]),e=>e.status===403);
});
test('HTTP exige la excepción aprobada; un permiso corrupto no elude SSRF',async()=>{
 const httpDevice={...device,port:80,protocol:'http'},httpGrant={...grant,port:80,protocol:'http'};await assert.rejects(()=>authorizeRegisteredTarget(client(httpGrant),httpDevice,[],[]),e=>e.status===403);
 const allowed=await authorizeRegisteredTarget(client({...httpGrant,allow_insecure_http:true}),httpDevice,[],[]);assert.equal(allowed.protocol,'http');
 for(const ip_address of ['127.0.0.1','169.254.169.254','localhost','224.0.0.1'])await assert.rejects(()=>authorizeRegisteredTarget(client({...grant,ip_address}),{...device,ip_address},[],[]),e=>e.status===403);
 let writes=0;await assert.rejects(()=>saveManualTarget({async query(){writes++;}},{id:'10',branch_id:'7'},{ip:device.ip_address,port:80,protocol:'http',allowInsecureHttp:false}),e=>e.status===403);assert.equal(writes,0);
});
test('equipos existentes conservan autorización explícita por ID y un alta arbitraria no la hereda',async()=>{
 const old={...device,manufacturer:'Hikvision',adapter_key:null};const target=await authorizeRegisteredTarget(client(null),old,[{device_id:'10',ip:old.ip_address,port:443,protocol:'https'}],[]);assert.equal(target.deviceId,'10');await assert.rejects(()=>authorizeRegisteredTarget(client(null),old,[],[]),e=>e.status===403);
});
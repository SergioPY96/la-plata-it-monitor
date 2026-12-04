import test from 'node:test';
import assert from 'node:assert/strict';
import http from 'node:http';
import { createHash } from 'node:crypto';
import { parsePayload,modernChannels,legacyChannels,storage } from '../src/adapters/recorders/hikvision/parse.js';
import { PATHS,createIsapiTransport } from '../src/adapters/recorders/hikvision/transport.js';
import { digestAuthorization } from '../src/adapters/recorders/hikvision/digest.js';
import { runHikvisionDiagnostic } from '../src/adapters/recorders/hikvision/index.js';
import { DiagnosticError } from '../src/diagnostics/errors.js';
import { authorizeTarget } from '../src/diagnostics/targets.js';
import { createCredentialStore } from '../src/diagnostics/credentials.js';
const info='<DeviceInfo xmlns="http://www.hikvision.com/ver20/XMLSchema"><model>DS-7104HGHI-F1</model></DeviceInfo>';
const disk='<Storage><hddList><hdd><id>1</id><status>ok</status><freeSpace>0</freeSpace><capacity>1000</capacity></hdd></hddList></Storage>';
function simulated(responses){const calls=[];return {calls,transport:{get:async path=>{calls.push(path);const value=responses[path];if(value instanceof Error)throw value;if(value===undefined)throw new DiagnosticError('unsupported','Not supported');return {body:typeof value==='string'?value:JSON.stringify(value),authenticated:true};}}};}

test('F1: alternativa XML detecta NO VIDEO en canal 04 y no confunde configuración o inactive con Normal',async()=>{
 const fixture=simulated({[PATHS.info]:info,[PATHS.legacyChannels]:'<VideoInputChannelList><VideoInputChannel><id>1</id><resDesc>1920x1080</resDesc><eventState>inactive</eventState></VideoInputChannel><VideoInputChannel><id>4</id><resDesc>NO VIDEO</resDesc></VideoInputChannel></VideoInputChannelList>',[PATHS.storage]:disk});
 const result=await runHikvisionDiagnostic(fixture);assert.equal(result.channels_method,'video_inputs');assert.equal(result.channels[0].state,'unverified');assert.equal(result.channels[1].state,'no_video');assert.equal(result.device.state,'normal');assert.equal(result.storage.state,'normal');assert.equal(result.status,'critical');assert.equal(result.attempts[1].category,'unsupported');assert.ok(result.attempts.every(a=>a.started_at&&a.finished_at&&a.duration_ms>=0));
});
test('M1/T: signal 0 normal, 1 pérdida; online y record no se interpretan como señal',async()=>{
 const channels=modernChannels({ChanStatus:[{chanNo:1,online:1,record:0,signal:0},{chanNo:2,online:1,record:1,signal:1},{chanNo:3,online:0,record:0,signal:0},{chanNo:4,online:1,record:1,signal:99}]});
 assert.deepEqual(channels.map(c=>c.state),['normal','no_video','no_connection','unverified']);assert.equal(channels[0].record,0);
 const fixture=simulated({[PATHS.info]:info,[PATHS.channels]:{ChanStatus:[{chanNo:1,online:1,record:1,signal:0}]},[PATHS.storage]:disk});const result=await runHikvisionDiagnostic(fixture);assert.equal(result.status,'ok');assert.equal(result.channels_method,'chanStatus');assert.equal(fixture.calls.includes(PATHS.legacyChannels),false);assert.equal(result.storage.disks[0].free_space,0);
});
test('HDD no infiere defectos por espacio cero y deja códigos desconocidos sin verificar',()=>{
 assert.equal(storage(parsePayload(disk)).state,'normal');assert.equal(storage({HDStatus:[{hdNo:1,status:0,freeSpace:0}]}).state,'unverified');assert.equal(storage({HDStatus:[{hdNo:1,status:'abnormal'}]}).state,'error');
});
test('incompatibilidad XML/JSON se clasifica y no convierte el DVR en offline',async()=>{
 for(const body of ['<ResponseStatus><statusCode>4</statusCode><subStatusCode>notSupport</subStatusCode></ResponseStatus>',JSON.stringify({statusCode:4,subStatusCode:'notSupport'})])assert.throws(()=>parsePayload(body),error=>error.category==='unsupported');
 const result=await runHikvisionDiagnostic(simulated({[PATHS.info]:info}));assert.equal(result.device.state,'normal');assert.equal(result.channels_category,'unsupported');assert.equal(result.storage.state,'unverified');assert.equal(result.status,'warning');
});
test('XML/JSON inválidos, DTD, entidades, profundidad y canales duplicados son rechazados',()=>{
 for(const body of ['<x>','<html>login</html>','<!DOCTYPE a [<!ENTITY x SYSTEM "file:///secret">]><DeviceInfo>&x;</DeviceInfo>','{"x":','[1]','{}']){
  if(body.startsWith('<html>')||body==='{}')assert.throws(()=>modernChannels(parsePayload(body)));else assert.throws(()=>parsePayload(body));
 }
 assert.throws(()=>parsePayload('{"x":'.repeat(40)+'0'+'}'.repeat(40)));assert.throws(()=>modernChannels({ChanStatus:[{chanNo:1},{chanNo:1}]}));assert.throws(()=>legacyChannels({EventNotificationAlert:{eventState:'inactive'}}));
});
test('autenticación, timeout, TLS, conexión e inválido tienen categorías distintas y no filtran mensajes',async()=>{
 for(const category of ['authentication','timeout','tls','no_connection','invalid_response','device_error']){
  const fixture=simulated({[PATHS.info]:new DiagnosticError(category,'PRIVATE_SECRET')});const result=await runHikvisionDiagnostic(fixture);assert.equal(result.category,category);assert.equal(fixture.calls.length,1);assert.equal(JSON.stringify(result).includes('PRIVATE_SECRET'),false);
 }
});
test('Digest MD5 coincide con vector RFC y protege algoritmo/qop/cabeceras',()=>{
 const header=digestAuthorization('Digest realm="testrealm@host.com", qop="auth,auth-int", nonce="dcd98b7102dd2f0e8b11d0f600bfb0c093", opaque="5ccc069c403ebaf9f0171e9517f40e41"',{username:'Mufasa',password:'Circle Of Life'},'/dir/index.html',{cnonce:'0a4f113b'});
 assert.match(header,/response="6629fae49393a05397450978507c4ef1"/);
 for(const challenge of ['Basic realm="x"','Digest realm="x",nonce="n",algorithm=SHA-1','Digest realm="x",nonce="n",qop="auth-int"','Digest realm="x",nonce="a",nonce="b"'])assert.throws(()=>digestAuthorization(challenge,{username:'u',password:'p'},PATHS.info));
 assert.match(digestAuthorization('Digest realm="x",nonce="n",algorithm=SHA-256',{username:'u',password:'p'},PATHS.info),/algorithm=SHA-256/);
});
async function localServer(handler,work){const server=http.createServer(handler);await new Promise(resolve=>server.listen(0,'127.0.0.1',resolve));try{await work(server.address().port);}finally{server.closeAllConnections();await new Promise(resolve=>server.close(resolve));}}
test('transporte real de simulación solo GET, Digest challenge, sin contraseña en claro ni redirecciones',async()=>{
 const requests=[];await localServer((req,res)=>{requests.push(req);if(!req.headers.authorization){res.writeHead(401,{'WWW-Authenticate':'Digest realm="fixture",nonce="n",qop="auth"'}).end();}else res.end(info);},async port=>{
  const transport=createIsapiTransport({ip:'127.0.0.1',port,protocol:'http'},{username:'tester',password:'TEST_SECRET'});const result=await transport.get(PATHS.info);assert.equal(result.authenticated,true);assert.equal(requests.length,2);assert.ok(requests.every(r=>r.method==='GET'));assert.equal(requests[1].headers.authorization.includes('TEST_SECRET'),false);await assert.rejects(()=>transport.get('/ISAPI/System/reboot'),e=>e.category==='configuration');
 });
 await localServer((_req,res)=>res.writeHead(302,{Location:'http://169.254.169.254/'}).end(),async port=>{await assert.rejects(()=>createIsapiTransport({ip:'127.0.0.1',port,protocol:'http'},{username:'u',password:'p'}).get(PATHS.info),e=>e.category==='invalid_response');});
});
test('transporte limita tamaño, plazo, rechaza Basic HTTP y distingue 401/404/500',async()=>{
 for(const [status,category]of [[401,'authentication'],[404,'unsupported'],[405,'unsupported'],[501,'unsupported'],[500,'device_error']])await localServer((_req,res)=>res.writeHead(status,{'WWW-Authenticate':'Basic realm="fixture"'}).end(),async port=>{await assert.rejects(()=>createIsapiTransport({ip:'127.0.0.1',port,protocol:'http'},{username:'u',password:'p'}).get(PATHS.info),e=>e.category===category);});
 await localServer((_req,res)=>res.end('x'.repeat(100)),async port=>{await assert.rejects(()=>createIsapiTransport({ip:'127.0.0.1',port,protocol:'http'},{username:'u',password:'p'},{maxBytes:20}).get(PATHS.info),e=>e.category==='invalid_response');});
 await localServer(()=>{},async port=>{await assert.rejects(()=>createIsapiTransport({ip:'127.0.0.1',port,protocol:'http'},{username:'u',password:'p'},{timeoutMs:30}).get(PATHS.info),e=>e.category==='timeout');});
});
test('SSRF exige ID/IP/puerto/protocolo exactos; no URLs, loopback, DNS, metadata ni HTTP implícito',()=>{
 const device={id:'1',device_type:'dvr',manufacturer:'Hikvision',ip_address:'172.168.135.8',port:80,protocol:'http'},entry={device_id:'1',ip:device.ip_address,port:80,protocol:'http',allow_insecure_http:true};assert.equal(authorizeTarget(device,[entry]).ip,device.ip_address);
 for(const change of [{ip_address:'127.0.0.1'},{ip_address:'169.254.169.254'},{ip_address:'localhost'},{ip_address:'http://172.168.135.8/'},{id:'2'},{port:8080},{protocol:'https'},{device_type:'camera'}])assert.throws(()=>authorizeTarget({...device,...change},[entry]));
 assert.throws(()=>authorizeTarget(device,[{...entry,allow_insecure_http:false}]));assert.throws(()=>authorizeTarget(device,[]));
});
test('AES-GCM cifra, autentica y vincula credencial al destino; no expone secretos',async()=>{
 let row;const database={query:async(sql,values)=>{if(sql.startsWith('INSERT')){row={algorithm:'aes-256-gcm',ciphertext:values[1],nonce:values[2],auth_tag:values[3],key_reference:values[4]};return {rows:[]};}return {rows:row?[row]:[]};}};
 const key=Buffer.alloc(32,7),store=createCredentialStore(database,{keyProvider:async()=>key}),target={deviceId:'1',ip:'172.168.135.8',protocol:'http',port:80},device={id:'1'};
 assert.deepEqual(await store.save(device,target,{username:'tester',password:'TEST_SECRET'}),{configured:true});assert.equal(row.ciphertext.toString().includes('TEST_SECRET'),false);assert.equal((await store.read(device,target)).password,'TEST_SECRET');
 await assert.rejects(()=>store.read(device,{...target,ip:'172.168.135.9'}),e=>e.category==='configuration'&&!e.message.includes('TEST_SECRET'));
 row.auth_tag[0]^=1;await assert.rejects(()=>store.read(device,target));
});

test('canales de capacidad mayor y listas vacías no se fuerzan a cuatro ni inventan fallas',()=>{
 assert.equal(modernChannels({ChanStatus:[{chanNo:16,online:1,record:1,signal:0}]})[0].state,'normal');assert.deepEqual(legacyChannels(parsePayload('<VideoInputChannelList/>')),[]);assert.equal(storage(parsePayload('<Storage/>')).state,'unverified');
});

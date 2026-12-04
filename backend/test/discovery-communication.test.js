import test from 'node:test';
import assert from 'node:assert/strict';
import http from 'node:http';
import {createHash} from 'node:crypto';
import {createIsapiTransport,PATHS} from '../src/adapters/recorders/hikvision/transport.js';
import {detectHikvision} from '../src/adapters/recorders/hikvision/discovery.js';
import {detectionDiagnostic} from '../src/routes/discovery.js';
import {DiagnosticError} from '../src/diagnostics/errors.js';
import {createInventoryAdmin} from '../src/inventory/admin.js';
import {createApp} from '../src/app.js';
const credentials={username:'fixture',password:'FICTITIOUS_ONLY'};
for(const scenario of ['silent','headers','digest'])test('HTTP evidence distinguishes absent response from slow operation: '+scenario,async()=>{
 const server=http.createServer((req,res)=>{
  if(scenario==='silent')return;
  if(scenario==='digest'&&!req.headers.authorization){res.writeHead(401,{'WWW-Authenticate':'Digest realm="fixture", nonce="nonce", qop="auth"'});res.end();return;}
  if(scenario==='headers'){res.writeHead(200);res.flushHeaders();}
 });await new Promise(r=>server.listen(0,'127.0.0.1',r));
 try{
  // This test classifies evidence after a real loopback exchange, not whether
  // an emulator can deliver headers in 120ms. Keep a real bounded timeout and
  // sufficient scheduling margin; no operational transport default is changed.
  const transport=createIsapiTransport({ip:'127.0.0.1',port:server.address().port,protocol:'http'},credentials,{timeoutMs:2000,logicalTimeoutMs:1000});
  await assert.rejects(()=>detectHikvision({transport,credentials}),error=>{
   assert.equal(error.category,'timeout');assert.equal(error.response_received,scenario!=='silent');assert.equal(error.stage,'identity');
   const diagnostic=detectionDiagnostic(error);assert.equal(diagnostic.attempts.length,1);assert.equal(diagnostic.attempts[0].category,'timeout');assert.equal(diagnostic.response_received,scenario!=='silent');assert.doesNotMatch(JSON.stringify(diagnostic),/FICTITIOUS_ONLY|Authorization|nonce/);return true;
  });
 }finally{server.closeAllConnections();await new Promise(r=>server.close(r));}
});
test('previous authenticated response is retained for optional HDD timeout; registration remains possible',async()=>{
 const result=await detectHikvision({credentials,transport:{async get(path){
  if(path===PATHS.info)return {authenticated:true,http_status:200,body:'<DeviceInfo><model>DS-7104HGHI-F1</model></DeviceInfo>'};
  if(path===PATHS.channels)return {body:JSON.stringify({ChanStatus:[{chanNo:1,online:1,signal:0}]})};
  throw new DiagnosticError('timeout','fixture');
 }}});assert.equal(result.authentication_verified,true);assert.equal(result.channel_count,1);assert.equal(result.storage.category,'timeout');assert.equal(result.attempts.at(-1).response_received,true);
});
test('technical serializer only returns known stages, fixed endpoints and bounded numeric evidence',()=>{
 const e={stage:'identity',response_received:false,attempts:[{path:PATHS.info,stage:'identity',category:'timeout',duration_ms:123,http_status:200,password:'PRIVATE_SECRET',body:'PRIVATE_SECRET'},{path:'/ISAPI/PRIVATE_SECRET',stage:'identity',category:'timeout'},{path:PATHS.info,stage:'PRIVATE_SECRET',category:'timeout'}]};
 const d=detectionDiagnostic(e);assert.equal(d.attempts.length,1);assert.doesNotMatch(JSON.stringify(d),/PRIVATE_SECRET|password|body/);assert.equal(detectionDiagnostic({stage:'PRIVATE_SECRET'}),undefined);
});
test('administrative detection API exposes safe evidence without credentials or raw technical payloads',async()=>{
 const token='c'.repeat(43),error=Object.assign(new DiagnosticError('timeout','Consulta de identidad agotada.',408),{stage:'identity',response_received:false,attempts:[{path:PATHS.info,stage:'identity',category:'timeout',duration_ms:120,body:'PRIVATE_SECRET'}]});
 const server=createApp({allowedOrigins:['https://tauri.localhost'],inventoryAdmin:createInventoryAdmin({tokenHash:createHash('sha256').update(token).digest('hex'),production:false}),discoveryService:{async detect(){throw error;}}}).listen(0,'127.0.0.1');await new Promise(r=>server.once('listening',r));
 try{const r=await fetch('http://127.0.0.1:'+server.address().port+'/api/inventory/detections',{method:'POST',headers:{Origin:'https://tauri.localhost',Authorization:'Bearer '+token,'Content-Type':'application/json'},body:'{}'});assert.equal(r.status,408);const body=await r.json();assert.equal(body.diagnostic.response_received,false);assert.equal(body.category,'timeout');assert.doesNotMatch(JSON.stringify(body),/PRIVATE_SECRET/);}finally{await new Promise(r=>server.close(r));}
});

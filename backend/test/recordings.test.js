import test from 'node:test';
import assert from 'node:assert/strict';
import http from 'node:http';
import { createHash } from 'node:crypto';
import { parsePayload } from '../src/adapters/recorders/hikvision/parse.js';
import { recordingWindow,recordingTrack,searchDescription,parseRecordingSearch,runRecordingVerification } from '../src/adapters/recorders/hikvision/recordings.js';
import { PATHS,createIsapiTransport } from '../src/adapters/recorders/hikvision/transport.js';
import { digestAuthorization } from '../src/adapters/recorders/hikvision/digest.js';
import { DiagnosticError } from '../src/diagnostics/errors.js';
const searchId='812f04e0-4089-11a3-9a0c-0305e82c2906';
const time={Time:{localTime:'2026-10-26T00:05:00-03:00',timeZone:'CST+03:00:00'}};
const window=recordingWindow(time,new Date('2026-10-26T03:05:00Z'));
const args={searchId,track:1601,window};
function response({id=searchId,track=1601,status='OK',count=1,success=true,start='2026-10-26T02:59:00Z',end='2026-10-26T03:01:00Z',type='video'}={}){
 return {CMSearchResult:{searchID:id,responseStatus:success,responseStatusStrg:status,numOfMatches:count,...(count?{matchList:{searchMatchItem:{trackID:track,timeSpan:{startTime:start,endTime:end},mediaSegmentDescriptor:{contentType:type,playbackURI:'rtsp://PRIVATE:SECRET@internal.example/video'}}}}:{})}};
}
function simulated({clock=time,result,failAt,failCategory='unsupported'}={}){const calls=[];return {calls,transport:{async get(path){calls.push({method:'GET',path});assert.equal(path,PATHS.time);if(failAt==='time')throw new DiagnosticError(failCategory,'PRIVATE_SECRET');return {body:JSON.stringify(clock),authenticated:true};},async search(body){const data=parsePayload(body).CMSearchDescription;const track=Number(data.trackList?.trackID??data.trackIDList?.trackID);calls.push({method:'POST',path:PATHS.search,body,track});if(failAt==='search')throw new DiagnosticError(failCategory,'PRIVATE_SECRET');return {body:JSON.stringify(result?result({data,track,calls}):response({id:data.searchID,track,status:track===801?'NO MATCHES':'OK',count:track===801?0:1,success:track!==801})),authenticated:true};}}};}

test('intervalo de 15 minutos usa reloj DVR y offset, cruza medianoche sin reloj del servidor',()=>{
 assert.equal(window.start,'2026-10-26T02:50:00.000Z');assert.equal(window.end,'2026-10-26T03:05:00.000Z');assert.equal(window.local_start,'2026-10-25T23:50:00-03:00');assert.equal(window.clock_difference_seconds,0);
 const naive=recordingWindow({Time:{localTime:'2026-10-26T00:05:00',timeZone:'CST+03:00:00'}});assert.equal(naive.start,window.start);
 assert.equal(recordingWindow({Time:{localTime:'2026-10-26T08:35:00+05:30',timeZone:'CST-05:30:00'}}).end,window.end);
 assert.equal(recordingWindow({Time:{localTime:'2026-10-26T03:05:00Z',timeZone:'CST+03:00:00'}}).end,window.end);
 assert.equal(Date.parse(window.end)-Date.parse(window.start),900000);
});
test('hora ambigua, fecha imposible o zona DST sin offset no generan intervalo inventado',()=>{
 for(const Time of [{},{localTime:'2026-02-30T01:00:00Z'},{localTime:'2026-10-26T00:00:00'},{localTime:'2026-10-26T00:00:00',timeZone:'CST+03:00:00DST,M3.2.0,M11.1.0'},{localTime:'2026-10-26T24:00:00Z'},{localTime:'2026-10-26T00:00:00+14:01'}])assert.throws(()=>recordingWindow({Time}),e=>e.category==='invalid_response');
 assert.ok(recordingWindow({Time:{localTime:'2026-11-01T01:05:00-04:00',timeZone:'EST5EDT,M3.2.0,M11.1.0'}}).end.endsWith('Z'));
});
test('tracks principales se calculan por canal, no concatenando ceros ni limitando a cuatro',()=>{
 assert.deepEqual([1,4,8,10,16,32].map(recordingTrack),[101,401,801,1001,1601,3201]);for(const n of [0,-1,1.5,65536,'16'])assert.throws(()=>recordingTrack(n));
 for(const variant of ['trackList','trackIDList']){const body=searchDescription({...args,variant});const data=parsePayload(body).CMSearchDescription;assert.equal(data[variant].trackID,'1601');assert.equal(data.maxResults,'1');assert.equal(data[variant==='trackList'?'searchResultPostion':'searchResultPosition'],'0');assert.equal(data.timeSpanList.timeSpan.startTime,'2026-10-26T02:50:00Z');assert.ok(!body.includes('SECRET'));}
});
test('XML/JSON de búsqueda y estructura antigua reconocen solo video del track e intervalo solicitados',()=>{
 const json=response();assert.equal(parseRecordingSearch(json,args).state,'found');assert.equal(parseRecordingSearch(response({status:'MORE'}),args).state,'found');
 const xml='<CMSearchResult xmlns="http://www.hikvision.com/ver20/XMLSchema"><searchID>{'+searchId.toUpperCase()+'}</searchID><responseStatus>true</responseStatus><responseStatusStrg>OK</responseStatusStrg><numOfMatches>1</numOfMatches><matchList><matchElement><trackID>1601</trackID><timeSpan><startTime>2026-10-25T23:59:00</startTime><endTime>2026-10-26T00:01:00</endTime></timeSpan><mediaSegmentDescriptor><contenType>video</contenType><playbackURI>PRIVATE_SECRET</playbackURI></mediaSegmentDescriptor></matchElement></matchList></CMSearchResult>';
 const observation=parseRecordingSearch(parsePayload(xml),args);assert.equal(observation.state,'found');assert.equal(observation.segment_start,'2026-10-26T02:59:00.000Z');assert.doesNotMatch(JSON.stringify(observation),/PRIVATE|SECRET|playbackURI/);
 const flat=response();const item=flat.CMSearchResult.matchList.searchMatchItem;Object.assign(item,item.timeSpan);delete item.timeSpan;assert.equal(parseRecordingSearch(flat,args).state,'found');
});
test('ausencia requiere respuesta completa válida; vacíos, errores o track inválido quedan sin verificar',()=>{
 for(const status of ['OK','NO MATCHES'])assert.equal(parseRecordingSearch(response({count:0,status,success:status==='OK'}),args).state,'not_found');
 for(const payload of [{},response({track:101}),response({id:'different'}),response({count:0,status:'MORE'}),response({type:'picture'}),response({start:'2020-01-01T00:00:00Z',end:'2020-01-01T00:01:00Z'}),response({success:false}),{CMSearchResult:{searchID:searchId,responseStatus:false,responseStatusStrg:'NO MATCHES'}}])assert.throws(()=>parseRecordingSearch(payload,args),e=>e.category==='invalid_response');
 assert.throws(()=>parseRecordingSearch(response({status:'INVALID TRACK ID',success:false,count:0}),args),e=>e.category==='unsupported');
});
test('DVR de 4/16 canales realiza búsquedas independientes sin consultar señal, HDD ni descargar video',async()=>{
 for(const count of [4,16]){const sim=simulated();assert.equal(sim.calls.length,0);const result=await runRecordingVerification({...sim,channels:Array.from({length:count},(_,i)=>i+1)});assert.equal(result.channels.length,count);assert.equal(result.channels.at(-1).track_id,count*100+1);assert.equal(sim.calls.length,count+1);assert.ok(sim.calls.every(c=>[PATHS.time,PATHS.search].includes(c.path)));assert.equal(result.channels[0].state,'found');assert.equal(result.channels.find(c=>c.number===8)?.state,count===16?'not_found':undefined);assert.ok(result.attempts.every(a=>a.started_at&&a.finished_at&&a.duration_ms>=0));assert.doesNotMatch(JSON.stringify(result),/PRIVATE|SECRET|playbackURI/);assert.equal(result.channels[0].record,undefined);}
});
test('alternativa de esquema es controlada y el formato recuperado no invalida la grabación',async()=>{
 const sim=simulated({result:({data,track})=>data.trackList?{}:response({id:data.searchID,track})});const result=await runRecordingVerification({...sim,channels:[1,16]});assert.ok(result.channels.every(c=>c.state==='found'));assert.equal(result.search_queries,3);assert.equal(result.attempts[1].category,'invalid_response');assert.equal(result.category,'normal');assert.equal(result.status,'ok');
 const invalid=simulated({result:()=>({})});const bad=await runRecordingVerification({...invalid,channels:[1]});assert.equal(bad.channels[0].state,'unverified');assert.equal(bad.search_queries,4);assert.equal(bad.category,'invalid_response');
});
test('autenticación/red/TLS/timeout cortan consultas; nunca se convierten en ausencia de grabaciones',async()=>{
 for(const category of ['authentication','no_connection','tls','timeout']){const sim=simulated({failAt:'search',failCategory:category});const result=await runRecordingVerification({...sim,channels:[1,2,3,4]});assert.equal(result.status,'error');assert.equal(result.category,category);assert.ok(result.channels.every(c=>c.state==='unverified'&&c.category===category));assert.equal(result.search_queries,1);assert.equal(sim.calls.length,2);}
 const badClock=simulated({clock:{Time:{}}});const result=await runRecordingVerification({...badClock,channels:[1,2]});assert.equal(badClock.calls.length,1);assert.equal(result.window,null);assert.ok(result.channels.every(c=>c.state==='unverified'));
});
test('inventario vacío, límite de consultas y aborto no generan consultas automáticas ni ausencia falsa',async()=>{
 const empty=simulated();assert.equal((await runRecordingVerification({...empty,channels:[]})).category,'inventory_empty');assert.equal(empty.calls.length,0);
 const sim=simulated();const result=await runRecordingVerification({...sim,channels:[1,2,3],searchLimit:1});assert.equal(result.search_queries,1);assert.deepEqual(result.channels.map(c=>c.state),['found','unverified','unverified']);assert.equal(result.channels[1].category,'query_limit');
 const abort=new AbortController();abort.abort();const stopped=simulated();assert.equal((await runRecordingVerification({...stopped,channels:[1],signal:abort.signal})).category,'timeout');assert.equal(stopped.calls.length,0);
});
test('Digest POST firma el método real sin cambiar el vector GET existente',()=>{
 const hash=value=>createHash('md5').update(value).digest('hex'),path=PATHS.search;
 const response=hash(hash('tester:fixture:TEST_SECRET')+':n:00000001:c:auth:'+hash('POST:'+path));
 const header=digestAuthorization('Digest realm="fixture",nonce="n",qop="auth"',{username:'tester',password:'TEST_SECRET'},path,{method:'POST',cnonce:'c'});assert.ok(header.includes('response="'+response+'"'));assert.ok(!header.includes('TEST_SECRET'));assert.throws(()=>digestAuthorization('Digest realm="fixture",nonce="n"',{username:'u',password:'p'},path,{method:'PUT'}));
});
test('transporte limita POST exclusivamente a search, Digest correcto, sin redirecciones ni descargas',async()=>{
 const requests=[];const server=http.createServer((req,res)=>{let body='';req.on('data',chunk=>body+=chunk);req.on('end',()=>{requests.push({method:req.method,url:req.url,auth:req.headers.authorization,body});if(!req.headers.authorization)res.writeHead(401,{'WWW-Authenticate':'Digest realm="fixture",nonce="n",qop="auth"'}).end();else res.end(JSON.stringify(response({count:0,status:'NO MATCHES',success:false})));});});
 await new Promise(r=>server.listen(0,'127.0.0.1',r));
 try{const transport=createIsapiTransport({ip:'127.0.0.1',port:server.address().port,protocol:'http'},{username:'tester',password:'TEST_SECRET'});const body=searchDescription(args);await transport.search(body);assert.equal(requests.length,2);assert.ok(requests.every(r=>r.method==='POST'&&r.url===PATHS.search&&r.body===body));const header=requests[1].auth,cnonce=/cnonce="([^"]+)"/.exec(header)[1];assert.equal(header,digestAuthorization('Digest realm="fixture",nonce="n",qop="auth"',{username:'tester',password:'TEST_SECRET'},PATHS.search,{method:'POST',cnonce}));
  for(const path of [PATHS.search,'/ISAPI/ContentMgmt/download','/ISAPI/ContentMgmt/record/control/manual/start/tracks/101'])await assert.rejects(()=>transport.get(path),e=>e.category==='configuration');await assert.rejects(()=>transport.search('x'.repeat(8193)),e=>e.category==='configuration');assert.equal(requests.length,2);
 }finally{server.closeAllConnections();await new Promise(r=>server.close(r));}
});

test('ResponseStatus XML de formato 5/6 recupera esquema sin ocultar autenticación o fallas explícitas',async()=>{
 for(const code of [5,6]){const sim=simulated();const search=sim.transport.search;sim.transport.search=async body=>parsePayload(body).CMSearchDescription.trackList?{body:'<ResponseStatus><statusCode>'+code+'</statusCode><subStatusCode>badXmlContent</subStatusCode></ResponseStatus>'}:search(body);const result=await runRecordingVerification({...sim,channels:[1]});assert.equal(result.channels[0].state,'found');assert.equal(result.search_queries,2);}
 const sim=simulated();sim.transport.search=async()=>({body:'<ResponseStatus><statusCode>4</statusCode><subStatusCode>notAuthorized</subStatusCode></ResponseStatus>'});const result=await runRecordingVerification({...sim,channels:[1,2]});assert.equal(result.category,'authentication');assert.equal(result.search_queries,1);assert.ok(result.channels.every(c=>c.state==='unverified'));
 const utc=recordingWindow({Time:{localTime:'2026-10-26T03:05:00Z',timeZone:'CST+03:00:00'}});assert.equal(utc.local_end,'2026-10-26T00:05:00-03:00');
});
test('HTTP 400 clasifica autenticación y error de dispositivo antes de intentar otro formato',async()=>{
 for(const [code,subStatus,category]of [[4,'notAuthorized','authentication'],[3,'deviceError','device_error'],[5,'badXmlFormat','invalid_response']]){
  let calls=0;const server=http.createServer((_req,res)=>{calls++;res.writeHead(400).end('<ResponseStatus><statusCode>'+code+'</statusCode><subStatusCode>'+subStatus+'</subStatusCode></ResponseStatus>');});await new Promise(r=>server.listen(0,'127.0.0.1',r));
  try{const transport=createIsapiTransport({ip:'127.0.0.1',port:server.address().port,protocol:'http'},{username:'fixture',password:'SIMULATED_ONLY'});await assert.rejects(()=>transport.search(searchDescription(args)),e=>e.category===category);assert.equal(calls,1);}finally{server.closeAllConnections();await new Promise(r=>server.close(r));}
 }
});


test('JSON documentado con matchList en array y alias de posición distinguen variantes de firmware',()=>{
 const data=response();data.CMSearchResult.matchList=[data.CMSearchResult.matchList];assert.equal(parseRecordingSearch(data,args).state,'found');
 const empty=response({status:'NO MATCHES',success:false,count:0});empty.CMSearchResult.matchList=[];assert.equal(parseRecordingSearch(empty,args).state,'not_found');
 for(const variant of ['trackList','trackIDList']){const body=searchDescription({...args,variant}),parsed=parsePayload(body).CMSearchDescription;assert.equal(parsed[variant==='trackList'?'searchResultPostion':'searchResultPosition'],'0');assert.equal(parsed[variant==='trackList'?'searchResultPosition':'searchResultPostion'],undefined);}
});

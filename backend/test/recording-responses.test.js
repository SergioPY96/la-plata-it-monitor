import http from 'node:http';
import {createIsapiTransport} from '../src/adapters/recorders/hikvision/transport.js';
import test from 'node:test';
import assert from 'node:assert/strict';
import {parsePayload} from '../src/adapters/recorders/hikvision/parse.js';
import {parseRecordingSearch,runRecordingVerification,recordingWindow} from '../src/adapters/recorders/hikvision/recordings.js';
import {recordingErrorTechnical,dateShape} from '../src/adapters/recorders/hikvision/recording-technical.js';
const id='812f04e0-4089-11a3-9a0c-0305e82c2906',clock={Time:{localTime:'2026-10-26T12:00:00-03:00',timeZone:'CST+3:0:0'}},window=recordingWindow(clock,new Date(),'24h'),context={searchId:id,track:1601,window,videoOnly:true};
const segment=(track=1601,start='2026-10-26T14:00:00Z',end='2026-10-26T14:30:00Z')=>({trackID:track,timeSpan:{startTime:start,endTime:end},mediaSegmentDescriptor:{contentType:'video',playbackURI:'rtsp://admin:PRIVATE_SECRET@172.168.126.8/secret-file'}});
const page=(records=[segment()],options={})=>({CMSearchResult:{searchID:id,responseStatus:true,responseStatusStrg:'OK',numOfMatches:records.length,matchList:{searchMatchItem:records},...options}});
function reason(payload,expected,field){assert.throws(()=>parseRecordingSearch(payload,context),error=>{const report=recordingErrorTechnical(error);assert.equal(report.reason,expected);if(field)assert.equal(report.issues[0].field,field);assert.doesNotMatch(JSON.stringify(report),/PRIVATE_SECRET|172\.168|playbackURI|secret-file/);return error.category==='invalid_response';});}
function simulation(answer){const calls=[];return {calls,transport:{async get(){return {body:JSON.stringify(clock),http_status:200};},async search(body){const query=parsePayload(body).CMSearchDescription,track=Number(query.trackList?.trackID??query.trackIDList?.trackID),position=Number(query.searchResultPostion??query.searchResultPosition);calls.push({track,position});const value=await answer({query,track,position});return {body:typeof value==='string'?value:JSON.stringify(value),http_status:200};}}};}

test('motivos de rechazo identifican estructura, identidad, estado y conteos sin incluir valores del DVR',()=>{
 reason({OTHER:{password:'PRIVATE_SECRET'}},'root_unrecognized');reason(page([],{searchID:'PRIVATE_SECRET'}),'search_id_mismatch');reason(page([],{responseStatus:'PRIVATE_SECRET'}),'response_flag_invalid');reason(page([],{responseStatusStrg:'http://172.168.126.8'}),'response_status_invalid');reason(page([],{numOfMatches:'PRIVATE_SECRET'}),'count_missing_or_invalid');reason(page([],{numOfMatches:1}),'count_mismatch');reason(page([],{matchList:{PRIVATE_SECRET:'172.168.126.8'}}),'list_unrecognized');reason(page([],{matchList:{searchMatchItem:[],matchElement:[]}}),'list_ambiguous');
});
test('fechas clasifican campo ausente, formato, calendario, offset, orden y solapamiento',()=>{
 for(const [start,end,expected,field]of [[undefined,'2026-10-26T14:30:00Z','date_missing','start_time'],['PRIVATE_SECRET','2026-10-26T14:30:00Z','date_format_invalid','start_time'],['2026-02-30T14:00:00Z','2026-10-26T14:30:00Z','date_calendar_invalid','start_time'],['2026-10-26T14:00:00+14:01','2026-10-26T14:30:00Z','date_offset_invalid','start_time'],['2026-10-26T14:00:00Z','PRIVATE_SECRET','date_format_invalid','end_time'],['2026-10-26T14:30:00Z','2026-10-26T14:00:00Z','segment_order_invalid','time_span'],['2020-01-01T00:00:00Z','2020-01-01T01:00:00Z','segment_outside_interval','time_span']]){const item=segment(1601,start,end);if(start===undefined)delete item.timeSpan.startTime;reason(page([item]),expected,field);}
});
test('horas locales distinguen zona desconocida, hora ambigua y hora inexistente sin suponer offset',()=>{
 for(const [zone,start,end,expected]of [['PRIVATE_SECRET','2026-10-26T11:00:00','2026-10-26T11:30:00','timezone_missing_or_unsupported'],['EST5EDT,M3.2.0,M11.1.0','2026-11-01T01:30:00','2026-11-01T02:00:00','local_time_ambiguous'],['EST5EDT,M3.2.0,M11.1.0','2026-03-08T02:30:00','2026-03-08T03:00:00','local_time_nonexistent']]){
  assert.throws(()=>parseRecordingSearch(page([segment(1601,start,end)]),{...context,window:{...window,time_zone:zone}}),error=>{assert.equal(recordingErrorTechnical(error).reason,expected);assert.doesNotMatch(JSON.stringify(recordingErrorTechnical(error)),/PRIVATE_SECRET/);return true;});
 }
});
test('página de firmware con 64 segmentos se acepta sin imponer el tamaño solicitado de 40',()=>{
 const records=Array.from({length:64},(_,i)=>segment(1601,new Date(Date.parse(window.end)-(i+2)*60000).toISOString(),new Date(Date.parse(window.end)-(i+1)*60000).toISOString()));
 const data=parseRecordingSearch(page(records),context);assert.equal(data.matches,64);assert.equal(data.technical.requested_page_exceeded,true);assert.equal(data.invalid_items,0);assert.equal(data.technical.reason,'ok');reason(page(Array.from({length:257},()=>segment())),'page_size_limit');
});
test('conteo incoherente o ausente conserva evidencia, con incompletitud y sin una ausencia falsa',()=>{
 for(const options of [{numOfMatches:99},{numOfMatches:undefined},{numOfMatches:0}]){const data=parseRecordingSearch(page([segment()],options),context);assert.equal(data.state,'found');assert.ok(data.incomplete_reason);assert.equal(data.technical.received_count,1);}
 reason(page([],{numOfMatches:undefined,responseStatus:false,responseStatusStrg:'NO MATCHES'}),'count_missing_or_invalid');
});
test('XML antiguo con namespaces, listas múltiples, espacios y descriptor vacío admite solo video identificado',()=>{
 const xml='<h:CMSearchResult xmlns:h="http://172.168.126.8/private"><h:searchID>{'+id.toUpperCase()+'}</h:searchID><h:responseStatus>1</h:responseStatus><h:responseStatusStrg>OK</h:responseStatusStrg><h:numOfMatches> 2 </h:numOfMatches><h:matchList>'+[1,2].map(i=>'<h:matchElement><h:trackID>1601</h:trackID><h:startTime>2026-10-26T1'+i+':00:00.0000000-0300</h:startTime><h:endTime>2026-10-26T1'+i+':30:00-03:00</h:endTime><h:mediaSegmentDescriptor/></h:matchElement>').join('')+'</h:matchList></h:CMSearchResult>';
 // Ambos segmentos deben cruzar la ventana absoluta, cuyo fin es a las 15 UTC.
 const data=parseRecordingSearch(parsePayload(xml),{...context,window:{...window,end:'2026-10-26T16:00:00Z'}});assert.equal(data.state,'found');assert.equal(data.matches,2);assert.equal(data.invalid_items,0);assert.doesNotMatch(JSON.stringify(data),/172\.168/);
});
test('segmentos defectuosos no borran los válidos y conservan motivo acotado por elemento',()=>{
 const records=[segment(),segment(1601,'PRIVATE_SECRET','PRIVATE_SECRET'),segment(101),{...segment(),mediaSegmentDescriptor:{contentType:'picture'}}];const data=parseRecordingSearch(page(records),context);assert.equal(data.state,'found');assert.equal(data.invalid_items,3);assert.deepEqual(data.technical.issues.map(i=>i.reason),['date_format_invalid','track_mismatch','media_type_invalid']);assert.equal(data.technical.issues[0].field,'start_time');assert.equal(data.technical.issues[0].date.iso_layout,false);assert.doesNotMatch(JSON.stringify(data),/PRIVATE_SECRET|172\.168|playbackURI/);
 assert.deepEqual(dateShape('2026-10-26T11:00:00.1234567-0300'),{present:true,scalar:true,iso_layout:true,fraction_digits:7,offset:'compact'});
});
test('reproduce 5 encontrados / 1 sin coincidencias / 10 desconocidos y conserva resultados válidos por canal',async()=>{
 const found=new Set([5,11,12,13,16]);const sim=simulation(({query,track})=>{const channel=Math.floor(track/100);if(channel===8)return page([],{searchID:query.searchID,responseStatus:false,responseStatusStrg:'NO MATCHES'});return page([found.has(channel)?segment(track):segment(track,'PRIVATE_SECRET 172.168.126.8')],{searchID:query.searchID});});
 const data=await runRecordingVerification({...sim,channels:Array.from({length:16},(_,i)=>i+1),period:'24h'});assert.equal(data.channels.filter(c=>c.state==='found').length,5);assert.equal(data.channels.filter(c=>c.state==='not_found').length,1);assert.equal(data.channels.filter(c=>c.state==='unverified').length,10);assert.equal(data.channels[7].state,'not_found');assert.ok(data.channels.filter(c=>found.has(c.number)).every(c=>c.latest_verified));assert.ok(data.channels.filter(c=>c.state==='unverified').every(c=>c.technical.reason==='date_format_invalid'&&!c.search_complete));assert.ok(data.attempts.filter(a=>a.category==='invalid_response').every(a=>a.technical.http_status===200&&a.technical.format==='json'));assert.doesNotMatch(JSON.stringify(data),/PRIVATE_SECRET|172\.168|playbackURI/);
});
test('XML mal formado y declaraciones prohibidas generan diagnóstico seguro, no ausencias',async()=>{
 for(const [body,expected]of [['<CMSearchResult>PRIVATE_SECRET 172.168.126.8','xml_malformed'],['<!DOCTYPE x [<!ENTITY e SYSTEM "file:///secret">]><CMSearchResult/>','xml_forbidden_declaration']]){const sim=simulation(()=>body),data=await runRecordingVerification({...sim,channels:[1]});assert.equal(data.channels[0].state,'unverified');assert.equal(data.channels[0].technical.reason,expected);assert.doesNotMatch(JSON.stringify(data),/PRIVATE_SECRET|172\.168|file:\/\//);}
});
test('páginas grandes mantienen paginación por conteo real y resultados independientes del período',async()=>{
 for(const period of ['15m','24h','7d']){const sim=simulation(({query,track,position})=>{const span=query.timeSpanList.timeSpan,end=Date.parse(span.endTime);const records=Array.from({length:position?1:64},(_,i)=>segment(track,new Date(end-(position?500:(i+2)*1000)).toISOString(),new Date(end-(position?250:(i+1)*1000)).toISOString()));return page(records,{searchID:query.searchID,responseStatusStrg:position?'OK':'MORE'});});const data=await runRecordingVerification({...sim,channels:[1],period});assert.deepEqual(sim.calls.map(c=>c.position),[0,64]);assert.equal(data.channels[0].state,'found');assert.equal(data.channels[0].latest_verified,true);assert.equal(data.period,period);}
});
test('una página que repite un subconjunto no confirma falsamente la última grabación',async()=>{
 const sim=simulation(({query,track,position})=>page(position?[segment(track)]:[segment(track),segment(track,'2026-10-26T13:00:00Z','2026-10-26T13:30:00Z')],{searchID:query.searchID,responseStatusStrg:position?'OK':'MORE'}));
 const data=await runRecordingVerification({...sim,channels:[1],period:'24h'});assert.deepEqual(sim.calls.map(c=>c.position),[0,2]);assert.equal(data.channels[0].state,'found');assert.equal(data.channels[0].latest_verified,false);assert.equal(data.channels[0].technical.reason,'pagination_stalled');assert.equal(data.channels[0].search_complete,false);
});

test('transporte informa tamaño excedido sin conservar cuerpo, credenciales ni dirección',async()=>{
 const server=http.createServer((_req,res)=>res.end('PRIVATE_SECRET 172.168.126.8'.repeat(10)));await new Promise(r=>server.listen(0,'127.0.0.1',r));
 try{const transport=createIsapiTransport({ip:'127.0.0.1',port:server.address().port,protocol:'http'},{username:'fixture',password:'SIMULATED_ONLY'},{maxBytes:32});await assert.rejects(()=>transport.search('<CMSearchDescription/>'),error=>{const technical=recordingErrorTechnical(error);assert.equal(technical.reason,'response_size_limit');assert.equal(technical.http_status,200);assert.ok(technical.response_bytes>32);assert.doesNotMatch(JSON.stringify(technical),/PRIVATE_SECRET|172\.168|SIMULATED_ONLY/);return error.category==='invalid_response';});}
 finally{server.closeAllConnections();await new Promise(r=>server.close(r));}
});
test('rechazo HTTP de formato mantiene el estado y solo indicadores anonimizados',async()=>{
 const server=http.createServer((_req,res)=>res.writeHead(400).end('<ResponseStatus><statusCode>5</statusCode><subStatusCode>PRIVATE_SECRET 172.168.126.8</subStatusCode></ResponseStatus>'));await new Promise(r=>server.listen(0,'127.0.0.1',r));
 try{const transport=createIsapiTransport({ip:'127.0.0.1',port:server.address().port,protocol:'http'},{username:'fixture',password:'SIMULATED_ONLY'});await assert.rejects(()=>transport.search('<CMSearchDescription/>'),error=>{const technical=recordingErrorTechnical(error);assert.equal(technical.reason,'request_format_rejected');assert.equal(technical.http_status,400);assert.equal(technical.format,'xml');assert.doesNotMatch(JSON.stringify(technical),/PRIVATE_SECRET|172\.168/);return error.category==='invalid_response';});}
 finally{server.closeAllConnections();await new Promise(r=>server.close(r));}
});

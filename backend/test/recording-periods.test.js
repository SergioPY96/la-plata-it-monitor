import test from 'node:test';
import assert from 'node:assert/strict';
import {parsePayload} from '../src/adapters/recorders/hikvision/parse.js';
import {recordingWindow,recordingIntervals,recordingPeriod,parseRecordingSearch,runRecordingVerification} from '../src/adapters/recorders/hikvision/recordings.js';
import {parseDvrInstant,displayDvrDate} from '../src/adapters/recorders/hikvision/recording-time.js';
import {DiagnosticError} from '../src/diagnostics/errors.js';
const clock={Time:{localTime:'2026-10-26T12:00:00.1234567-0300',timeZone:' CST+3:0:0 '}};
function match(track,start,end){return {trackID:track,timeSpan:{startTime:start,endTime:end},mediaSegmentDescriptor:{contentType:'video',playbackURI:'rtsp://PRIVATE_SECRET@internal/file'}};}
function result(query,records=[],status=records.length?'OK':'NO MATCHES'){return {CMSearchResult:{searchID:query.searchID,responseStatus:status!=='NO MATCHES',responseStatusStrg:status,numOfMatches:records.length,matchList:{searchMatchItem:records}}};}
function simulator(search=()=>[]){const calls=[];return {calls,transport:{async get(){calls.push({method:'GET'});return {body:JSON.stringify(clock)};},async search(body){const query=parsePayload(body).CMSearchDescription,track=Number(query.trackList?.trackID??query.trackIDList?.trackID),position=Number(query.searchResultPostion??query.searchResultPosition),span={start:query.timeSpanList.timeSpan.startTime,end:query.timeSpanList.timeSpan.endTime};calls.push({method:'POST',track,position,span,id:query.searchID,max:Number(query.maxResults)});const answer=await search({query,track,position,span,calls});return {body:typeof answer==='string'?answer:JSON.stringify(Array.isArray(answer)?result(query,answer):answer)};}}};}

test('períodos permitidos, duración absoluta y particiones contiguas desde el intervalo más reciente',()=>{
 for(const [period,minutes,chunks]of [['15m',15,1],['24h',1440,4],['7d',10080,7]]){const window=recordingWindow(clock,new Date(),period),parts=recordingIntervals(window);assert.equal(Date.parse(window.end)-Date.parse(window.start),minutes*60000);assert.equal(parts.length,chunks);assert.equal(parts[0].end,window.end);assert.equal(parts.at(-1).start,window.start);assert.ok(parts.every((p,i)=>i===0||p.end===parts[i-1].start));}
 for(const period of ['1d','30d','__proto__',null,{},15])assert.throws(()=>recordingPeriod(period),e=>e.category==='configuration');
});
test('fechas de firmware con fracciones largas, espacios, offset compacto y zona POSIX corta',()=>{
 const window=recordingWindow(clock);assert.equal(window.end,'2026-10-26T15:00:00.123Z');assert.equal(window.local_end,'2026-10-26T12:00:00-03:00');
 assert.equal(parseDvrInstant(' 2026-10-26T12:00:00.999999999-03:00 ').ms,Date.parse('2026-10-26T15:00:00.999Z'));
 assert.equal(parseDvrInstant('2026-10-26T12:00:00','CST+3:0:0').ms,Date.parse('2026-10-26T15:00:00Z'));
 assert.equal(recordingWindow({Time:{localTime:'2026-10-26T15:00:00',timeType:'UTC',timeZone:'CST+03:00:00'}}).end,'2026-10-26T15:00:00.000Z');
});
test('IANA y POSIX DST resuelven cada fecha histórica; horas ambiguas o inexistentes no se adivinan',()=>{
 const zone='EST5EDT,M3.2.0/02:00:00,M11.1.0/02:00:00';
 assert.equal(parseDvrInstant('2026-07-01T12:00:00',zone).offset,-240);assert.equal(parseDvrInstant('2026-01-01T12:00:00',zone).offset,-300);
 for(const value of ['2026-11-01T01:30:00','2026-03-08T02:30:00'])assert.throws(()=>parseDvrInstant(value,zone));
 assert.equal(parseDvrInstant('2026-11-01T01:30:00-04:00',zone).offset,-240);
 assert.equal(parseDvrInstant('2026-07-01T12:00:00','America/New_York').offset,-240);assert.throws(()=>parseDvrInstant('2026-11-01T01:30:00','America/New_York'));
 const window=recordingWindow({Time:{localTime:'2026-11-03T12:00:00-05:00',timeZone:zone}},new Date(),'7d');assert.ok(window.local_start.endsWith('-04:00'));assert.ok(window.local_end.endsWith('-05:00'));assert.equal(Date.parse(window.end)-Date.parse(window.start),604800000);
 const south='CST+3:00:00DST01:00:00,M10.1.0/00:00:00,M3.4.0/00:00:00';assert.equal(parseDvrInstant('2026-11-10T12:00:00',south).offset,-120);assert.equal(parseDvrInstant('2026-07-10T12:00:00',south).offset,-180);assert.match(displayDvrDate(Date.parse('2026-07-10T15:00:00Z'),south),/12:00:00-03:00/);
});
test('regresión de parser: páginas con varios elementos XML y fechas antiguas no rechazan toda la respuesta',()=>{
 const window=recordingWindow(clock,new Date(),'24h'),id='812f04e0-4089-11a3-9a0c-0305e82c2906';
 const xml='<CMSearchResult xmlns="http://www.hikvision.com/ver20/XMLSchema"><searchID>{'+id+'}</searchID><responseStatus>1</responseStatus><responseStatusStrg>MORE</responseStatusStrg><numOfMatches>2</numOfMatches><matchList>'+['2026-10-26T10:00:00.0000000','2026-10-26T11:00:00.0000000'].map(start=>'<searchMatchItem><trackID>1601</trackID><timeSpan><startTime>'+start+'</startTime><endTime>2026-10-26T11:30:00</endTime></timeSpan><mediaSegmentDescriptor><contenType>video</contenType></mediaSegmentDescriptor></searchMatchItem>').join('')+'</matchList></CMSearchResult>';
 const page=parseRecordingSearch(parsePayload(xml),{searchId:id,track:1601,window});assert.equal(page.matches,2);assert.equal(page.has_more,true);assert.equal(page.segment_start,'2026-10-26T14:00:00.000Z');assert.equal(page.invalid_items,0);
 const flat={CMSearchResult:{searchID:id,responseStatus:' true ',responseStatusStrg:'OK',numOfMatches:1,matchList:{searchMatchItem:{trackID:1601,startTime:'2026-10-26T14:00:00Z',endTime:'2026-10-26T14:30:00Z'}}}};
 assert.throws(()=>parseRecordingSearch(flat,{searchId:id,track:1601,window}));assert.equal(parseRecordingSearch(flat,{searchId:id,track:1601,window,videoOnly:true}).state,'found');
});
test('paginación usa searchID estable y avanza por resultados; calcula la última entre páginas desordenadas',async()=>{
 const sim=simulator(({query,track,position,span})=>result(query,[match(track,new Date(Date.parse(span.end)-(position?3600000:7200000)).toISOString(),new Date(Date.parse(span.end)-60000).toISOString())],position===0?'MORE':'OK'));
 const data=await runRecordingVerification({...sim,channels:[16],period:'24h'}),channel=data.channels[0],calls=sim.calls.filter(c=>c.method==='POST');
 assert.equal(data.status,'warning');assert.equal(channel.search_complete,false);assert.equal(channel.state,'found');assert.equal(channel.latest_verified,true);assert.equal(channel.last_recording_at,new Date(Date.parse(data.window.end)-3600000).toISOString());assert.deepEqual(calls.map(c=>c.position),[0,1]);assert.equal(calls[0].id,calls[1].id);assert.ok(calls.every(c=>c.max===40));assert.equal(channel.intervals.length,1);assert.doesNotMatch(JSON.stringify(data),/PRIVATE_SECRET|playbackURI/);
});
test('ausencia por movimiento es neutral: se recorren 7 intervalos por canal sin emitir fallas ni alertas',async()=>{
 const sim=simulator(),data=await runRecordingVerification({...sim,channels:Array.from({length:16},(_,i)=>i+1),period:'7d'});assert.equal(data.search_queries,112);assert.equal(data.status,'ok');assert.equal(data.category,'normal');assert.ok(data.channels.every(c=>c.state==='not_found'&&c.search_complete&&c.last_recording_at===null));assert.equal(data.window.period,'7d');
});
test('hallazgo en intervalo antiguo exige que todos los más recientes estén completos',async()=>{
 const end=Date.parse(recordingWindow(clock,new Date(),'7d').end);const sim=simulator(({query,track,span})=>Date.parse(span.end)>end-2*86400000?[]:result(query,[match(track,new Date(Date.parse(span.end)-3600000).toISOString(),new Date(Date.parse(span.end)-1800000).toISOString())]));const data=await runRecordingVerification({...sim,channels:[4],period:'7d'});assert.equal(data.search_queries,3);assert.equal(data.channels[0].latest_verified,true);assert.equal(data.channels[0].state,'found');
});
test('página repetida no provoca bucle ni falsa última; conserva evidencia con aviso parcial',async()=>{
 const sim=simulator(({query,track,span})=>result(query,[match(track,new Date(Date.parse(span.end)-600000).toISOString(),span.end)],'MORE'));const data=await runRecordingVerification({...sim,channels:[1],period:'24h'});assert.equal(data.search_queries,2);assert.equal(data.channels[0].state,'found');assert.equal(data.channels[0].latest_verified,false);assert.equal(data.channels[0].category,'pagination_stalled');assert.equal(data.channels[0].search_complete,false);
});
test('límites global, por canal y de páginas impiden búsquedas indefinidas y ausencia falsa',async()=>{
 const empty=simulator(),partial=await runRecordingVerification({...empty,channels:[1,2],period:'7d',searchLimit:2});assert.equal(partial.search_queries,2);assert.ok(partial.channels.every(c=>c.state==='unverified'&&!c.search_complete&&c.category==='query_limit'));
 const pages=simulator(({query,track,position,span})=>result(query,[match(track,new Date(Date.parse(span.end)-(position+1)*60000).toISOString(),span.end)],'MORE'));
 const limit=await runRecordingVerification({...pages,channels:[1,2],period:'24h',pageLimit:2,channelLimit:2});assert.equal(limit.search_queries,4);assert.ok(limit.channels.every(c=>c.state==='found'&&!c.latest_verified&&c.category==='query_limit'));
 const channel=simulator(),channelData=await runRecordingVerification({...channel,channels:[1],period:'7d',channelLimit:2});assert.equal(channelData.search_queries,2);assert.equal(channelData.channels[0].state,'unverified');
});
test('error en una página posterior conserva hallazgo pero no confirma última ni oculta autenticación',async()=>{
 const sim=simulator(({query,track,position,span})=>{if(position)throw new DiagnosticError('authentication','PRIVATE_SECRET');return result(query,[match(track,new Date(Date.parse(span.end)-60000).toISOString(),span.end)],'MORE');});const data=await runRecordingVerification({...sim,channels:[1,2],period:'24h'});assert.equal(data.status,'error');assert.equal(data.channels[0].state,'found');assert.equal(data.channels[0].latest_verified,false);assert.equal(data.channels[1].state,'unverified');assert.equal(data.category,'authentication');assert.equal(data.search_queries,2);assert.doesNotMatch(JSON.stringify(data),/PRIVATE_SECRET/);
});
test('hora inválida se distingue de respuesta inválida de búsqueda y no usa reloj del servidor',async()=>{
 const sim=simulator();sim.transport.get=async()=>({body:'<Time><localTime>2026-02-30T00:00:00Z</localTime></Time>'});const data=await runRecordingVerification({...sim,channels:[1],period:'7d'});assert.equal(data.category,'invalid_time');assert.equal(data.window,null);assert.equal(sim.calls.length,0);
});

test('un registro inválido no borra un hallazgo válido ni permite afirmar la última grabación',async()=>{
 const sim=simulator(({query,track,span})=>result(query,[match(track,new Date(Date.parse(span.end)-60000).toISOString(),span.end),{trackID:track,timeSpan:{startTime:'unknown',endTime:'unknown'}}]));const data=await runRecordingVerification({...sim,channels:[16],period:'24h'});assert.equal(data.channels[0].state,'found');assert.equal(data.channels[0].latest_verified,false);assert.equal(data.channels[0].category,'invalid_response');assert.equal(data.status,'warning');assert.equal(data.search_queries,1);
 const pictures=simulator(({query,track,span})=>{const item=match(track,new Date(Date.parse(span.end)-60000).toISOString(),span.end);item.mediaSegmentDescriptor.contentType='picture';return result(query,[item]);});const bad=await runRecordingVerification({...pictures,channels:[16]});assert.equal(bad.channels[0].state,'unverified');
});

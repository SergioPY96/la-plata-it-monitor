import test from 'node:test';
import assert from 'node:assert/strict';
import {parsePayload} from '../src/adapters/recorders/hikvision/parse.js';
import {runRecordingVerification} from '../src/adapters/recorders/hikvision/recordings.js';
import {DiagnosticError} from '../src/diagnostics/errors.js';
const end=Date.parse('2026-10-26T15:00:00Z');
function simulation({count=1200,duration=21600000,offset=0,pageCount=false,empty=false,failAfter=Infinity,abort,ignoreWindow=false}={}){
 const calls=[];
 // Deterministically unordered: newest evidence is not guaranteed to be on page one.
 const records=Array.from({length:count},(_,i)=>({start:end-offset-Math.floor((i+1)*duration/(count+1)),end:end-offset-Math.floor((i+1)*duration/(count+1))+500})).reverse();
 return {calls,transport:{async get(){return {body:'<Time><localTime>2026-10-26T15:00:00Z</localTime><timeZone>UTC</timeZone></Time>'};},async search(body){
  const q=parsePayload(body).CMSearchDescription,span=q.timeSpanList.timeSpan,start=Date.parse(span.startTime),stop=Date.parse(span.endTime),position=Number(q.searchResultPosition??q.searchResultPostion),track=Number(q.trackList?.trackID??q.trackIDList?.trackID);
  calls.push({start,end:stop,position,id:q.searchID,track});if(calls.length>failAfter)throw new DiagnosticError('authentication','SECRET');
  const matching=empty?[]:records.filter(r=>ignoreWindow||r.start<stop&&r.end>start),slice=matching.slice(position,position+40);
  abort?.abort();
  return {body:JSON.stringify({CMSearchResult:{searchID:q.searchID,responseStatus:true,responseStatusStrg:position+slice.length<matching.length?'MORE':'OK',numOfMatches:pageCount?slice.length:matching.length,searchResultPosition:position,matchList:{searchMatchItem:slice.map(r=>({trackID:track,timeSpan:{startTime:new Date(r.start).toISOString(),endTime:new Date(r.end).toISOString()},mediaSegmentDescriptor:{contentType:'video',playbackURI:'rtsp://SECRET@internal/file'}}))}}})};
 }}};
}
for(const period of ['15m','24h','7d'])test(`cientos de segmentos: estrecha primero el extremo reciente (${period})`,async()=>{
 const sim=simulation({count:1200,duration:period==='15m'?900000:21600000}),data=await runRecordingVerification({...sim,channels:[1],period}),c=data.channels[0];
 assert.equal(c.state,'found');assert.equal(c.latest_verified,true);assert.equal(c.search_complete,false);assert.equal(c.coverage_status,'latest_confirmed');assert.ok(c.pending_intervals.length>0);assert.ok(c.intervals.some(i=>i.superseded));
 assert.equal(c.last_recording_at,new Date(end-Math.floor((period==='15m'?900000:21600000)/1201)).toISOString());
 assert.ok(data.search_queries<=16);assert.ok(c.intervals.every(i=>i.pages<=8));assert.ok(sim.calls[1].start>sim.calls[0].start);assert.equal(sim.calls[1].end,sim.calls[0].end);assert.equal(sim.calls[1].position,0);assert.notEqual(sim.calls[1].id,sim.calls[0].id);
 assert.doesNotMatch(JSON.stringify(data),/SECRET|playbackURI|rtsp:/);
});
test('sin conteo total: subdivide tras ocho páginas sin aumentar presupuestos',async()=>{
 const sim=simulation({count:500,duration:21600000,pageCount:true}),data=await runRecordingVerification({...sim,channels:[1],period:'24h'}),c=data.channels[0];
 assert.equal(c.latest_verified,true);assert.equal(c.search_complete,false);assert.equal(data.search_queries,15);assert.equal(c.intervals[0].pages,8);assert.equal(c.intervals[0].superseded,true);assert.equal(c.intervals[1].pages,7);
});
test('retrocede solo después de completar los intervalos recientes sin coincidencias',async()=>{
 const sim=simulation({count:1000,duration:21600000,offset:21600000}),data=await runRecordingVerification({...sim,channels:[1],period:'24h'}),c=data.channels[0];
 assert.equal(c.intervals[0].complete,true);assert.equal(c.intervals[0].pages,1);assert.equal(c.latest_verified,true);assert.ok(Date.parse(c.last_recording_at)<end-21600000);assert.equal(c.search_complete,false);assert.ok(data.search_queries<=16);
});
test('ausencia válida cubre todo el período y no se etiqueta como falla',async()=>{
 for(const period of ['15m','24h','7d']){const sim=simulation({empty:true}),d=await runRecordingVerification({...sim,channels:[1],period}),c=d.channels[0];assert.equal(c.state,'not_found');assert.equal(c.search_complete,true);assert.equal(c.latest_verified,false);assert.equal(c.coverage_status,'complete');assert.deepEqual(c.pending_intervals,[]);assert.equal(d.status,'ok');}
});
for(const channels of [4,16])test(`${channels} canales no superan los límites globales o por equipo`,async()=>{
 const sim=simulation(),d=await runRecordingVerification({...sim,channels:Array.from({length:channels},(_,i)=>i+1),period:'24h'});assert.ok(d.search_queries<=256);assert.ok(d.channels.every(c=>c.search_queries<=16&&c.latest_verified));assert.equal(d.channels.at(-1).track_id,channels*100+1);
});
test('saturación extrema, presupuesto global y plazo dejan pendientes explícitos',async()=>{
 const sim=simulation({count:1000,duration:1000}),d=await runRecordingVerification({...sim,channels:[1],period:'24h'});assert.equal(d.channels[0].state,'found');assert.equal(d.channels[0].latest_verified,false);assert.equal(d.channels[0].search_complete,false);assert.ok(d.channels[0].pending_intervals.length);assert.ok(d.search_queries<=16);
 const limited=simulation(),l=await runRecordingVerification({...limited,channels:[1,2],period:'24h',searchLimit:1});assert.equal(l.search_queries,1);assert.ok(l.channels.every(c=>!c.latest_verified&&!c.search_complete));
 const abort=new AbortController(),timed=simulation({abort}),t=await runRecordingVerification({...timed,channels:[1],period:'24h',signal:abort.signal});assert.equal(t.search_queries,1);assert.equal(t.channels[0].category,'timeout');assert.equal(t.channels[0].latest_verified,false);
});
test('fallo posterior conserva el hallazgo inicial sin confirmar última',async()=>{
 const sim=simulation({failAfter:1}),d=await runRecordingVerification({...sim,channels:[1,2],period:'24h'});assert.equal(d.category,'authentication');assert.equal(d.search_queries,2);assert.equal(d.channels[0].state,'found');assert.equal(d.channels[0].latest_verified,false);assert.equal(d.channels[1].state,'unverified');
});
test('firmware que ignora el intervalo no permite certificar una última grabación',async()=>{
 const sim=simulation({ignoreWindow:true}),d=await runRecordingVerification({...sim,channels:[1],period:'24h'});assert.equal(d.channels[0].latest_verified,false);assert.equal(d.channels[0].search_complete,false);assert.ok(d.search_queries<=16);
});

test('subintervalos vacíos no borran evidencia del intervalo padre ni certifican cobertura',async()=>{
 const sim=simulation(),search=sim.transport.search;sim.transport.search=async body=>{
  const response=await search(body);if(sim.calls.length===1)return response;
  const r=JSON.parse(response.body).CMSearchResult;r.responseStatusStrg='OK';r.numOfMatches=0;r.matchList={searchMatchItem:[]};return {body:JSON.stringify({CMSearchResult:r})};
 };
 const d=await runRecordingVerification({...sim,channels:[1],period:'24h'}),c=d.channels[0];assert.equal(c.state,'found');assert.equal(c.latest_verified,false);assert.equal(c.search_complete,false);assert.equal(c.technical.reason,'interval_inconsistent');assert.equal(d.status,'warning');assert.ok(d.search_queries<=16);
});

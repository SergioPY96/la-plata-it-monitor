import test from 'node:test';
import assert from 'node:assert/strict';
import {parsePayload} from '../src/adapters/recorders/hikvision/parse.js';
import {runRecordingVerification,searchDescription} from '../src/adapters/recorders/hikvision/recordings.js';
import {DiagnosticError} from '../src/diagnostics/errors.js';

// Reproduce only the confirmed anonymous counters; segments are synthetic, not DVR captures.
function simulator({total=293,mode='total',mutate=x=>x,legacy=false,failAt}={}){
 const calls=[];
 return {calls,transport:{async get(){return {body:'<Time><localTime>2026-10-26T15:00:00Z</localTime><timeZone>UTC</timeZone></Time>'};},async search(body){
  const q=parsePayload(body).CMSearchDescription,position=Number(q.searchResultPosition??q.searchResultPostion),track=Number(q.trackList?.trackID??q.trackIDList?.trackID);
  calls.push({position,id:q.searchID,track,canonical:q.searchResultPosition!==undefined});
  if(legacy&&(!q.trackList||q.searchResultPostion===undefined))return {body:'{}'};
  if(failAt===position)throw new DiagnosticError('authentication','SECRET');
  const records=Array.from({length:Math.min(40,total-position)},(_,j)=>{const i=position+j;return {trackID:track,timeSpan:{startTime:new Date(Date.parse('2026-10-26T14:45:00Z')+i*1000).toISOString(),endTime:new Date(Date.parse('2026-10-26T14:45:00Z')+i*1000+500).toISOString()},mediaSegmentDescriptor:{contentType:'video',playbackURI:'rtsp://SECRET@internal/video'}};});
  const result={searchID:q.searchID,responseStatus:true,responseStatusStrg:position+records.length<total?'MORE':'OK',numOfMatches:mode==='page'||mode==='last-page'&&position+records.length===total?records.length:total,searchResultPosition:position,matchList:{searchMatchItem:records}};
  return {body:JSON.stringify({CMSearchResult:mutate(result,{position,track,calls})})};
 }}};
}
for(const period of ['15m','24h','7d'])for(const mode of ['total','page','last-page'])test(`293 resultados / primera página 40 MORE: ${period}, contador ${mode}`,async()=>{
 const sim=simulator({mode}),data=await runRecordingVerification({...sim,channels:[16],period});const c=data.channels[0];
 assert.equal(data.status,period==='15m'?'ok':'warning');assert.equal(c.state,'found');assert.equal(c.search_complete,period==='15m');assert.equal(c.latest_verified,true);assert.equal(c.last_recording_at,'2026-10-26T14:49:52.000Z');
 assert.deepEqual(sim.calls.map(c=>c.position),[0,40,80,120,160,200,240,280]);assert.equal(new Set(sim.calls.map(c=>c.id)).size,1);assert.ok(sim.calls.every(c=>c.canonical));assert.equal(c.intervals[0].pages,8);
 assert.equal(data.attempts[1].technical.received_count,40);assert.equal(data.attempts[1].technical.valid_segments,40);assert.equal(data.attempts[1].technical.status,'MORE');assert.equal(data.attempts[1].technical.reason,'ok');assert.doesNotMatch(JSON.stringify(data),/SECRET|playbackURI|rtsp:/);
});
test('XML 293/40 MORE reproduce diagnóstico anónimo sin count_mismatch',async()=>{
 const sim=simulator(),original=sim.transport.search;sim.transport.search=async body=>{const r=JSON.parse((await original(body)).body).CMSearchResult;return {body:'<CMSearchResult xmlns="http://www.hikvision.com/ver20/XMLSchema"><searchID>'+r.searchID+'</searchID><responseStatus>true</responseStatus><responseStatusStrg>'+r.responseStatusStrg+'</responseStatusStrg><numOfMatches>'+r.numOfMatches+'</numOfMatches><matchList>'+r.matchList.searchMatchItem.map(x=>'<searchMatchItem><trackID>'+x.trackID+'</trackID><timeSpan><startTime>'+x.timeSpan.startTime+'</startTime><endTime>'+x.timeSpan.endTime+'</endTime></timeSpan><mediaSegmentDescriptor><contenType>video</contenType></mediaSegmentDescriptor></searchMatchItem>').join('')+'</matchList></CMSearchResult>'};};const d=await runRecordingVerification({...sim,channels:[1]});assert.equal(d.channels[0].latest_verified,true);assert.equal(d.search_queries,8);
});
for(const issue of ['premature','changed-total','wrong-offset','repeated','overlap','more-at-total'])test(`inconsistencia ${issue}: conserva hallazgo, nunca confirma última`,async()=>{
 let first;
 const sim=simulator({mutate:(r,{position})=>{if(!position)first=structuredClone(r);if(position===40){if(issue==='premature')r.responseStatusStrg='OK';if(issue==='changed-total')r.numOfMatches=294;if(issue==='wrong-offset')r.searchResultPosition=0;if(issue==='repeated')r.matchList=first.matchList;if(issue==='overlap')r.matchList.searchMatchItem[0]=first.matchList.searchMatchItem[0];}if(issue==='more-at-total'&&position===280)r.responseStatusStrg='MORE';return r;}});
 const data=await runRecordingVerification({...sim,channels:[1,2]});assert.ok(data.channels.every(c=>c.state==='found'&&!c.search_complete&&!c.latest_verified));assert.equal(data.status,'warning');assert.ok(data.search_queries<=16);
});
test('límites conservan 280 resultados parciales y no certifican la última',async()=>{
 for(const options of [{pageLimit:7,channelLimit:7},{searchLimit:7},{channelLimit:7}]){const sim=simulator({mode:'page'}),d=await runRecordingVerification({...sim,channels:[1],...options});assert.equal(d.search_queries,7);assert.equal(d.channels[0].state,'found');assert.equal(d.channels[0].latest_verified,false);assert.equal(d.channels[0].search_complete,false);}
});
test('autenticación en página posterior no dispara alternativas ni borra evidencia',async()=>{
 const sim=simulator({failAt:40}),d=await runRecordingVerification({...sim,channels:[1,2]});assert.equal(d.search_queries,2);assert.equal(d.category,'authentication');assert.equal(d.channels[0].state,'found');assert.equal(d.channels[0].latest_verified,false);assert.equal(d.channels[1].state,'unverified');
});
test('firmware estricto legacy conserva alternativa Postion acotada y reutilizada',async()=>{
 const sim=simulator({legacy:true}),d=await runRecordingVerification({...sim,channels:[1,2]});assert.equal(d.status,'ok');assert.equal(d.search_queries,18);assert.ok(d.channels.every(c=>c.latest_verified));assert.equal(sim.calls.filter(c=>c.canonical).length,2);
});
test('nombre del desplazamiento se valida y no admite inyección XML',()=>{
 assert.throws(()=>searchDescription({searchId:'812f04e0-4089-11a3-9a0c-0305e82c2906',track:101,window:{start:'2026-10-26T14:45:00Z',end:'2026-10-26T15:00:00Z'},positionTag:'searchResultPosition><secret'}));
});
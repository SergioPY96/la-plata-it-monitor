import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import {createHash} from 'node:crypto';
import {modernChannels,legacyChannels,parsePayload} from '../src/adapters/recorders/hikvision/parse.js';
import {runHikvisionDiagnostic} from '../src/adapters/recorders/hikvision/index.js';
import {PATHS} from '../src/adapters/recorders/hikvision/transport.js';
import {DiagnosticError} from '../src/diagnostics/errors.js';
import {incidentObservations} from '../src/incidents/evaluate.js';

const evidence=JSON.parse(fs.readFileSync(new URL('../../deployment/linux/channel-evidence-collection/FINAL-ANONYMIZED.json',import.meta.url)));
const baseline=JSON.parse(fs.readFileSync(new URL('../../deployment/linux/channel-metadata-audit/20261119/EVIDENCIA.json',import.meta.url)));
const records=evidence['CAPTURE.json'].records,frames=records.filter(r=>r.structure?.samples.length);
const profile=r=>({model:r.model,firmware_version:r.firmware});
const options=r=>({experimentalChanStatusList:true,profile:profile(r)});
// Reconstructed from permitted structure samples, NOT an original raw response.
const payload=r=>({ChanStatusList:{ChanStatus:r.structure.samples.map(s=>Object.fromEntries(Object.entries(s.fields).map(([k,v])=>[k,v.value])))}});
const legacy=r=>({VideoInputChannelList:{VideoInputChannel:r.legacy_pair.map(c=>({id:c.number,resDesc:c.resolution}))}});
const pal=frames.find(r=>r.firmware==='V4.83.610'),lite=frames.find(r=>r.firmware==='V4.83.614');
const inventory=r=>r.legacy_pair.map(c=>({id:String(c.number),channel_number:c.number}));
const normalized=s=>s==='normal'?'signal_present':s;

test('87 records retained; ten reconstructed frames from five DVR are not passed off as raw payloads',()=>{
 assert.equal(records.length,87);assert.equal(frames.length,10);assert.equal(new Set(frames.map(r=>r.device_key)).size,5);
 for(const r of frames){assert.deepEqual(r.structure.roots,['ChanStatusList']);assert.equal(r.format,'json');assert.equal(r.structure.truncated,false);}
});
test('experimental envelope is off by default, accepts only the exact boolean and known profile',()=>{
 for(const o of [{},{experimentalChanStatusList:'true',profile:profile(pal)},{experimentalChanStatusList:true},{experimentalChanStatusList:true,profile:{model:pal.model,firmware_version:'V4.83.611'}}])assert.throws(()=>modernChannels(payload(pal),o),e=>e.category==='invalid_response');
 assert.deepEqual(modernChannels(payload(pal),options(pal)).map(c=>c.number).sort((a,b)=>a-b),[1,2,3,4,5,6,7,8]);
});
test('PAL V4.83.610: six candidates receive fresh numeric signal evidence, not resolution or enable inference',()=>{
 const rows=modernChannels(payload(pal),options(pal));assert.ok(rows.every(c=>c.state==='normal'&&c.online===1&&c.signal===0));
 assert.equal(rows.find(c=>c.number===4).record,0);assert.equal(rows.find(c=>c.number===8).enabled,null);
 for(const c of pal.legacy_pair.filter(c=>c.state==='unverified'))assert.equal(rows.find(x=>x.number===c.number).experimental_signal.reason,'explicit_signal_flags');
});
test('Lite V4.83.614: four channels stay unverified despite numeric flags, record and enabled settings',()=>{
 const rows=modernChannels(payload(lite),options(lite));assert.equal(rows.length,4);assert.ok(rows.every(c=>c.state==='unverified'&&c.experimental_signal.reason==='profile_requires_signal_validation'));
 assert.ok(rows.every(c=>c.online===1&&c.signal===0));assert.equal(rows.find(c=>c.number===3).record,0);
});
test('all observed validated profiles retain known signal/loss; no generic other profile is authorized',()=>{
 let checks=0,loss=0;
 for(const r of frames){if(r.model==='other'){assert.throws(()=>modernChannels(payload(r),options(r)));continue;}const rows=modernChannels(payload(r),options(r));
  for(const c of r.legacy_pair.filter(c=>c.state!=='unverified')){const actual=rows.find(x=>x.number===c.number);assert.equal(normalized(actual.state),c.state);checks++;if(c.state==='no_video')loss++;}}
 assert.equal(checks,20);assert.equal(loss,2); // Other/V4.83.613 deliberately excluded from the profile allowlist.
});
test('experimental malformed, empty, ambiguous and incomplete envelopes cannot confirm signal',()=>{
 for(const body of [{ChanStatusList:{}},{ChanStatusList:[]},{ChanStatusList:{ChanStatus:[]}},{ChanStatusList:{ChanStatus:{chanNo:1}}},{ChanStatus:[],...payload(pal)},{extra:[],...payload(pal)}])assert.throws(()=>modernChannels(body,options(pal)),e=>e.category==='invalid_response');
 for(const mutate of [items=>items.pop(),items=>items[0].chanNo=items[1].chanNo,items=>items[0].chanNo=0,items=>items[0].chanNo='8',items=>items[0].chanNo=9]){const data=payload(pal);mutate(data.ChanStatusList.ChanStatus);assert.throws(()=>modernChannels(data,options(pal)),e=>e.category==='invalid_response');}
});
test('unknown/invalid flags stay per-channel; disabled and conflicting data never imply normal',()=>{
 for(const change of [{online:undefined},{signal:undefined},{signal:'0'},{signal:99},{enable:99},{enable:0},{online:0,signal:1}]){
  const data=payload(pal);Object.assign(data.ChanStatusList.ChanStatus[0],change);data.ChanStatusList.ChanStatus[1].signal=1;
  const rows=modernChannels(data,options(pal));assert.equal(rows[0].state,'unverified');assert.equal(rows[1].state,'no_video');assert.ok(rows.slice(2).every(c=>c.state==='normal'));
 }
 const data=payload(pal);data.ChanStatusList.ChanStatus[0].online=0;assert.equal(modernChannels(data,options(pal))[0].state,'no_connection');
});
test('XML strings and configuration-only values are not promoted using JSON numeric evidence',()=>{
 const xml='<ChanStatusList>'+Array.from({length:8},(_,i)=>'<ChanStatus><chanNo>'+(i+1)+'</chanNo><online>1</online><signal>0</signal></ChanStatus>').join('')+'</ChanStatusList>';
 assert.throws(()=>modernChannels(parsePayload(xml),options(pal)),e=>e.category==='invalid_response');
 const data=payload(pal);for(const c of data.ChanStatusList.ChanStatus){delete c.online;delete c.signal;c.resDesc='PAL';c.enable=1;c.record=1;}
 assert.ok(modernChannels(data,options(pal)).every(c=>c.state==='unverified'));
});
async function diagnostic(r,experimentalChanStatusList,{signalOverride,legacyLossNumber,cache=null,now=()=>new Date(),offline=false}={}){
 const calls=[],data=payload(r);if(signalOverride!==undefined)data.ChanStatusList.ChanStatus[0].signal=signalOverride;
 const transport={get:async path=>{calls.push(path);if(offline)throw new DiagnosticError('no_connection','SIMULATED');let body;if(path===PATHS.info)body={DeviceInfo:{model:r.model,firmwareVersion:r.firmware}};else if(path===PATHS.channels)body=data;else if(path===PATHS.legacyChannels){body=legacy(r);for(const c of body.VideoInputChannelList.VideoInputChannel)if(c.id===legacyLossNumber)c.resDesc='NO VIDEO';}else if(path===PATHS.storage)body={HDDList:{hdd:{id:1,status:'ok',freeSpace:0}}};else throw new DiagnosticError('unsupported','SIMULATED');return {authenticated:true,body:JSON.stringify(body)};},searchLogs:async()=>{calls.push(PATHS.logSearch);throw new DiagnosticError('unsupported','SIMULATED');}};
 const result=await runHikvisionDiagnostic({transport,source:'automatic',experimentalChanStatusList,cache,cacheBinding:createHash('sha256').update(r.device_key).digest('hex'),now});return {result,calls};
}
test('isolated adapter keeps default behavior and Lite fallback; PAL does not add requests',async()=>{
 for(const r of [pal,lite,...frames.filter(r=>r.model==='other')]){
  const before=await diagnostic(r,false),after=await diagnostic(r,true);
  assert.ok(after.calls.length<=before.calls.length);assert.deepEqual(after.calls.filter(p=>p!==PATHS.legacyChannels),before.calls.filter(p=>p!==PATHS.legacyChannels));assert.equal(after.result.storage.state,'normal');
  if(r===pal){assert.equal(before.result.channels_method,'video_inputs');assert.equal(after.result.channels_method,'chanStatus');assert.equal(before.result.channels.filter(c=>c.state==='unverified').length,6);assert.equal(after.result.channels.filter(c=>c.state==='unverified').length,0);}
  else{assert.deepEqual(after.result.channels,before.result.channels);assert.deepEqual(after.calls,before.calls);}
 }
});
test('experimental fresh results produce independent incident observations; unknown Lite never closes signal failures',async()=>{
 const ok=await diagnostic(pal,true),loss=await diagnostic(pal,true,{signalOverride:1});
 const obs=r=>incidentObservations(r.result,inventory(pal)).filter(o=>o.problem_type==='signal');
 assert.ok(obs(ok).every(o=>o.evidence==='success'));assert.equal(obs(loss).find(o=>o.channel_id===String(pal.legacy_pair.at(-1).number)).evidence,'failure');
 const unknown=await diagnostic(lite,true);assert.ok(incidentObservations(unknown.result,inventory(lite)).filter(o=>o.problem_type==='signal').every(o=>o.evidence==='unknown'));
});
test('unvalidated Lite profile never hides a confirmed legacy NO VIDEO',async()=>{
 const {result,calls}=await diagnostic(lite,true,{legacyLossNumber:4,signalOverride:1});assert.equal(result.channels_method,'video_inputs');assert.equal(result.channels.find(c=>c.number===4).state,'no_video');assert.equal(calls.filter(p=>p===PATHS.channels).length,1);assert.equal(calls.filter(p=>p===PATHS.legacyChannels).length,1);
});
test('legacy baseline still has 214 signal, 21 losses and 69 unknowns, including all 18 Lite',()=>{
 const counts={};for(const r of baseline.rows){const rows=legacyChannels({VideoInputChannelList:{VideoInputChannel:r.channels.map(c=>({id:c.number,resDesc:c.legacy_metadata.res_desc}))}});for(const c of rows){assert.equal(c.state,r.channels.find(x=>x.number===c.number).state);counts[c.state]=(counts[c.state]||0)+1;}}
 assert.deepEqual(counts,{signal_present:214,unverified:69,no_video:21});
});
test('explicit direct ChanStatus behavior and 4/8/16/32 channel support remain unchanged',()=>{
 for(const n of [4,8,16,32]){const data={ChanStatus:Array.from({length:n},(_,i)=>({chanNo:i+1,online:1,signal:i===2?1:0,record:i%2}))};assert.deepEqual(modernChannels(data),modernChannels(data,{experimentalChanStatusList:true,profile:profile(pal)}));assert.equal(modernChannels(data).length,n);}
});
test('archived evidence export remains untouched; experiment does not instantiate a database',()=>{
 const digest=p=>createHash('sha256').update(fs.readFileSync(p)).digest('hex');
 const hashes=JSON.parse(fs.readFileSync(new URL('../../deployment/linux/channel-evidence-collection/SHA256-ANALISIS.json',import.meta.url)));
 assert.equal(digest(new URL('../../deployment/linux/channel-evidence-collection/FINAL-ANONYMIZED.json',import.meta.url)),hashes['FINAL-ANONYMIZED.json']);
 // This test evaluates observations only; no database/client is imported or instantiated.
 assert.equal(evidence['CAPTURE-FINAL.json'].environmentRestored,true);
});
test('65 simulated DVR over six virtual hours: bounded concurrency and no additional requests, including outages',async()=>{
 let peak=0,active=0,oldOperations=0,newOperations=0,completed=0;
 const slots=Array.from({length:65},(_,i)=>({frame:frames[i%frames.length],oldCache:null,newCache:null}));
 for(let cycle=0;cycle<=72;cycle++){
  let cursor=0;await Promise.all(Array.from({length:2},async()=>{while(cursor<slots.length){const i=cursor++,s=slots[i];active++;peak=Math.max(peak,active);try{
   const context={now:()=>new Date(Date.parse('2026-11-20T12:00:00Z')+cycle*300000),offline:cycle===24&&i%7===0};
   const before=await diagnostic(s.frame,false,{...context,cache:s.oldCache}),after=await diagnostic(s.frame,true,{...context,cache:s.newCache});
   oldOperations+=before.calls.length;newOperations+=after.calls.length;assert.ok(after.calls.length<=before.calls.length);
   if(after.result.device.state==='normal')for(const c of after.result.channels){const previous=before.result.channels.find(x=>x.number===c.number);if(previous.state!=='unverified')assert.equal(normalized(c.state),normalized(previous.state));if(s.frame.firmware==='V4.83.614')assert.equal(c.state,'unverified');}
   else assert.ok(incidentObservations(after.result,inventory(s.frame)).filter(o=>o.problem_type==='signal').every(o=>o.evidence==='unknown'));
   s.oldCache=JSON.parse(JSON.stringify(before.result._cache));s.newCache=JSON.parse(JSON.stringify(after.result._cache));completed++;
  }finally{active--;}}}));
 }
 assert.equal(completed,4745);assert.equal(peak,2);assert.ok(newOperations<=oldOperations);
 console.log('CHAN_STATUS_LIST_SIMULATION='+JSON.stringify({dvrs:65,cycles:73,diagnosticsPerFleet:completed,oldOperations,newOperations,peak,realNetworkRequests:0,databaseWrites:0}));
});

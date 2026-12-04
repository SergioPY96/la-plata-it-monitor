import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import {parsePayload,legacyChannels,modernChannels,streamingChannels} from '../src/adapters/recorders/hikvision/parse.js';
import {runHikvisionDiagnostic} from '../src/adapters/recorders/hikvision/index.js';
import {PATHS} from '../src/adapters/recorders/hikvision/transport.js';
import {DiagnosticError} from '../src/diagnostics/errors.js';
import {incidentObservations,evaluateAutomaticIncidents} from '../src/incidents/evaluate.js';

// Reconstructed from normalized, saved metadata. These are NOT captured raw XML
// responses and do not independently validate the physical signal of a camera.
const evidence=JSON.parse(fs.readFileSync(new URL('../../deployment/linux/channel-metadata-audit/20261119/EVIDENCIA.json',import.meta.url)));
const escape=s=>String(s).replaceAll('&','&amp;').replaceAll('<','&lt;').replaceAll('>','&gt;');
const items=row=>row.channels.map(c=>({id:c.number,resDesc:c.legacy_metadata.res_desc,videoFormat:c.legacy_metadata.video_format,videoInputEnabled:c.legacy_metadata.enabled_reported,inputPort:c.legacy_metadata.input_port}));
const payload=(entries,format='json')=>format==='json'?JSON.stringify({VideoInputChannelList:{VideoInputChannel:entries}}):'<VideoInputChannelList xmlns="http://www.hikvision.com/ver20/XMLSchema">'+entries.map(c=>'<VideoInputChannel>'+Object.entries(c).map(([k,v])=>'<'+k+'>'+escape(v)+'</'+k+'>').join('')+'</VideoInputChannel>').join('')+'</VideoInputChannelList>';
const inventory=row=>row.channels.map(c=>({id:c.inventory_id,channel_number:c.number}));
const liteRows=evidence.rows.filter(r=>r.channels.some(c=>c.state==='unverified'&&c.legacy_metadata.res_desc!=='PAL'));
const observations=(result,row)=>incidentObservations(result,inventory(row)).filter(o=>o.problem_type==='signal');
function fixture(row,{format='json',flag,modern=false}={}){
 let at=Date.parse(evidence.at),offline=false,entries=items(row),calls=[];
 if(flag!==undefined)entries=entries.map(c=>({...c,videoInputEnabled:flag}));
 return {calls,advance:ms=>{at+=ms;},offline:v=>{offline=v;},entries:v=>{entries=v;},async run(cache=null){
 const transport={async get(path){calls.push(path);if(offline)throw new DiagnosticError('no_connection','SIMULATED');
 if(path===PATHS.info)return {authenticated:true,body:JSON.stringify({DeviceInfo:{model:row.model,firmwareVersion:row.firmware}})};
 if(path===PATHS.channels){if(!modern)throw new DiagnosticError('unsupported','SIMULATED_COMPATIBILITY_ONLY');return {authenticated:true,body:JSON.stringify({ChanStatus:entries.map(c=>({chanNo:c.id,online:1,enable:1,signal:c.resDesc==='NO VIDEO'?1:0,record:0}))})};}
 if(path===PATHS.legacyChannels)return {authenticated:true,body:payload(entries,format)};
 if(path===PATHS.storage)return {authenticated:true,body:'<HDDList><hdd><id>1</id><status>normal</status><freeSpace>0</freeSpace></hdd></HDDList>'};
 assert.fail('Unexpected ISAPI endpoint: '+path);},async searchLogs(){calls.push(PATHS.logSearch);throw new DiagnosticError('unsupported','SIMULATED');}};
 return runHikvisionDiagnostic({transport,source:'automatic',cache,cacheBinding:String(row.device).padStart(64,'0'),now:()=>new Date(at)});
 }};
}

test('exact 18 Lite channels form eight DVR and six model/firmware cohorts; format recognition is not evidence',()=>{
 const formats={};for(const r of liteRows)for(const c of r.channels.filter(c=>c.state==='unverified'&&c.legacy_metadata.res_desc!=='PAL'))formats[c.legacy_metadata.res_desc]=(formats[c.legacy_metadata.res_desc]||0)+1;
 assert.equal(liteRows.length,8);assert.equal(new Set(liteRows.map(r=>r.model+'|'+r.firmware)).size,6);
 assert.deepEqual(formats,{'1080P25 Lite':1,'960*1080(1080PLite)P25':6,'960*1080(1080PLite)P30':4,'1080P30 Lite':3,'960*1080(HD1080PLite)P25':4});
});
for(const row of liteRows)test('Lite regression branch '+String(row.branch).padStart(2,'0')+' / '+row.model+' / '+row.firmware,async()=>{
 for(const format of ['xml','json'])for(const flag of [true,false]){
 const f=fixture(row,{format,flag}),r=await f.run();assert.equal(r.device.identity.model,row.model);assert.equal(r.device.identity.firmware_version,row.firmware);
 assert.deepEqual(r.channels.map(c=>c.state),row.channels.map(c=>c.state));assert.ok(r.channels.every(c=>c.record===null));
 for(const c of r.channels.filter(c=>c.state==='unverified')){assert.equal(c.legacy_metadata.reason,'resolution_not_validated');assert.equal(c.legacy_metadata.video_input_enabled,flag);}
 const coldCalls=[...f.calls];f.calls.length=0;f.advance(300000);const warm=await f.run(r._cache);assert.deepEqual(f.calls,[PATHS.legacyChannels,PATHS.storage]);assert.deepEqual(warm.channels.map(c=>c.state),r.channels.map(c=>c.state));assert.deepEqual(observations(warm,row),observations(r,row));assert.equal(coldCalls.length,5);
 }
});
test('all 304 saved channels replay unchanged in XML and JSON; 21 losses remain failures; 69 unknowns are not recoveries',()=>{
 let losses=0,unknown=0;
 for(const row of evidence.rows)for(const format of ['xml','json']){
 const parsed=legacyChannels(parsePayload(payload(items(row),format)));assert.deepEqual(parsed.map(c=>c.state),row.channels.map(c=>c.state));
 const result={device:{state:'normal',authenticated:true},channels:parsed,storage:{state:'normal',disks:[{state:'normal'}]}},saved={...result,channels:row.channels};assert.deepEqual(observations(result,row),observations(saved,row));
 for(let i=0;i<parsed.length;i++){const c=parsed[i],o=observations(result,row)[i];if(c.state==='no_video'){assert.equal(o.evidence,'failure');assert.ok(row.channels[i].active_incident_id);assert.equal(row.channels[i].rule_failure_streak,2);if(format==='json')losses++;}if(c.state==='unverified'){assert.equal(o.evidence,'unknown');if(format==='json')unknown++;}}
 }
 assert.equal(losses,21);assert.equal(unknown,69);
});
test('PAL and Lite in configuration, disabled flags, missing data and deceptive values never confirm signal or recording',()=>{
 for(const resDesc of ['PAL','1080P25 Lite','1080P30 Lite','960*1080(1080PLite)P25','960*1080(1080PLite)P30','960*1080(HD1080PLite)P25','1080P60 Lite','HD9999P25',''])for(const enabled of [true,false]){
 const c=legacyChannels({VideoInputChannelList:{VideoInputChannel:{id:1,resDesc,videoFormat:'HD720P25',videoInputEnabled:enabled,record:1}}})[0];assert.equal(c.state,'unverified');assert.equal(c.record,null);assert.equal(c.enabled,undefined);
 }
 const missing=legacyChannels({VideoInputChannelList:{VideoInputChannel:{id:1,videoFormat:'HD720P25',videoInputEnabled:true}}})[0];assert.equal(missing.state,'unverified');assert.equal(missing.legacy_metadata.reason,'resolution_missing');
 const loss=legacyChannels({VideoInputChannelList:{VideoInputChannel:{id:1,resDesc:'NO VIDEO',videoInputEnabled:false}}})[0];assert.equal(loss.state,'no_video');
});
test('modern explicit bits remain independent of recording; malformed modern data and configured streams are not signal evidence',()=>{
 const rows=modernChannels({ChanStatus:[{chanNo:1,online:1,signal:0,record:0,enable:1},{chanNo:2,online:1,signal:1,record:1,enable:1},{chanNo:3,online:1,signal:0,record:1,enable:0}]});assert.deepEqual(rows.map(c=>c.state),['normal','no_video','unverified']);assert.deepEqual(rows.map(c=>c.record),[0,1,1]);
 for(const body of [{},{ChanStatus:{chanNo:1,online:1,signal:0}},{ChanStatusList:{ChanStatus:[{chanNo:1,signal:0}]}}])assert.throws(()=>modernChannels(body));
 const streams=streamingChannels({StreamingChannelList:{StreamingChannel:[{id:101,Video:{videoResolutionWidth:960,videoResolutionHeight:1080}},{id:102}]}});assert.deepEqual(streams,[{number:1}]);assert.equal(streams[0].state,undefined);
});
test('warm cache never turns repeated Lite/PAL observations or a disconnection into recovery',async()=>{
 const row=liteRows[0],f=fixture(row),first=await f.run();for(let i=0;i<2;i++){f.advance(300000);const r=await f.run(first._cache);assert.deepEqual(observations(r,row),observations(first,row));}
 f.offline(true);f.advance(300000);const offline=await f.run(first._cache);assert.equal(offline.device.state,'no_connection');assert.ok(observations(offline,row).every(o=>o.evidence==='unknown'));f.offline(false);f.advance(300000);const recovered=await f.run(offline._cache);assert.deepEqual(recovered.channels.map(c=>c.state),first.channels.map(c=>c.state));
});
test('actual incident engine in memory: two losses open; PAL/Lite cannot recover; two fresh successes resolve with history',async()=>{
 const rules=new Map(),incidents=[],events=[];let current,cursor=null,nextIncident=1;
 const result=rows=>({rows,rowCount:rows.length});
 const client={async query(sql,p=[]){
  if(sql.startsWith('SELECT * FROM checks WHERE'))return result([current]);
  if(sql.startsWith('SELECT lifecycle_status FROM devices'))return result([{lifecycle_status:'active'}]);
  if(sql.startsWith('SELECT * FROM incident_device_cursor'))return result(cursor?[cursor]:[]);
  if(sql.startsWith('INSERT INTO incident_evaluations'))return result([{}]);
  if(sql.startsWith('SELECT id FROM checks WHERE'))return result(current.id>1?[{id:current.id-1}]:[]);
  if(sql.startsWith('SELECT last_outcome FROM device_monitoring'))return result([{last_outcome:'completed'}]);
  if(sql.startsWith('SELECT * FROM incident_rules_state'))return result([...rules.values()]);
  if(sql.startsWith('SELECT 1 FROM dvr_hdd_event_evidence'))return result([]);
  if(sql.startsWith('SELECT * FROM incidents WHERE'))return result(incidents.filter(i=>i.status!=='resolved'));
  if(sql.startsWith('SELECT id,channel_number FROM dvr_channels'))return result([{id:11,channel_number:1}]);
  if(sql.startsWith('INSERT INTO incident_rules_state')){const [device_id,problem_type,channel_id,failure_streak,success_streak,first_failure_at,last_check_id]=p;rules.set(problem_type+':'+(channel_id||0),{device_id,problem_type,channel_id,failure_streak,success_streak,first_failure_at,last_check_id});return result([]);}
  if(sql.startsWith('INSERT INTO incidents(')){const i={id:nextIncident++,device_id:p[0],channel_id:p[1],source_check_id:p[2],problem_type:p[4],status:'open',origin:'automatic',opened_at:p[6]};incidents.push(i);return result([{id:i.id}]);}
  if(sql.startsWith('UPDATE incidents SET last_detected_at')){incidents.find(i=>i.id===p[0]).last_detected_at=p[1];return result([]);}
  if(sql.startsWith("UPDATE incidents SET status='resolved'")){Object.assign(incidents.find(i=>i.id===p[0]),{status:'resolved',resolved_at:p[1]});return result([]);}
  if(sql.startsWith('INSERT INTO incident_events')){events.push({incident:p[0],check:p[1],event:p[2],status:p[4]});return result([]);}
  if(sql.startsWith('INSERT INTO incident_device_cursor')){cursor={last_check_id:p[1],target_signature:p[2]};return result([]);}
  assert.fail('Unimplemented fixture query: '+sql.slice(0,100));
 }};
 let id=0;async function run(resDesc){id++;const channel=legacyChannels({VideoInputChannelList:{VideoInputChannel:{id:1,resDesc,videoInputEnabled:true,videoFormat:'PAL'}}})[0];current={id,device_id:1,check_type:'automatic_isapi',finished_at:new Date(Date.parse(evidence.at)+id*300000),details:{source:'automatic',target_signature:'SAME_SIMULATED_TARGET',device:{state:'normal',authenticated:true},channels:[channel],storage:{state:'normal',disks:[{state:'normal'}]}}};await evaluateAutomaticIncidents(client,current);}
 await run('PAL');await run('1080P25 Lite');assert.equal(incidents.length,0);
 await run('NO VIDEO');assert.equal(incidents.length,0);await run('NO VIDEO');assert.equal(incidents.length,1);assert.equal(incidents[0].status,'open');
 await run('PAL');await run('1080P30 Lite');assert.equal(incidents[0].status,'open');assert.equal(rules.get('signal:11').success_streak,0);
 await run('HD720P25');assert.equal(incidents[0].status,'open');assert.equal(rules.get('signal:11').success_streak,1);
 await run('PAL');assert.equal(rules.get('signal:11').success_streak,0);assert.equal(incidents[0].status,'open');
 await run('HD720P30');await run('HD720P30');assert.equal(incidents[0].status,'resolved');assert.equal(incidents.length,1);assert.ok(incidents[0].resolved_at);assert.ok(events.some(e=>e.event==='opened'));assert.ok(events.some(e=>e.event==='recovery_pending'));assert.ok(events.some(e=>e.event==='recovered'));
});
test('65 DVR / six virtual hours: bounded concurrency, fresh evidence, TTL renewal and zero real requests',async()=>{
 const slots=Array.from({length:65},(_,i)=>({row:evidence.rows[i%63],f:fixture(evidence.rows[i%63]),cache:null}));let active=0,peak=0,operations=0,diagnostics=0;const started=performance.now();
 for(let cycle=0;cycle<=72;cycle++){
  let index=0;await Promise.all(Array.from({length:2},async()=>{while(index<slots.length){const s=slots[index++];active++;peak=Math.max(peak,active);try{if(cycle)s.f.advance(300000);s.f.calls.length=0;s.f.offline(cycle===24&&s.row.branch%7===0);const r=await s.f.run(s.cache);operations+=s.f.calls.length;diagnostics++;assert.ok(s.f.calls.length<=5);if(r.device.state==='normal')assert.deepEqual(r.channels.map(c=>c.state),s.row.channels.map(c=>c.state));else assert.ok(observations(r,s.row).every(o=>o.evidence==='unknown'));s.cache=JSON.parse(JSON.stringify(r._cache));}finally{active--;}}}));
 }
 assert.ok(peak<=2);assert.equal(diagnostics,4745);console.log('PAL_LITE_SIMULATION='+JSON.stringify({dvrs:65,cycles:73,diagnostics,operations,peak,wall_ms:Math.round(performance.now()-started),network_requests:0,postgres_writes:0}));
});

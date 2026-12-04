import test from 'node:test';
import assert from 'node:assert/strict';
import http from 'node:http';
import express from 'express';
import fs from 'node:fs';
import {createHash} from 'node:crypto';
import {CHANNEL_EVIDENCE_LIMITS as L,channelEvidenceConfiguration,createChannelEvidenceStore,summarizeChannelReply,rememberChannelReply,takeChannelReply} from '../src/diagnostics/channel-evidence.js';
import {createIsapiTransport,PATHS} from '../src/adapters/recorders/hikvision/transport.js';
import {runHikvisionDiagnostic} from '../src/adapters/recorders/hikvision/index.js';
import {modernChannels,legacyChannels} from '../src/adapters/recorders/hikvision/parse.js';
import {DiagnosticError} from '../src/diagnostics/errors.js';
import {incidentObservations} from '../src/incidents/evaluate.js';
import {createDiagnosticsRouter} from '../src/routes/diagnostics.js';
import {createInventoryAdmin} from '../src/inventory/admin.js';
const stamp=Date.parse('2026-11-19T16:44:44Z'),body=JSON.stringify({ChanStatus:[{chanNo:1,online:1,signal:0,record:0,enable:1}]}),reply={body,http_status:200,content_type:'application/json; charset=utf-8'};
const configuration={enabled:true,until:new Date(stamp+L.captureMs).toISOString()};
const event={source:'automatic',model:'DS-7104HGHI-M1',firmware:'V4.71.400',profile_source:'observed',category:'normal',reply};
const store=(extra={})=>createChannelEvidenceStore(configuration,{now:()=>stamp,monotonicNow:()=>stamp,cleanupTimer:false,...extra});
test('analysis wall-clock budget still fails closed when elapsed time exceeds the limit',t=>{let calls=0;t.mock.method(performance,'now',()=>calls++*(L.budgetMs+1));assert.equal(summarizeChannelReply(reply,'normal').response_kind,'analysis_limited');});

test('capture disabled by default and requires absolute UTC expiry within 24h; restart cannot renew expired authorization',()=>{
 assert.equal(channelEvidenceConfiguration({},stamp).enabled,false);
 for(const until of [undefined,'bad',new Date(stamp+L.captureMs+1).toISOString()])assert.equal(channelEvidenceConfiguration({ISAPI_CHANNEL_EVIDENCE_ENABLED:'true',ISAPI_CHANNEL_EVIDENCE_UNTIL:until},stamp).enabled,false);
 const env={ISAPI_CHANNEL_EVIDENCE_ENABLED:'true',ISAPI_CHANNEL_EVIDENCE_UNTIL:new Date(stamp+3600000).toISOString()};assert.equal(channelEvidenceConfiguration(env,stamp).enabled,true);assert.equal(channelEvidenceConfiguration(env,stamp+3600001).reason,'expired');
 const s=createChannelEvidenceStore({enabled:false},{cleanupTimer:false});try{assert.equal(s.record(1,event),false);assert.equal(s.list(1).total,0);}finally{s.close();}
});
test('known structure and types distinguish valid, empty, malformed, incomplete, incompatible and unrecognized replies',t=>{
 // Classifications are deterministic within budget; scheduler stalls are tested separately.
 t.mock.method(performance,'now',()=>0);
 const samples=[['valid',reply,'normal'],['empty',{...reply,body:'  '},'invalid_response'],['malformed',{...reply,body:'{"ChanStatus":'},'invalid_response'],['incomplete',{...reply,complete:false},'no_connection'],['incomplete_schema',{...reply,body:'{"ChanStatus":[{"chanNo":1}]}'},'normal'],['incompatible',{...reply,http_status:404,body:'<ResponseStatus><statusCode>4</statusCode><subStatusCode>notSupport</subStatusCode></ResponseStatus>'},'unsupported'],['unrecognized_schema',{...reply,body:'{"ChanStatusList":{"ChanStatus":[{"chanNo":"1","signal":"0","online":"1"}]}}'},'invalid_response'],['size_limited',{...reply,body:'x'.repeat(L.bodyBytes+1)},'invalid_response']];
 for(const [expected,r,category]of samples){const value=summarizeChannelReply(r,category);assert.equal(value.response_kind,expected);assert.ok(Buffer.byteLength(JSON.stringify(value))<L.recordBytes);}
 const valid=summarizeChannelReply(reply,'normal');assert.deepEqual(valid.structure.root_shapes,[{name:'ChanStatus',type:'array',count:1}]);assert.equal(valid.structure.samples[0].fields.signal.type,'number');
 const zero=summarizeChannelReply({...reply,body:'{"ChanStatus":[{"chanNo":0,"signal":0,"online":1}]}'},'invalid_response');assert.equal(zero.structure.samples[0].fields.chanNo.value,0);
 const xml=summarizeChannelReply({http_status:200,content_type:'text/xml',body:'<ChanStatusList><ChanStatus><chanNo>1</chanNo><signal>0</signal><online>1</online></ChanStatus></ChanStatusList>'},'invalid_response');assert.equal(xml.structure.samples[0].fields.signal.type,'string');
});
test('strict allowlist excludes credentials, headers, tokens, private addresses, personal fields and arbitrary nested identifiers',()=>{
 const markers=['FICTITIOUS_PASSWORD_123','Bearer_PRIVATE_TOKEN','172.168.108.8','Ana_Private_Name','rtsp://10.0.0.1/private'];
 const r={...reply,content_type:'application/json; password=FICTITIOUS_PASSWORD_123',body:JSON.stringify({ChanStatus:[{chanNo:1,signal:0,online:1,name:markers[3],password:markers[0],Authorization:markers[1],ipAddress:markers[2],playbackURI:markers[4],user:{id:999,name:markers[3]}}],user:{id:888,name:markers[3]},[markers[1]]:{id:777}})};
 const summary=summarizeChannelReply(r,'normal',markers),serialized=JSON.stringify(summary);for(const marker of markers)assert.ok(!serialized.includes(marker));assert.ok(!serialized.includes('999')&&!serialized.includes('888')&&!serialized.includes('777'));assert.equal(summary.content_type,'application/json');
 const s=store();try{s.record('DEVICE_PRIVATE_ID',{...event,reply:r,model:'Ana_Private_Name',firmware:'172.168.108.8'},markers);const row=s.list('DEVICE_PRIVATE_ID').records[0],json=JSON.stringify(row);assert.match(row.device_key,/^[a-f0-9]{24}$/);assert.ok(!json.includes('DEVICE_PRIVATE_ID'));assert.equal(row.model,'other');assert.equal(row.firmware,'other');for(const marker of markers)assert.ok(!json.includes(marker));}finally{s.close();}
 const auth=summarizeChannelReply({...r,http_status:401},'authentication',markers);assert.equal(auth.structure,undefined);
 const dtd=summarizeChannelReply({...reply,body:'<!DOCTYPE x [<!ENTITY y SYSTEM "file:///secret">]><x>&y;</x>'},'invalid_response');assert.equal(dtd.response_kind,'malformed');
});
test('ring buffer, serialization, pagination, TTL, capture expiry, monotonic rollback protection and close are bounded',()=>{
 let wall=stamp,mono=stamp;const s=store({now:()=>wall,monotonicNow:()=>mono});
 try{for(let i=0;i<400;i++)s.record(1,event);let list=s.list(1,{limit:50});assert.equal(list.total,L.records);assert.equal(list.dropped_records,144);assert.equal(list.records.length,50);assert.ok(list.records.every(r=>Buffer.byteLength(JSON.stringify(r))<=L.recordBytes));assert.equal(s.list(2).total,0);assert.throws(()=>s.list(1,{limit:51}));
  list.records[0].model='MUTATED';assert.notEqual(s.list(1).records[0].model,'MUTATED');mono+=L.retentionMs+1;wall-=3600000;assert.equal(s.active(),false);assert.equal(s.record(1,event),false);assert.equal(s.list(1).total,0);
 }finally{s.close();}assert.equal(s.list(1).total,0);
});
test('private error side channel is not serialized and is consumed once',()=>{
 const e=new DiagnosticError('unsupported','SIMULATED');rememberChannelReply(e,{...reply,http_status:404});assert.ok(!JSON.stringify(e).includes('ChanStatus'));assert.equal(takeChannelReply(e).http_status,404);assert.equal(takeChannelReply(e),undefined);
});
test('structural count/depth limits and per-record storage cap discard safely without raw fallback',t=>{
 // Isolate structural/storage limits from the independent wall-time guard.
 // A slow machine may otherwise truncate before the oversized record exists.
 // The preceding elapsed-budget test still uses an advancing clock and must
 // fail closed; the real benchmark below keeps the actual monotonic clock.
 t.mock.method(performance,'now',()=>0);
 const s=store();try{const entries=Array.from({length:32},(_,i)=>({chanNo:i+1,id:i+1,inputPort:i+1,online:1,signal:0,record:1,enable:1,enabled:true,videoInputEnabled:true,resDesc:'HD720P25',videoFormat:'PAL',statusCode:1,subStatusCode:'notSupport'}));const r={...reply,body:JSON.stringify({ChanStatus:entries})};assert.ok(Buffer.byteLength(r.body)<L.bodyBytes);const kept=s.record(1,{...event,reply:r});assert.equal(kept,false);assert.equal(s.list(1).total,0);assert.equal(s.list(1).dropped_records,1);
 const tooMany=summarizeChannelReply({...reply,body:JSON.stringify({ChanStatus:Array.from({length:3000},()=>({}))})},'invalid_response');assert.ok(['analysis_limited','size_limited'].includes(tooMany.response_kind));
 let nested={chanNo:1,online:1,signal:0};for(let i=0;i<15;i++)nested={ChanStatusList:nested};const deep=summarizeChannelReply({...reply,body:JSON.stringify(nested)},'invalid_response');assert.equal(deep.structure.truncated,true);assert.ok(!JSON.stringify(deep).includes('body'));
 }finally{s.close();}
});
test('real loopback Digest transport: same two requests with capture on/off; unsupported replies and aborted bodies retain only side-channel evidence',async()=>{
 let calls=0,mode='normal';const server=http.createServer((req,res)=>{calls++;if(!req.headers.authorization){res.writeHead(401,{'WWW-Authenticate':'Digest realm="fixture", nonce="nonce", qop="auth"'});res.end();return;}
 if(mode==='aborted'){res.writeHead(200,{'Content-Type':'application/json'});res.write('{"ChanStatus":');setTimeout(()=>res.destroy(),10);return;}
 res.writeHead(mode==='unsupported'?404:200,{'Content-Type':'application/json; private=DO_NOT_STORE'});res.end(mode==='unsupported'?'{"ResponseStatus":{"statusCode":4,"subStatusCode":"notSupport","password":"DO_NOT_STORE"}}':body);
 });await new Promise(r=>server.listen(0,'127.0.0.1',r));const target={protocol:'http',ip:'127.0.0.1',port:server.address().port},credentials={username:'FICTITIOUS_USER',password:'FICTITIOUS_PASSWORD'};
 try{let count=0;for(const capture of [false,true]){calls=0;const r=await createIsapiTransport(target,credentials,{captureChannelEvidence:capture}).get(PATHS.channels);assert.equal(calls,2);assert.equal(r.body,body);if(capture)assert.equal(r.content_type,'application/json');else assert.equal(r.content_type,undefined);count+=calls;}assert.equal(count,4);
 mode='unsupported';await assert.rejects(()=>createIsapiTransport(target,credentials,{captureChannelEvidence:true}).get(PATHS.channels),e=>{const r=takeChannelReply(e);assert.equal(e.category,'unsupported');const s=summarizeChannelReply(r,e.category);assert.equal(s.response_kind,'incompatible');assert.ok(!JSON.stringify(s).includes('DO_NOT_STORE'));return true;});
 mode='aborted';await assert.rejects(()=>createIsapiTransport(target,credentials,{captureChannelEvidence:true}).get(PATHS.channels),e=>{assert.equal(summarizeChannelReply(takeChannelReply(e),e.category).response_kind,'incomplete');return true;});
 }finally{server.closeAllConnections();await new Promise(r=>server.close(r));}
});

const evidence=JSON.parse(fs.readFileSync(new URL('../../deployment/linux/channel-metadata-audit/20261119/EVIDENCIA.json',import.meta.url)));
function fixture(row){const calls=[];let clock=stamp;return {calls,advance:ms=>{clock+=ms;},run:async(cache,channelEvidence)=>runHikvisionDiagnostic({source:'automatic',cache,cacheBinding:String(row.device).padStart(64,'0'),now:()=>new Date(clock),channelEvidence,transport:{async get(path){calls.push(path);if(path===PATHS.info)return {authenticated:true,body:JSON.stringify({DeviceInfo:{model:row.model,firmwareVersion:row.firmware}})};if(path===PATHS.channels)return {authenticated:true,...reply,body:JSON.stringify({ChanStatusList:{ChanStatus:row.channels.map(c=>({chanNo:String(c.number),signal:c.state==='no_video'?'1':'0',online:'1',record:'0',privateAddress:'172.168.1.8'}))}})};if(path===PATHS.legacyChannels)return {authenticated:true,body:JSON.stringify({VideoInputChannelList:{VideoInputChannel:row.channels.map(c=>({id:c.number,resDesc:c.legacy_metadata.res_desc,videoFormat:c.legacy_metadata.video_format,videoInputEnabled:c.legacy_metadata.enabled_reported,inputPort:c.number}))}})};if(path===PATHS.storage)return {authenticated:true,body:'<HDDList><hdd><id>1</id><status>normal</status></hdd></HDDList>'};assert.fail('Unexpected request');},async searchLogs(){calls.push(PATHS.logSearch);throw new DiagnosticError('unsupported','SIMULATED');}}})};}
test('all 63 saved model/firmware devices: enabled capture leaves 214 signal, 21 losses, 69 unknown, incident evidence, cache and request count unchanged',async t=>{
 // This fixture verifies schema/classification equivalence, not CPU speed.
 // Keep its clock deterministic as in the schema classification test above.
 t.mock.method(performance,'now',()=>0);
 const s=store();let counts={};try{for(const row of evidence.rows){const a=fixture(row),b=fixture(row);const base=await a.run(null),captured=await b.run(null,event=>s.record(row.device,event));assert.deepEqual(captured,base);assert.deepEqual(b.calls,a.calls);assert.deepEqual(captured.channels.map(c=>c.state),row.channels.map(c=>c.state));for(const c of captured.channels)counts[c.state]=(counts[c.state]||0)+1;
 const inventory=row.channels.map(c=>({id:c.inventory_id,channel_number:c.number}));assert.deepEqual(incidentObservations(captured,inventory),incidentObservations(base,inventory));assert.equal(s.list(row.device).records[0].response_kind,'unrecognized_schema');
 a.calls.length=0;b.calls.length=0;a.advance(300000);b.advance(300000);const warmA=await a.run(base._cache),warmB=await b.run(captured._cache,event=>s.record(row.device,event));assert.deepEqual(warmB,warmA);assert.deepEqual(b.calls,[PATHS.legacyChannels,PATHS.storage]);assert.equal(s.list(row.device).total,1);
 b.advance(21600000);await b.run(warmB._cache,event=>s.record(row.device,event));assert.equal(s.list(row.device).total,2);
 }assert.deepEqual(counts,{signal_present:214,unverified:69,no_video:21});}finally{s.close();}
});
test('collector failure cannot change adapter result; manual checks do not collect; successful modern responses do collect',async()=>{
 const row=evidence.rows[0],a=fixture(row),b=fixture(row);assert.deepEqual(await b.run(null,()=>{throw Error('SIMULATED_SINK_ERROR');}),await a.run(null));
 let collected=0;const t={async get(path){if(path===PATHS.info)return {authenticated:true,body:'<DeviceInfo><model>DS-7104HGHI-F1</model></DeviceInfo>'};if(path===PATHS.channels)return {authenticated:true,...reply};if(path===PATHS.storage)return {authenticated:true,body:'<HDDList><hdd><id>1</id><status>normal</status></hdd></HDDList>'};throw new DiagnosticError('unsupported','SIMULATED');}};
 await runHikvisionDiagnostic({transport:t,source:'manual',channelEvidence:()=>collected++});assert.equal(collected,0);await runHikvisionDiagnostic({transport:t,source:'automatic',channelEvidence:event=>{collected++;assert.equal(event.category,'normal');assert.equal(summarizeChannelReply(event.reply,event.category).response_kind,'valid');}});assert.equal(collected,1);
});
test('administrative evidence API enforces existing authorization, TLS policy, exact CORS, paging and no-store without DB/DVR actions',async()=>{
 const s=store(),token='A'.repeat(43);s.record(1,event);const app=express().use('/api',createDiagnosticsRouter({allowedOrigins:['http://tauri.localhost'],inventoryAdmin:createInventoryAdmin({tokenHash:createHash('sha256').update(token).digest('hex'),production:false}),diagnosticService:{channelEvidence:(id,p)=>s.list(id,p)}}));const server=app.listen(0,'127.0.0.1');await new Promise(r=>server.once('listening',r));
 const request=(path='',headers={})=>fetch('http://127.0.0.1:'+server.address().port+'/api/devices/1/channel-evidence'+path,{headers:{Origin:'http://tauri.localhost',Authorization:'Bearer '+token,...headers}});
 try{assert.equal((await request('',{Authorization:''})).status,401);assert.equal((await request('',{Origin:'https://unapproved.example'})).status,403);assert.equal((await request('',{'X-Forwarded-For':'192.0.2.1'})).status,403);for(const q of ['?ip=192.0.2.1','?limit=51','?offset=-1','?token=no'])assert.equal((await request(q)).status,400);const r=await request('?limit=1&offset=0');assert.equal(r.status,200);assert.equal(r.headers.get('cache-control'),'no-store');const data=await r.json();assert.equal(data.network_requests,0);assert.equal(data.total,1);assert.ok(!JSON.stringify(data).includes('172.168.'));}
 finally{s.close();server.closeAllConnections();await new Promise(r=>server.close(r));}
});
test('bounded synthetic collection benchmark: 65 DVR, identical operations, stable schema work and no real network or PostgreSQL',async()=>{
 const s=store(),a=[],b=[],times=[];let callbackMs=0,captures=0;try{for(let n=0;n<650;n++){const row=evidence.rows[n%63],plain=fixture(row),captured=fixture(row);const before=performance.now(),first=await plain.run(null);a.push(performance.now()-before);const start=performance.now(),second=await captured.run(null,event=>{const t=performance.now();s.record(row.device,event);callbackMs+=performance.now()-t;captures++;});b.push(performance.now()-start);assert.deepEqual(second,first);assert.deepEqual(captured.calls,plain.calls);}
 const p95=v=>[...v].sort((x,y)=>x-y)[Math.floor(v.length*.95)],mean=v=>v.reduce((x,y)=>x+y,0)/v.length;assert.ok(callbackMs/captures<5);console.log('CHANNEL_EVIDENCE_BENCH='+JSON.stringify({simulated_dvrs:65,diagnoses_per_variant:650,mean_disabled_ms:mean(a),mean_enabled_ms:mean(b),p95_disabled_ms:p95(a),p95_enabled_ms:p95(b),mean_collector_ms:callbackMs/captures,logical_requests_per_diagnosis:5,additional_requests:0,network_requests:0,postgres_writes:0}));}finally{s.close();}
});

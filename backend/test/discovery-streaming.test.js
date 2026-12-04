import test from 'node:test';
import assert from 'node:assert/strict';
import http from 'node:http';
import {detectHikvision} from '../src/adapters/recorders/hikvision/discovery.js';
import {parsePayload,streamingChannels} from '../src/adapters/recorders/hikvision/parse.js';
import {createIsapiTransport,PATHS,STREAMING_CHANNELS_PATH} from '../src/adapters/recorders/hikvision/transport.js';
import {DiagnosticError} from '../src/diagnostics/errors.js';
const credentials={username:'fixture',password:'ONLY_FICTITIOUS'};
export const streams=count=>'<StreamingChannelList xmlns="http://www.hikvision.com/ver20/XMLSchema">'+Array.from({length:count},(_,i)=>[1,2].map(slot=>'<StreamingChannel><id>'+((i+1)*100+slot)+'</id><Video><videoInputChannelID>'+(i+1)+'</videoInputChannelID></Video></StreamingChannel>').join('')).join('')+'</StreamingChannelList>';
const identity={authenticated:true,body:'<DeviceInfo><model>DS-7104HGHI-F1</model><firmwareVersion>V3.4.88</firmwareVersion></DeviceInfo>',http_status:200};
function fixture(overrides={}){const calls=[];return {calls,async get(path){calls.push(path);if(overrides[path])return overrides[path]();if(path===PATHS.info)return identity;if(path===STREAMING_CHANNELS_PATH)return {body:streams(4),http_status:200};if(path===PATHS.storage)return {body:'<HDDList><hdd><id>1</id><status>normal</status><freeSpace>0</freeSpace></hdd></HDDList>'};throw new DiagnosticError('unsupported','fixture');}};}

for(const count of [4,8,16,32])test('Streaming inventory deduplicates main/sub streams: '+count,()=>{
 const channels=streamingChannels(parsePayload(streams(count)));assert.equal(channels.length,count);assert.deepEqual(channels,Array.from({length:count},(_,i)=>({number:i+1})));assert.ok(channels.every(c=>Object.keys(c).join()==='number'));
});
test('Streaming JSON and known stream IDs work without input metadata; malformed/ambiguous mappings fail closed',()=>{
 assert.deepEqual(streamingChannels({StreamingChannelList:{StreamingChannel:[{id:101},{id:102},{id:201}]}}),[{number:1},{number:2}]);
 for(const items of [[{id:1}],[{id:101},{id:101}],[{id:101,Video:{videoInputChannelID:2}}],[{id:101,Video:{videoInputChannelID:'unknown'}}],[{id:199}]])assert.throws(()=>streamingChannels({StreamingChannelList:{StreamingChannel:items}}),e=>e.category==='invalid_response');
 assert.throws(()=>streamingChannels({StreamingChannelList:''}));
});
test('404/incompatible channels fall back to Streaming; no recording/signal assumptions and no event searches',async()=>{
 const transport=fixture();const r=await detectHikvision({transport,credentials});assert.equal(r.channel_count,4);assert.equal(r.channels_method,'streaming_channels');assert.equal(r.storage.state,'normal');assert.deepEqual(transport.calls,[PATHS.info,PATHS.channels,PATHS.legacyChannels,STREAMING_CHANNELS_PATH,PATHS.storage]);assert.doesNotMatch(JSON.stringify(r),/ONLY_FICTITIOUS/);
});
test('invalid channel formats fall back once; optional HDD timeout does not invalidate authenticated inventory',async()=>{
 const transport=fixture({[PATHS.channels]:()=>({body:'<Unknown/>'}),[PATHS.storage]:()=>{throw new DiagnosticError('timeout','fixture');}});
 const r=await detectHikvision({transport,credentials});assert.equal(r.channel_count,4);assert.equal(r.authentication_verified,true);assert.equal(r.storage.state,'unverified');assert.equal(r.storage.category,'timeout');assert.equal(r.attempts.at(-1).stage,'storage');assert.ok(!transport.calls.includes(PATHS.storageHdd));
});
test('real channel timeout stays timeout; no unsupported fallback or additional auth attempts',async()=>{
 const transport=fixture({[PATHS.channels]:()=>{throw new DiagnosticError('timeout','fixture');}}),r=await detectHikvision({transport,credentials});assert.equal(r.channel_count,null);assert.equal(r.channels_category,'timeout');assert.ok(!transport.calls.includes(STREAMING_CHANNELS_PATH));
 for(const path of [PATHS.info,PATHS.channels,PATHS.storage]){
  const t=fixture({[path]:()=>{throw new DiagnosticError('authentication','fixture');}});await assert.rejects(()=>detectHikvision({transport:t,credentials}),e=>e.category==='authentication');assert.equal(t.calls.at(-1),path);
 }
});
test('identity timeout, global cancellation and failed security checks cannot yield a preview',async()=>{
 const transport=fixture({[PATHS.info]:()=>{throw new DiagnosticError('timeout','fixture');}});await assert.rejects(()=>detectHikvision({transport,credentials}),e=>e.category==='timeout'&&e.stage==='identity');assert.equal(transport.calls.length,1);
 const controller=new AbortController();controller.abort();await assert.rejects(()=>detectHikvision({transport:fixture(),credentials,signal:controller.signal}),e=>e.category==='timeout');
 await assert.rejects(()=>detectHikvision({transport:fixture({[PATHS.storage]:()=>{throw Error('PRIVATE_POLICY');}}),credentials}),e=>e.category==='security_unavailable'&&!e.message.includes('PRIVATE_POLICY'));
});
test('real HTTP transport distinguishes 404 from timeout and uses a single budget across Digest',async t=>{
 let expireLogicalBudget,logicalTimers=0;
 const observed=[],timers=[];const server=http.createServer((req,res)=>{
  observed.push({path:req.url,authenticated:!!req.headers.authorization});
  if(req.url===PATHS.channels){res.writeHead(404);res.end();return;}
  if(req.url===PATHS.storage)return; // genuinely hung optional endpoint
  if(req.url===PATHS.info&&req.headers.authorization&&expireLogicalBudget){expireLogicalBudget();return;}
  const timer=setTimeout(()=>{if(res.destroyed)return;if(!req.headers.authorization){res.writeHead(401,{'WWW-Authenticate':'Digest realm="fixture", nonce="nonce", qop="auth"'});res.end();}else{res.writeHead(200);res.end(req.url===PATHS.info?identity.body:streams(4));}},35);timers.push(timer);
 });await new Promise(r=>server.listen(0,'127.0.0.1',r));
 const target={protocol:'http',ip:'127.0.0.1',port:server.address().port};
 try{
  const transport=createIsapiTransport(target,credentials,{timeoutMs:1000,logicalTimeoutMs:300});
  await assert.rejects(()=>transport.get(PATHS.channels),e=>e.category==='unsupported');
  assert.equal((await transport.get(STREAMING_CHANNELS_PATH)).authenticated,true);
  await assert.rejects(()=>transport.get(PATHS.storage),e=>e.category==='timeout');
  // Trigger the logical deadline at the authenticated exchange. Fixed 55/35ms
  // races also depend on OS/VM scheduling and may expire before the challenge
  // is received. Keep real HTTP and the real 300ms hung-endpoint timeout above;
  // this case asserts one shared logical timer, with no rearm after Digest.
  const actualSetTimeout=globalThis.setTimeout;
  t.mock.method(globalThis,'setTimeout',(callback,delay,...args)=>{
   if(delay===55){logicalTimers++;expireLogicalBudget=()=>callback(...args);return actualSetTimeout(callback,5000,...args);}
   return actualSetTimeout(callback,delay,...args);
  });
  const bounded=createIsapiTransport(target,credentials,{timeoutMs:1000,logicalTimeoutMs:55});
  await assert.rejects(()=>bounded.get(PATHS.info),e=>e.category==='timeout');
  assert.equal(observed.filter(x=>x.path===PATHS.info).length,2);
  assert.equal(logicalTimers,1);
  await assert.rejects(()=>transport.get('/arbitrary'),e=>e.category==='configuration');
 }finally{for(const timer of timers)clearTimeout(timer);server.closeAllConnections();await new Promise(r=>server.close(r));}
});

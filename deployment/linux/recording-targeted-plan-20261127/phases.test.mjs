// Isolated preparation only. Hardcoded loopback fixtures; never accepts real DVR targets.
import test from 'node:test';import assert from 'node:assert/strict';import fs from 'node:fs';import http from 'node:http';import {EventEmitter} from 'node:events';import {fileURLToPath} from 'node:url';
import {createIsapiTransport,PATHS} from '../../../backend/src/adapters/recorders/hikvision/transport.js';
import {recordingErrorTechnical} from '../../../backend/src/adapters/recorders/hikvision/recording-technical.js';
const output=[],dir=fileURLToPath(new URL('.',import.meta.url));
function phase(t){return !t.connected?'connection_not_completed':!t.headers?'waiting_response_headers':!t.end?'transfer_incomplete':'completed';}
async function fixture(mode,work){
 const sockets=new Set(),original=http.request,trace=[];
 const server=http.createServer((req,res)=>{req.resume();if(!req.headers.authorization){res.writeHead(401,{'WWW-Authenticate':'Digest realm="fictional-lab", nonce="abcdef1234567890", qop="auth", algorithm=MD5'});res.end();return;}
  if(mode==='headers-stall')return;
  if(mode==='authentication'){res.writeHead(401,{'WWW-Authenticate':'Digest realm="fictional-lab", nonce="abcdef1234567890", qop="auth"'});res.end();return;}
  if(mode==='unsupported'){res.writeHead(404);res.end();return;}
  res.writeHead(200,{'Content-Type':'application/xml'});if(mode==='body-stall'){res.flushHeaders();res.write('<partial>');return;}
  res.end('<Time><localTime>2026-11-27T13:00:00Z</localTime><timeZone>UTC+00:00</timeZone></Time>');});
 server.on('connection',s=>{sockets.add(s);s.on('close',()=>sockets.delete(s));});await new Promise(r=>server.listen(0,'127.0.0.1',r));
 const port=server.address().port;
 http.request=function(options,callback){assert.equal(options.hostname,'127.0.0.1','Research must never connect to a real target');assert.equal(options.port,port);const start=performance.now(),t={exchange:trace.length+1,authenticated:!!options.headers.Authorization,connected:false,headers:false,end:false,firstBody:false};trace.push(t);
  let req;if(mode==='connection-stall'){req=new EventEmitter();req.destroy=()=>{};req.end=()=>{req.emit('finish');const socket=new EventEmitter();socket.connecting=true;req.emit('socket',socket);};}
  else req=original.call(http,options,res=>{t.headers=true;t.headersMs=performance.now()-start;t.httpStatus=res.statusCode;res.once('data',()=>{t.firstBody=true;t.firstBodyMs=performance.now()-start});res.once('end',()=>{t.end=true;t.endMs=performance.now()-start});callback(res)});
  req.once('socket',s=>{t.socketAssignedMs=performance.now()-start;if(s.connecting)s.once('connect',()=>{t.connected=true;t.connectMs=performance.now()-start});else{t.connected=true;t.connectMs=performance.now()-start}});req.once('finish',()=>t.requestWrittenMs=performance.now()-start);return req;};
 try{return await work({target:{ip:'127.0.0.1',port,protocol:'http'},trace})}
 finally{http.request=original;for(const s of sockets)s.destroy();await new Promise(r=>server.close(r));}
}
async function scenario(mode,expected,{timeoutMs=180}={}){return fixture(mode,async({target,trace})=>{
 const transport=createIsapiTransport(target,{username:'fictional',password:'fictional-lab-only'},{timeoutMs});const start=performance.now();let category='normal',technical;
 try{await transport.get(PATHS.time)}catch(e){category=e.category;technical=recordingErrorTechnical(e)}
 const latest=trace.at(-1),inferred=phase(latest);assert.equal(inferred,expected);output.push({mode,configuredTimeoutMs:timeoutMs,durationMs:performance.now()-start,category,phase:inferred,trace,technical:technical?{http_status:technical.http_status,response_received:technical.response_received}:null});return {trace,category,inferred,technical};});}
await test('connection timeout is distinguished without creating a real outbound socket',async()=>{const r=await scenario('connection-stall','connection_not_completed');assert.equal(r.category,'timeout');assert.equal(r.trace.length,1);});
await test('Digest headers timeout after connection is not called authentication rejection or proven DVR processing',async()=>{const r=await scenario('headers-stall','waiting_response_headers');assert.equal(r.category,'timeout');assert.equal(r.trace[0].httpStatus,401);assert.equal(r.trace.length,2);assert.equal(r.trace[1].authenticated,true);assert.equal(r.technical.http_status,401);});
await test('headers followed by incomplete body identify a transfer stall',async()=>{const r=await scenario('body-stall','transfer_incomplete');assert.equal(r.category,'timeout');assert.equal(r.trace.at(-1).httpStatus,200);assert.equal(r.trace.at(-1).firstBody,true);});
await test('complete Digest request returns normal result, with two separately timed exchanges',async()=>{const r=await scenario('normal','completed');assert.equal(r.category,'normal');assert.equal(r.trace.length,2);});
await test('final 401 is authentication rejection, unlike a timeout after challenge',async()=>{const r=await scenario('authentication','completed');assert.equal(r.category,'authentication');assert.equal(r.trace.length,2);});
await test('404 is incompatible route, not timeout',async()=>{const r=await scenario('unsupported','completed');assert.equal(r.category,'unsupported');});
await test('phase interpretation preserves unidentified causes and never labels headers wait as proven processing',()=>{assert.equal(phase({connected:true,headers:false,end:false}),'waiting_response_headers');assert.equal(phase({connected:true,headers:true,end:false}),'transfer_incomplete');});
await test('local safety guard rejects a nonloopback target before creating any outbound socket',async()=>fixture('normal',async({target})=>{await assert.rejects(createIsapiTransport({...target,ip:'172.168.108.8'},{username:'fictional',password:'fictional-lab-only'},{timeoutMs:100}).get(PATHS.time),/Research must never connect/);}));
await test('default four-second budget reproduces stored after-challenge timeout in loopback only',async()=>{const r=await scenario('headers-stall','waiting_response_headers',{timeoutMs:4000});assert.equal(r.category,'timeout');assert.ok(r.trace.at(-1).connected);assert.equal(r.trace.at(-1).headers,false);});
const json=JSON.stringify({at:new Date().toISOString(),target:'loopback simulator only',realDvrRequests:0,operationalChanges:false,results:output},null,2);assert.ok(!json.includes('fictional-lab-only'));assert.ok(!json.includes('Authorization'));fs.writeFileSync(dir+'/FASES.json',json);

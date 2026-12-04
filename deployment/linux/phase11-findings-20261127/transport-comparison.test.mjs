import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import http from 'node:http';
import {pathToFileURL} from 'node:url';
const dir=path.dirname(new URL(import.meta.url).pathname.replace(/^\/([A-Za-z]:)/,'$1'));
const release=path.resolve(dir,'../../../artifacts/la-plata-linux-phase11-019-020-20261126-r7/release');
const folder=path.join(release,'backend/src/adapters/recorders/hikvision');
const old=fs.readFileSync(path.join(dir,'transport-before.js'),'utf8');
const oldAbsolute=old.replace(/from '([^']+)'/g,(all,spec)=>spec.startsWith('.')?`from '${pathToFileURL(path.resolve(folder,spec)).href}'`:all);
const previous=await import('data:text/javascript;base64,'+Buffer.from(oldAbsolute).toString('base64'));
const current=await import(pathToFileURL(path.join(folder,'transport.js')));
const {runRecordingVerification}=await import(pathToFileURL(path.join(folder,'recordings.js')));
const date=new Date('2026-11-27T11:00:00Z');
async function fixture(work){
 const sockets=new Set(),timers=new Set();
 const server=http.createServer((req,res)=>{
  req.resume();
  if(!req.headers.authorization){res.writeHead(401,{'WWW-Authenticate':'Digest realm="isolated", nonce="1234567890abcdef", qop="auth", algorithm=MD5'});res.end();return;}
  if(req.method==='GET'){res.writeHead(200,{'Content-Type':'application/xml'});res.end('<Time><timeType>UTC</timeType><localTime>2026-11-27T11:00:00Z</localTime><timeZone>UTC+00:00</timeZone></Time>');return;}
  const timer=setTimeout(()=>{timers.delete(timer);if(!res.destroyed){res.writeHead(200);res.end('<delayed/>');}},4300);timers.add(timer);
  res.on('close',()=>{clearTimeout(timer);timers.delete(timer);});
 });
 server.on('connection',s=>{sockets.add(s);s.on('close',()=>sockets.delete(s));});
 await new Promise(r=>server.listen(0,'127.0.0.1',r));
 try{return await work({ip:'127.0.0.1',port:server.address().port,protocol:'http'});}
 finally{for(const t of timers)clearTimeout(t);for(const s of sockets)s.destroy();await new Promise(r=>server.close(r));}
}
for(const [version,module]of [['previous',previous],['phase11',current]]){
 await test(`${version}: Digest normal remains authenticated`,async()=>fixture(async target=>{
  let requests=0;const t=module.createIsapiTransport(target,{username:'fictional',password:'fictional-only'},{onRequest:()=>requests++});
  const r=await t.get(module.PATHS.time);assert.equal(r.authenticated,true);assert.equal(r.http_status,200);
  assert.equal(requests,version==='phase11'?2:0);
 }));
 await test(`${version}: stalled authenticated search times out at 4s, not 45s; channels remain unverified`,async()=>fixture(async target=>{
  const t=module.createIsapiTransport(target,{username:'fictional',password:'fictional-only'});
  const start=performance.now();const r=await runRecordingVerification({transport:t,channels:[1,2,3,4,5,6,7,8],period:'24h',recentFirst:true,searchLimit:64,channelLimit:4,pageLimit:4,now:()=>new Date(date.getTime()+performance.now()-start)});
  const elapsed=performance.now()-start;
  assert.equal(r.category,'timeout');assert.equal(r.status,'error');assert.equal(r.attempts.length,2);
  assert.equal(r.attempts[0].category,'normal');assert.equal(r.attempts[1].category,'timeout');
  assert.equal(r.attempts[1].technical.http_status,401);assert.equal(r.attempts[1].technical.response_received,true);
  assert.ok(r.attempts[1].duration_ms>=3900);assert.ok(elapsed>=3900&&elapsed<10000);assert.ok(elapsed<45000);
  assert.ok(r.channels.every(x=>x.state==='unverified'&&!x.latest_verified));
 }));
}

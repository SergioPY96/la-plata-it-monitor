import test from 'node:test';import assert from 'node:assert/strict';import fs from 'node:fs';import os from 'node:os';import path from 'node:path';import https from 'node:https';import {fork,spawnSync} from 'node:child_process';import {createRequire} from 'node:module';import {fileURLToPath} from 'node:url';
const require=createRequire(import.meta.url),{requestJson}=require('../../deployment/linux/dvr-administration-review/retry-20261114/https-request.cjs');
test('deployment HTTPS: reproduce stale pooled socket after synchronous restart; fresh verified TLS succeeds without retry',{timeout:20000},async()=>{
 const dir=fs.mkdtempSync(path.join(os.tmpdir(),'laplata-deploy-tls-')),cert=fileURLToPath(new URL('./fixtures/service-test-cert.pem',import.meta.url)),key=fileURLToPath(new URL('./fixtures/service-test-key.pem',import.meta.url));
 const worker=path.join(dir,'server.cjs'),command=path.join(dir,'restart'),done=path.join(dir,'ready');
 fs.writeFileSync(worker,`const fs=require('node:fs'),https=require('node:https');const [cert,key,command,done]=process.argv.slice(2);let generation=1,server;const open=port=>{server=https.createServer({cert:fs.readFileSync(cert),key:fs.readFileSync(key)},(q,r)=>r.end(JSON.stringify({generation})));server.listen(port,'127.0.0.1',()=>generation===1?process.send(server.address().port):fs.writeFileSync(done,'ready'));};open(0);setInterval(()=>{if(!fs.existsSync(command))return;fs.unlinkSync(command);const port=server.address().port;generation++;server.closeAllConnections();server.close(()=>open(port));},10);`);
 const child=fork(worker,[cert,key,command,done],{stdio:['ignore','ignore','ignore','ipc']}),agent=new https.Agent({keepAlive:true});
 try{
  const port=await new Promise((resolve,reject)=>{child.once('message',resolve);child.once('error',reject);}),options={hostname:'127.0.0.1',port,ca:fs.readFileSync(cert)};
  const pooled=()=>new Promise((resolve,reject)=>https.get({...options,agent},res=>{res.resume();res.on('end',resolve);}).on('error',reject));
  await pooled();await new Promise(setImmediate);assert.equal(Object.values(agent.freeSockets).flat().length,1);
  const restart=spawnSync(process.execPath,['-e',`const fs=require('node:fs');fs.writeFileSync(process.argv[1],'restart');const end=Date.now()+5000;while(!fs.existsSync(process.argv[2])){if(Date.now()>end)process.exit(1);Atomics.wait(new Int32Array(new SharedArrayBuffer(4)),0,0,10);}` ,command,done],{timeout:7000,windowsHide:true});assert.equal(restart.status,0);
  await assert.rejects(pooled,error=>error.code==='ECONNRESET');
  assert.deepEqual(await requestJson(options,'/'),{generation:2});
  await assert.rejects(()=>requestJson({...options,ca:undefined},'/'),error=>error.message==='api_transport');
  assert.deepEqual(await requestJson(options,'/'),{generation:2});
 }finally{
  agent.destroy();const closed=new Promise(r=>child.once('exit',r));child.kill();await closed;
  assert.equal(path.dirname(path.resolve(dir)),path.resolve(os.tmpdir()));
  for(const name of fs.readdirSync(dir))fs.unlinkSync(path.join(dir,name));fs.rmdirSync(dir);
 }
});

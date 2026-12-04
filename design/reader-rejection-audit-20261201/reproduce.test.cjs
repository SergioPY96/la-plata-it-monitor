// Pure middleware diagnostics. Fictitious credentials only; no HTTP, DPAPI or production writes.
const test=require('node:test'),assert=require('node:assert/strict'),{createHash}=require('node:crypto');
const expiry=Date.parse('2026-11-30T14:31:30.920Z');
async function fixture(at){
 const {createReaderAccess}=await import('../../backend/src/security/reader-access.js');
 const grant='lprgrant_'+'R'.repeat(43),config={version:1,signingKey:'S'.repeat(43),credentials:[{id:'fictitious-expiry-only',tokenHash:createHash('sha256').update(grant).digest('hex'),revision:1,expiresAt:new Date(expiry).toISOString(),revoked:false}]};
 let time=at;const audit=[],access=createReaderAccess({getConfig:()=>config,now:()=>time,allowedOrigins:['http://127.0.0.1:1430'],audit:event=>audit.push(event)});
 function call(path,token=grant,method='POST',overrides={}){
  const result={status:200,allowed:false},res={set(){return this;},status(n){result.status=n;return this;},json(body){result.body=body;return this;}};
  access.middleware({path,method,secure:true,socket:{remoteAddress:'127.0.0.1'},get:name=>name==='Authorization'?'Bearer '+token:name==='Origin'?'http://127.0.0.1:1430':undefined,...overrides},res,()=>result.allowed=true);return result;
 }
 return {grant,config,call,audit,advance:ms=>time+=ms};
}

test('documented expiry causes HTTP 401 at the exact boundary, despite an otherwise valid reader grant',async()=>{
 const f=await fixture(expiry-1);let r=f.call('/reader/sessions');assert.equal(r.status,200);assert.equal(r.body.read_only,true);assert.equal(r.body.expires_at,new Date(expiry).toISOString());
 f.advance(1);r=f.call('/reader/sessions');assert.equal(r.status,401);assert.equal(r.body.category,'reader_expired');assert.equal(r.allowed,false);
});

test('a cached session and its refresh both fail after parent grant expiry; restarting the client cannot extend authorization',async()=>{
 const f=await fixture(expiry-60000),issued=f.call('/reader/sessions').body.session_token;
 assert.equal(f.call('/incidents/overview',issued,'GET').allowed,true);
 f.advance(60001);assert.equal(f.call('/incidents/overview',issued,'GET').status,401);assert.equal(f.call('/reader/sessions').status,401);
 const restarted=await fixture(Date.parse('2026-12-01T15:10:21.469Z'));assert.equal(restarted.call('/reader/sessions').status,401);
});

test('when valid, the same reader role allows stored clocks and denies diagnoses, writes and administrative renewal',async()=>{
 const f=await fixture(expiry-60000),token=f.call('/reader/sessions').body.session_token;
 assert.equal(f.call('/incidents/overview',token,'GET').allowed,true);assert.equal(f.call('/inventory/access',token,'GET').allowed,true);
 for(const [route,method]of [['/devices/5/diagnostics','POST'],['/devices/5/credentials','POST'],['/admin/sessions','POST'],['/incidents/1/state','PATCH'],['/devices/5/diagnostics','GET']]){const r=f.call(route,token,method);assert.equal(r.status,403);assert.equal(r.allowed,false);}
});

test('the public rejection intentionally does not distinguish expiration from revocation or an unknown credential',async()=>{
 for(const change of [f=>{},f=>{f.config.credentials[0].revoked=true;},f=>{f.config.credentials=[];}]){
  const f=await fixture(Date.parse('2026-12-01T15:10:21.469Z'));change(f);const r=f.call('/reader/sessions');assert.equal(r.status,401);assert.equal(r.body.category,'reader_expired');
 }
});

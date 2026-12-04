// Native companion host for the isolated Tauri laboratory. No production profiles.
const fs=require('node:fs'),path=require('node:path'),os=require('node:os'),https=require('node:https'),cp=require('node:child_process'),crypto=require('node:crypto'),readline=require('node:readline');
async function main(){
 const file=fs.realpathSync(process.argv[2]),dir=path.dirname(file),tmp=path.resolve(os.tmpdir());
 if(path.dirname(dir)!==tmp||!path.basename(dir).startsWith('laplata-persistent-auth-'))throw Error('LAB_RUNTIME_REQUIRED');
 const cfg=JSON.parse(fs.readFileSync(file)),server=new URL(cfg.server);
 if(server.protocol!=='https:'||server.hostname!=='127.0.0.1'||server.username||server.password||server.pathname!=='/'||server.search||server.hash)throw Error('LAB_HTTPS_ONLY');
 const hash=p=>crypto.createHash('sha256').update(fs.readFileSync(p)).digest('hex');
 if(fs.realpathSync(cfg.caFile)!==path.join(dir,'tls-cert.pem')||hash(cfg.caFile)!==cfg.caSha256||hash(cfg.vaultExe)!==cfg.vaultSha256||!/^lab-[a-f0-9-]{36}$/.test(cfg.profile))throw Error('LAB_INTEGRITY');
 const ca=fs.readFileSync(cfg.caFile);
 const native=(action,value)=>{const r=cp.spawnSync(cfg.vaultExe,[],{input:JSON.stringify({profile:cfg.profile,action,value}),encoding:'utf8',windowsHide:true,timeout:5000});if(r.status!==0)throw Error('DPAPI_UNAVAILABLE');return JSON.parse(r.stdout);};
 const vault={read:async()=>native('read'),write:async v=>native('write',{...v,version:1}),clear:async()=>native('clear')};
 const exchange=(route,body,bearer,method=body?'POST':'GET',extra={})=>new Promise((resolve,reject)=>{
  const data=body?Buffer.from(JSON.stringify(body)):null;
  const req=https.request(server.origin+route,{method,ca,rejectUnauthorized:true,minVersion:'TLSv1.2',headers:{...extra,...(data?{'Content-Type':'application/json','Content-Length':data.length}:{}),...(bearer?{Authorization:'Bearer '+bearer}:{})}},res=>{let bytes=0,parts=[];res.on('data',b=>{bytes+=b.length;if(bytes>2097152)req.destroy(Error('RESPONSE_LIMIT'));else parts.push(b);});res.on('end',()=>{try{resolve({status:res.statusCode,body:JSON.parse(Buffer.concat(parts)),headers:{}});}catch{reject(Error('INVALID_RESPONSE'));}});});req.setTimeout(10000,()=>req.destroy(Error('OFFLINE')));req.on('error',()=>reject(Error('CONNECTION_UNAVAILABLE')));req.end(data);
 });
 const request=async(...args)=>{const r=await exchange(...args);if(r.status!==200)throw Error(r.body.category||'AUTH_REJECTED');return r.body;};
 const {createPersistentSession}=await import('../persistent-auth-20261202/client/persistent-session.js');
 const auth=createPersistentSession({vault,request:(r,b,t,m)=>request('/api/auth'+r,b,t,m),server:server.origin,clientId:cfg.clientId,allowAdministration:true});
 let viewSession=null;
 async function restore(){try{return await auth.restore();}catch(e){if(['REFRESH_REJECTED','REFRESH_REUSE'].includes(e.message)){await vault.clear();return {authenticated:false,reason:'revoked'};}throw e;}}
 async function dispatch(action,body={}){
  if(action==='config')return {server:server.origin,laboratory:true};
  if(action==='api_request'){
   if(body.server!==server.origin||!/^\/api\/[a-zA-Z0-9/?=&_.%-]+$/.test(body.path||'')||/%(?:2e|2f|5c)|\.\.|\/\//i.test(body.path)||!['GET','POST','PATCH','PUT','DELETE'].includes(body.method)||/^\/api\/(?:auth|admin|reader)(?:\/|$)/.test(body.path))throw Error('ACTION_DENIED');
   const route=body.path,method=body.method;let token;
   if(method==='GET'&&!auth.status().authenticated){if(!viewSession||Date.parse(viewSession.expires_at)<=Date.now()+30000)viewSession=await request('/api/auth/viewer?client_id='+cfg.clientId);token=viewSession.access_token;}else token=await auth.authorize();
   const extra={};for(const key of ['If-Match','Idempotency-Key'])if(body.headers?.[key])extra[key]=String(body.headers[key]);
   if(method!=='GET'&&/target-authorizations|monitoring\/(?:global|runtime)/.test(route)){
    const b=body.body,action=route==='/api/target-authorizations'?'target_authorization':'global_monitoring',payload=action==='target_authorization'?[b.action,b.branch_number,b.ip_address,b.port,b.protocol,b.protection,b.ca_selector]:{path:route.slice(4),body:b};
    const p=await request('/api/auth/reauthenticate',{password:body.critical_password,action,payload_hash:crypto.createHash('sha256').update(JSON.stringify(payload)).digest('hex')},token);extra['X-Auth-Proof']=p.proof_token;
   }
   return exchange(route,body.body,token,method,extra);
  }
  if(action==='status')return auth.status();
  if(action==='restore')return restore();
  if(action==='refresh_access'){if(!auth.status().authenticated)return restore();await auth.authorize();return auth.status();}
  if(action==='login')return auth.login(body.username,body.password);
  if(action==='logout')return auth.logout();
  if(action==='viewer'){if(!viewSession||Date.parse(viewSession.expires_at)<=Date.now()+30000)viewSession=await request('/api/auth/viewer?client_id='+cfg.clientId);try{return await request('/api/dashboard',null,viewSession.access_token,'GET');}catch(e){viewSession=null;throw e;}}
  if(action==='recover'){const r=await request('/api/auth/recover',{username:body.username,recovery_code:body.code,new_password:body.password});auth.disconnected();await vault.clear();return r;}
  if(action==='test_write'){const token=await auth.authorize();return request('/api/devices',{synthetic:true},token);}
  throw Error('ACTION_DENIED');
 }
 let chain=Promise.resolve();const rl=readline.createInterface({input:process.stdin});
 rl.on('line',line=>{chain=chain.then(async()=>{let result;try{if(Buffer.byteLength(line)>32768)throw Error('REQUEST_LIMIT');const q=JSON.parse(line);result={ok:true,result:await dispatch(q.action,q.body)};}catch(e){result={ok:false,category:/^[A-Z_]{1,64}$/.test(e.message)?e.message:'AUTH_UNAVAILABLE'};}process.stdout.write(JSON.stringify(result)+'\n');});});
 rl.on('close',()=>chain.finally(()=>process.exit(0)));
}
main().catch(()=>{console.error('AUTH_LAB_HOST_UNAVAILABLE');process.exit(1);});

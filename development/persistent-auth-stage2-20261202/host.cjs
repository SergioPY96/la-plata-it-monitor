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
 const request=(route,body,bearer,method=body?'POST':'GET')=>new Promise((resolve,reject)=>{
  const data=body?Buffer.from(JSON.stringify(body)):null;
  const req=https.request(server.origin+route,{method,ca,rejectUnauthorized:true,minVersion:'TLSv1.2',headers:{...(data?{'Content-Type':'application/json','Content-Length':data.length}:{}),...(bearer?{Authorization:'Bearer '+bearer}:{})}},res=>{let bytes=0,parts=[];res.on('data',b=>{bytes+=b.length;if(bytes>131072)req.destroy(Error('RESPONSE_LIMIT'));else parts.push(b);});res.on('end',()=>{try{const r=JSON.parse(Buffer.concat(parts));res.statusCode===200?resolve(r):reject(Error(r.category||'AUTH_REJECTED'));}catch{reject(Error('INVALID_RESPONSE'));}});});req.setTimeout(4000,()=>req.destroy(Error('OFFLINE')));req.on('error',()=>reject(Error('CONNECTION_UNAVAILABLE')));req.end(data);
 });
 const {createPersistentSession}=await import('../persistent-auth-20261202/client/persistent-session.js');
 const auth=createPersistentSession({vault,request:(r,b,t,m)=>request('/api/auth'+r,b,t,m),server:server.origin,clientId:cfg.clientId,allowAdministration:true});
 let viewSession=null;
 async function restore(){try{return await auth.restore();}catch(e){if(['REFRESH_REJECTED','REFRESH_REUSE'].includes(e.message)){await vault.clear();return {authenticated:false,reason:'revoked'};}throw e;}}
 async function dispatch(action,body={}){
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
 rl.on('line',line=>{chain=chain.then(async()=>{let result;try{if(Buffer.byteLength(line)>4096)throw Error('REQUEST_LIMIT');const q=JSON.parse(line);result={ok:true,result:await dispatch(q.action,q.body)};}catch(e){result={ok:false,category:/^[A-Z_]{1,64}$/.test(e.message)?e.message:'AUTH_UNAVAILABLE'};}process.stdout.write(JSON.stringify(result)+'\n');});});
 rl.on('close',()=>chain.finally(()=>process.exit(0)));
}
main().catch(()=>{console.error('AUTH_LAB_HOST_UNAVAILABLE');process.exit(1);});

import express from 'express';
import {AuthError} from './service.js';
import {hash} from './crypto.js';
// Explicit protected-profile injection required; no public enrollment endpoint.
// trustedClient is server policy, never an Origin/header/identifier supplied by a caller.
export function createPersistentAuthRouter({service,pool,trustedClient,allowedOrigins=[]}){
 if(!service||!pool||typeof trustedClient!=='function')throw Error('EXPLICIT_INGRESS_REQUIRED');
 const router=express.Router();
 router.use((req,res,next)=>{res.set('Cache-Control','no-store');const origin=req.get('Origin');if(!req.secure||req.socket.encrypted!==true||req.get('Forwarded')||req.get('X-Forwarded-For')||req.get('X-Forwarded-Proto')||origin&&!allowedOrigins.includes(origin))return res.status(403).json({category:'SECURE_ORIGIN_REQUIRED'});const client=trustedClient(req);if(!client||!['viewer','production'].includes(client.mode))return res.status(403).json({category:'CLIENT_NOT_ALLOWED'});req.authClient=client;next();});
 router.use(express.json({limit:'4kb',strict:true}));
 const bearer=req=>/^Bearer ([A-Za-z0-9_-]{1,128})$/.exec(req.get('Authorization')||'')?.[1];
 const rate=async req=>{const names=['peer:'+req.socket.remoteAddress,'account:'+String(req.body?.username||'').slice(0,64)];for(const key of names){const r=await pool.query("INSERT INTO monitor_auth.rate_limits(key_hash,attempts,window_start) VALUES($1,1,now()) ON CONFLICT(key_hash) DO UPDATE SET attempts=CASE WHEN monitor_auth.rate_limits.window_start<now()-interval '5 minutes' THEN 1 ELSE monitor_auth.rate_limits.attempts+1 END,window_start=CASE WHEN monitor_auth.rate_limits.window_start<now()-interval '5 minutes' THEN now() ELSE monitor_auth.rate_limits.window_start END RETURNING attempts",[hash(key)]);if(r.rows[0].attempts>20)throw new AuthError('AUTH_RATE_LIMIT',429);}};
 const route=(method,path,keys,handler,{limited=false,reader=false}={})=>router[method](path,async(req,res)=>{try{
  if(!reader&&req.authClient.mode!=='production')throw new AuthError('READER_CANNOT_ELEVATE',403);
  const body=method==='get'?req.query:req.body;if(!body||Object.keys(body).some(k=>!keys.includes(k))||Object.keys(body).length!==keys.length)throw new AuthError('INVALID_REQUEST',400);
  if(limited)await rate(req);res.json(await handler(body,bearer(req)));
 }catch(e){const category=e instanceof AuthError?e.code:e.message==='AUTH_BUSY'?'AUTH_BUSY':e.message==='PASSWORD_POLICY'?'PASSWORD_POLICY':'AUTH_UNAVAILABLE';const status=e instanceof AuthError?e.status:category==='PASSWORD_POLICY'?400:503;res.status(status).json({category});}});
 route('get','/viewer',['client_id'],b=>service.viewer(b.client_id),{reader:true});
 route('post','/login',['username','password','client_id'],b=>service.login(b),{limited:true});
 route('post','/refresh',['refresh_token','client_id','operation_id'],b=>service.refresh(b));
 route('post','/ack',['refresh_token','client_id','operation_id'],b=>service.acknowledge(b));
 route('post','/logout',['refresh_token','client_id'],b=>service.logout(b));
 route('post','/reauthenticate',['password','action','payload_hash'],(b,t)=>service.reauthenticate(t,b),{limited:true});
 route('post','/recover',['username','recovery_code','new_password'],b=>service.recover(b),{limited:true});
 route('post','/recovery/prepare',['operation_id','proof_token'],(b,t)=>service.prepareRecovery(t,b),{limited:true});
 route('post','/recovery/activate',['operation_id','proof_token','cipher_sha256','recipient_sha256','custody_ack'],(b,t)=>service.activateRecovery(t,b),{limited:true});
 route('get','/access',[],(_b,t)=>service.verify(t),{reader:true});
 // Stored-data permission adapter. No callbacks that execute device diagnostics.
 return router;
}

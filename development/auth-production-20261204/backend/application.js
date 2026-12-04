// Candidate production composition; disabled until explicitly selected by protected deployment.
// No dotenv override, simulator, automatic account or default client admission.
import express from 'express';
import {createHash} from 'node:crypto';
import {createAuthService} from './service.js';
import {createPersistentAuthRouter} from './router.js';
import {storedDataPermission} from './permissions.js';
import {targetInput,createTargetAuthorizationService} from '../../../backend/src/target-authorizations/service.js';
export const digest=x=>createHash('sha256').update(x).digest('hex');
export const targetPayload=b=>[b.action,b.branch_number,b.ip_address,b.port,b.protocol,b.protection,b.ca_selector];
export async function createAuthenticatedApplication({database,authPool,server,wrappingKey,dummyPasswordHash,recoveryDelivery,issuerHash,diagnosticService,legacy,targetAuthority,targetSecurityCheck,trustedClient,allowedOrigins=[],services={}}){
 if(typeof targetAuthority!=='function'||typeof targetSecurityCheck!=='function')throw Error('EXPLICIT_TARGET_SECURITY_REQUIRED');
 if(typeof trustedClient!=='function'||!legacy)throw Error('EXPLICIT_AUTH_TRANSITION_REQUIRED');
 const {createApp}=await import('../../../backend/src/app.js');
 const auth=createAuthService({pool:authPool,serverId:server,wrappingKey,dummyPasswordHash,recoveryDelivery});

 const old=legacy;
 const identity=req=>req.authIdentity;
 const admin={issuerHash,secure:req=>old.secure(req),isRoot:req=>!identity(req)&&old.isRoot(req),setSessionVerifier:fn=>old.setSessionVerifier(fn),
  access:req=>identity(req)?{authenticated:true,write_enabled:identity(req).kind==='admin',read_only:identity(req).kind==='viewer',dashboard_read_enabled:true}:old.access(req),
  require(req,res,next){const who=identity(req);if(!who)return old.require(req,res,next);if(who.kind==='admin'||req.method==='GET')return next();return res.status(403).json({category:'READ_ONLY_FORBIDDEN'});}};
 const app=express();app.disable('x-powered-by');
 app.use('/api/auth',createPersistentAuthRouter({service:auth,pool:authPool,trustedClient,allowedOrigins}));
 app.use('/api',async(req,res,next)=>{
  if(req.socket.encrypted!==true||!req.secure||(req.get('Origin')&&!allowedOrigins.includes(req.get('Origin')))||req.get('Forwarded')||req.get('X-Forwarded-For')||req.get('X-Forwarded-Proto'))return res.status(403).json({category:'SECURE_ORIGIN_REQUIRED'});
  const value=/^Bearer (\S+)$/.exec(req.get('Authorization')||'')?.[1];
  if(/^lp(?:access|view)_/.test(value||''))return storedDataPermission(auth,{trustedClient,allowedOrigins})(req,res,next);
  // Independent reader credentials are verified by the original reader middleware.
  if(/^lp(?:read|rgrant)_/.test(value||''))return next();
  // Only the explicitly configured old mechanism remains as a server-side backup.
  if(value&&old.isRoot(req))return next();
  if(/^lpgrant_[A-Za-z0-9_-]{43}$/.test(value||'')&&req.method==='POST'&&['/admin/sessions','/admin/authorizations/revoke-self'].includes(req.path))return next(); // Old router verifies the grant.
  if(/^lpsession_[A-Za-z0-9_-]{43}$/.test(value||'')){try{if((await old.access(req)).authenticated)return next();}catch{return res.status(503).json({category:'AUTH_UNAVAILABLE'});}}
  return res.status(401).json({category:'SESSION_REQUIRED'});
 });
 app.use('/api',express.json({limit:'16kb',strict:true}));
 app.post('/api/target-authorizations',async(req,res,next)=>{
  if(!identity(req))return next();
  if(Object.keys(req.query).length)return res.status(400).json({category:'TARGET_QUERY_FORBIDDEN'});
  try{const b=targetInput(req.body);const token=req.get('Authorization').slice(7);if(!await targetAuthority())throw Error('TARGET_AUTHORITY_UNAVAILABLE');await targetSecurityCheck();
   const r=await database.query('SELECT public.request_device_target_persistent($1,$2,$3::uuid,$4,$5::int,$6::inet,$7::int,$8,$9,$10,$11) request',[token,issuerHash,b.request_id,...targetPayload(b),req.get('X-Auth-Proof')||null]);res.status(202).json(r.rows[0].request);
  }catch(e){res.status(e.status||({'42501':403,'23505':409,'22023':400,'54000':429}[e.code])||503).json({category:e.code||e.category||'TARGET_UNAVAILABLE'});}
 });
 // Critical configuration changes need a fresh password proof; no arbitrary action.
 app.use('/api',async(req,res,next)=>{try{if(identity(req)&&req.method!=='GET'&&/monitoring\/(?:global|runtime)/.test(req.path)){await auth.consumeProof(req.get('Authorization').slice(7),{proof_token:req.get('X-Auth-Proof'),action:'global_monitoring',payload_hash:digest(JSON.stringify({path:req.path,body:req.body}))});}next();}catch(e){res.status(e.status||503).json({category:e.code||'PROOF_REJECTED'});}});
 const targetAuthorizationService=createTargetAuthorizationService(database,{issuerHash,authority:targetAuthority,securityCheck:targetSecurityCheck});
 const original=createApp({database,inventoryAdmin:admin,diagnosticService,targetAuthorizationService,...services,allowedOrigins});
 app.locals.database=database;app.locals.monitoring=original.locals.monitoring;
 app.use(original);app.use((e,_req,res,_next)=>res.status(503).json({category:'AUTH_UNAVAILABLE'}));
 return {app,auth,original};
}

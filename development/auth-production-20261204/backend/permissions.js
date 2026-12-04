import {readerRoute} from '../../../backend/src/security/reader-access.js';
// Adaptation point for the future app integration; not mounted by the installed app.
export function storedDataPermission(service,{write=false,trustedClient,allowedOrigins=[]}={}){
 if(typeof trustedClient!=='function')throw Error('EXPLICIT_INGRESS_REQUIRED');
 return async(req,res,next)=>{
 if(!req.secure||req.socket.encrypted!==true||req.get('Forwarded')||req.get('X-Forwarded-For')||req.get('X-Forwarded-Proto')||req.get('Origin')&&!allowedOrigins.includes(req.get('Origin')))return res.status(403).json({category:'SECURE_ORIGIN_REQUIRED'});
 const peer=trustedClient(req);if(!peer||!['viewer','production'].includes(peer.mode))return res.status(403).json({category:'CLIENT_NOT_ALLOWED'});
 if((write||req.method!=='GET')&&peer.mode!=='production')return res.status(403).json({category:'READ_ONLY_FORBIDDEN'});
 try{const token=/^Bearer ([A-Za-z0-9_-]{1,128})$/.exec(req.get('Authorization')||'')?.[1];
  const identity=await service.verify(token,{admin:write||req.method!=='GET'});
  const route=req.path.startsWith('/api/')?req.path.slice(4):req.path;
  if(identity.kind==='viewer'&&(!readerRoute(route)||req.method!=='GET'))return res.status(403).json({category:'READ_ONLY_FORBIDDEN'});
  req.authIdentity=identity;next();
 }catch(e){res.status(e.status||503).json({category:e.code||'AUTH_UNAVAILABLE'});}
 };}

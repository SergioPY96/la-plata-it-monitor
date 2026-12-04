import {createHash,createHmac,randomBytes,timingSafeEqual} from 'node:crypto';
import {readFileSync,lstatSync,realpathSync} from 'node:fs';
import path from 'node:path';
const reader=Symbol('validated-reader'),audience='laplata-preview-readonly-v1';
const equal=(a,b)=>a.length===b.length&&timingSafeEqual(a,b);
const digest=s=>createHash('sha256').update(s).digest();
export function readerRoute(path){return /^\/(?:health|branches|dashboard|inventory\/(?:access|dvr-overview)|devices|incidents|incidents\/overview|notifications)$/.test(path)||/^\/dashboard\/branches\/(?:[1-9]|[1-5][0-9]|6[0-5])\/devices$/.test(path)||/^\/devices\/[1-9]\d{0,18}(?:\/(?:channels|diagnostic-overview|checks|recording-checks))?$/.test(path)||/^\/incidents\/[1-9]\d{0,18}(?:\/events)?$/.test(path);}
export function readReaderConfig(file=process.env.LAPLATA_READER_CONFIG,expectedSha256=process.env.LAPLATA_READER_CONFIG_SHA256){
 if(!file)return null;if(!path.isAbsolute(file)||! /^[a-fA-F0-9]{64}$/.test(expectedSha256||''))throw Error('reader_config');const meta=lstatSync(file);if(!meta.isFile()||meta.isSymbolicLink()||meta.size>32768)throw Error('reader_config');
 const canonical=realpathSync(file),requested=path.resolve(file);if(process.platform==='win32'?canonical.toLowerCase()!==requested.toLowerCase():canonical!==requested)throw Error('reader_config_path');
 if(process.platform!=='win32'&&(meta.uid!==0||(meta.mode&0o137)!==0||((meta.mode&0o040)!==0&&meta.gid!==process.getgid())))throw Error('reader_config_permissions');
 const bytes=readFileSync(file);if(bytes.length>32768||createHash('sha256').update(bytes).digest('hex')!==expectedSha256.toLowerCase())throw Error('reader_config_integrity');
 return JSON.parse(bytes.toString('utf8'));
}
function configuration(c){if(c===null||c===undefined)return null;if(c.version!==1||typeof c.signingKey!=='string'||! /^[A-Za-z0-9_-]{43}$/.test(c.signingKey)||!Array.isArray(c.credentials)||c.credentials.length>32)throw Error('reader_config');
 const ids=new Set();for(const row of c.credentials){if(!row||! /^[A-Za-z0-9_-]{1,64}$/.test(row.id)||ids.has(row.id)||! /^[a-f0-9]{64}$/.test(row.tokenHash)||!Number.isSafeInteger(row.revision)||row.revision<1||!Number.isFinite(Date.parse(row.expiresAt))||typeof row.revoked!=='boolean')throw Error('reader_config');ids.add(row.id);}return c;
}
export function createReaderAccess({getConfig=readReaderConfig,allowedOrigins=[],now=()=>Date.now(),audit=event=>console.info(JSON.stringify(event))}={}){
 const attempts=new Map();const event=(action,id=null)=>audit({component:'preview-reader',action,credential_id:id,at:new Date(now()).toISOString()});
 const deny=(res,status,category)=>{event(category);return res.status(status).json({error:status===503?'La autorización de lectura no está disponible.':'Operación no autorizada para PRUEBAS.',category});};
 function rate(req){const key=String(req.socket.remoteAddress||'unknown').slice(0,80),time=now();let value=attempts.get(key);if(!value||time-value.start>=60000){if(attempts.size>=1024)attempts.delete(attempts.keys().next().value);value={start:time,count:0};attempts.set(key,value);}return ++value.count<=10;}
 function validRow(c,id,revision){const r=c?.credentials.find(r=>r.id===id);return r&&!r.revoked&&r.revision===revision&&Date.parse(r.expiresAt)>now()?r:null;}
 function verify(c,token){const parts=/^lpread_([A-Za-z0-9_-]{1,1024})\.([A-Za-z0-9_-]{43})$/.exec(token||'');if(!parts||!c)return null;const mac=createHmac('sha256',Buffer.from(c.signingKey,'base64url')).update(parts[1]).digest();if(!equal(mac,Buffer.from(parts[2],'base64url')))return null;let claims;try{claims=JSON.parse(Buffer.from(parts[1],'base64url'));}catch{return null;}if(Object.keys(claims).sort().join(',')!=='aud,exp,iat,id,nonce,revision'||claims.aud!==audience||!Number.isSafeInteger(claims.iat)||!Number.isSafeInteger(claims.exp)||claims.iat>now()+1000||claims.exp<=now()||claims.exp-claims.iat>300000||! /^[A-Za-z0-9_-]{16}$/.test(claims.nonce||''))return null;return validRow(c,claims.id,claims.revision);}
 function middleware(req,res,next){const token=/^Bearer (\S{1,2048})$/.exec(req.get('Authorization')||'')?.[1],session=req.path==='/reader/sessions';
  if(!session&&!/^lp(?:read|rgrant)_/.test(token||''))return next();
  const origin=req.get('Origin');if(origin&&!allowedOrigins.includes(origin))return deny(res,403,'reader_origin_denied');
  res.set('Cache-Control','no-store');if(!req.secure)return deny(res,403,'reader_https_required');let c;try{c=configuration(getConfig());}catch{return deny(res,503,'reader_unavailable');}if(!c)return deny(res,503,'reader_disabled');
  if(session){if(req.method!=='POST'||!/^lprgrant_[A-Za-z0-9_-]{43}$/.test(token||''))return deny(res,403,'reader_forbidden');if(!rate(req))return deny(res,429,'reader_rate_limit');
   const row=c.credentials.find(row=>equal(digest(token),Buffer.from(row.tokenHash,'hex')));if(!row||!validRow(c,row.id,row.revision))return deny(res,401,'reader_expired');
   const claims={aud:audience,id:row.id,revision:row.revision,iat:now(),exp:Math.min(now()+300000,Date.parse(row.expiresAt)),nonce:randomBytes(12).toString('base64url')},payload=Buffer.from(JSON.stringify(claims)).toString('base64url'),signature=createHmac('sha256',Buffer.from(c.signingKey,'base64url')).update(payload).digest('base64url');event('session_issued',row.id);return res.json({session_token:'lpread_'+payload+'.'+signature,expires_at:new Date(claims.exp).toISOString(),read_only:true});
  }
  const row=verify(c,token);if(!row)return deny(res,401,'reader_expired');if(req.method!=='GET'||!readerRoute(req.path))return deny(res,403,'reader_forbidden');
  Object.defineProperty(req,reader,{value:row.id});event('read_authorized',row.id);next();
 }
 function administrator(base){return {...base,require(req,res,next){return req[reader]?next():base.require(req,res,next);},access(req){return req[reader]?{authenticated:true,read_only:true,write_enabled:false,dashboard_read_enabled:true}:base.access(req);}};}
 return {middleware,administrator};
}

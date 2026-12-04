import { createHash, timingSafeEqual } from 'node:crypto';
const digest=value=>createHash('sha256').update(value).digest();
const loopback=address=>['127.0.0.1','::1','::ffff:127.0.0.1'].includes(address);
export function createInventoryAdmin({ tokenHash=process.env.INVENTORY_ADMIN_TOKEN_SHA256, production=process.env.NODE_ENV==='production' }={}) {
  const configured=typeof tokenHash==='string'&&/^[a-fA-F0-9]{64}$/.test(tokenHash);
  const expected=configured?Buffer.from(tokenHash,'hex'):Buffer.alloc(32);
  function secure(req) {
    const host=(req.get('Host')||'').split(':')[0];
    const directLocal=!req.get('X-Forwarded-For')&&!req.get('X-Forwarded-Proto')&&['localhost','127.0.0.1'].includes(host);
    return req.secure===true||(!production&&directLocal&&loopback(req.socket.remoteAddress));
  }
  let verifySession=async()=>false;
  function isRoot(req) {
    const match=/^Bearer ([A-Za-z0-9_-]{43,128})$/.exec(req.get('Authorization')||'');
    return configured&&secure(req)&&!!match&&timingSafeEqual(digest(match[1]),expected);
  }
  function authorized(req){if(isRoot(req))return true;const value=/^Bearer (lpsession_[A-Za-z0-9_-]{43})$/.exec(req.get('Authorization')||'')?.[1];return configured&&secure(req)&&value?verifySession(value):false;}
  return {
    issuerHash:configured?tokenHash.toLowerCase():null,secure,isRoot,setSessionVerifier(fn){verifySession=fn;},
    access(req){const result=authorized(req),wrap=authenticated=>({write_enabled:configured&&secure(req),authenticated});return result?.then?result.then(wrap):wrap(result);},
    require(req,res,next){
      if(!configured)return res.status(503).json({error:'La edición administrativa no está habilitada en el servidor.'});
      if(!secure(req))return res.status(403).json({error:'La administración remota requiere HTTPS.'});
      const complete=ok=>ok?next():res.status(401).json({error:'Se requiere autorización administrativa válida.'});
      const result=authorized(req);return result?.then?result.then(complete).catch(()=>res.status(503).json({error:'No se pudo validar la autorización administrativa.'})):complete(result);
    }
  };
}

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
  function authorized(req) {
    const match=/^Bearer ([A-Za-z0-9_-]{43,128})$/.exec(req.get('Authorization')||'');
    return configured&&secure(req)&&!!match&&timingSafeEqual(digest(match[1]),expected);
  }
  return {
    access(req){return {write_enabled:configured&&secure(req),authenticated:authorized(req)};},
    require(req,res,next){
      if(!configured)return res.status(503).json({error:'La edición administrativa no está habilitada en el servidor.'});
      if(!secure(req))return res.status(403).json({error:'La administración remota requiere HTTPS.'});
      if(!authorized(req))return res.status(401).json({error:'Se requiere autorización administrativa válida.'});
      next();
    }
  };
}

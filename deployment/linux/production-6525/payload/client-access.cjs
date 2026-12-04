// Acceso de lectura HTTPS por IP: politica protegida del servidor, nunca del cliente.
const net=require('node:net');
function configuration(c){const a=c?.clientAccess;if(a===undefined)return {bindAddress:'127.0.0.1',clients:[],port:9443};
 if(!a||a.version!==1||a.bindAddress!=='10.0.111.140'||a.port!==9443||a.interface!=='ens18'||a.dashboardReadOnly!==true||typeof a.approvalReference!=='string'||!/^ETAPA_[A-Za-z0-9_.-]{1,140}$/.test(a.approvalReference)||!Array.isArray(a.clients)||a.clients.length<1||a.clients.length>32||new Set(a.clients).size!==a.clients.length||a.clients.some(ip=>typeof ip!=='string'||net.isIP(ip)!==4||!ip.startsWith('192.168.')||ip===a.bindAddress||ip.endsWith('.0')||ip.endsWith('.255')))throw Error('client_access_unapproved');
 return a;
}
function peer(req,c){const a=configuration(c);if(!c.clientAccess||req.secure!==true||req.socket?.encrypted!==true||req.get('X-Forwarded-For')||req.get('X-Forwarded-Proto')||req.get('Forwarded'))return false;return a.clients.includes(req.socket.remoteAddress?.replace(/^::ffff:/,''))&&req.socket.localAddress?.replace(/^::ffff:/,'')===a.bindAddress;}
function readRoute(req){return req.method==='GET'&&(/^\/dashboard$/.test(req.path)||/^\/dashboard\/branches\/(?:[1-9]|[1-5][0-9]|6[0-5])\/devices$/.test(req.path));}
function administrator(base,provider){return {access(req){return {...base.access(req),dashboard_read_enabled:peer(req,provider())};},require(req,res,next){if(readRoute(req)&&peer(req,provider()))return next();return base.require(req,res,next);}};}
function ingress(provider){return(req,res,next)=>{try{const c=provider(),a=configuration(c),ip=req.socket.remoteAddress?.replace(/^::ffff:/,'');if(!c.clientAccess||peer(req,c)||req.socket?.encrypted===true&&req.secure===true&&ip===a.bindAddress&&req.socket.localAddress===a.bindAddress&&!req.get('X-Forwarded-For')&&!req.get('X-Forwarded-Proto')&&!req.get('Forwarded'))return next();}catch{}res.status(403).json({error:'Equipo no autorizado para acceder al monitor.'});};}
module.exports={configuration,peer,readRoute,administrator,ingress};

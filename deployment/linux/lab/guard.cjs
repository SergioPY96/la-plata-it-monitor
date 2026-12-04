const fs=require('node:fs'),path=require('node:path'),net=require('node:net'),dns=require('node:dns');
const FORBIDDEN_PORTS=new Set([22,80,443,3000,5432]);
function deny(){const e=Error('LAB_EGRESS_BLOCKED');e.code='LAB_EGRESS_BLOCKED';throw e;}
function connection(args,root,{listen=false}={}){
 let first=args[0];if(Array.isArray(first))first=first[0];
 let host,port,socket;
 if(first&&typeof first==='object'){host=first.host||first.hostname;port=first.port;socket=first.path;}
 else if(typeof first==='number'){port=first;host=typeof args[1]==='string'?args[1]:undefined;}
 else if(typeof first==='string'&&/^\d+$/.test(first)){port=Number(first);host=typeof args[1]==='string'?args[1]:undefined;}
 else socket=first;
 if(socket){if(typeof socket!=='string'||!path.resolve(socket).startsWith(path.join(root,'socket')+path.sep))deny();return;}
 if(!['127.0.0.1','::1'].includes(host)||!Number.isInteger(Number(port))||FORBIDDEN_PORTS.has(Number(port))||!(listen&&Number(port)===0)&&Number(port)<1024||Number(port)>65535)deny();
}
function install(root){
 root=fs.realpathSync(root);const marker=JSON.parse(fs.readFileSync(path.join(root,'lab-656.json')));
 if(marker.stage!=='6.5.6'||marker.root!==root||!/^laplata-replacement-514-[A-Za-z0-9]{6}$/.test(path.basename(root)))deny();
 const connect=net.Socket.prototype.connect,listen=net.Server.prototype.listen;
 net.Socket.prototype.connect=function(...args){connection(args,root);return connect.apply(this,args);};
 net.Server.prototype.listen=function(...args){connection(args,root,{listen:true});return listen.apply(this,args);};
 const lookup=dns.lookup;
 dns.lookup=function(host,...args){if(!['127.0.0.1','::1'].includes(host))deny();return lookup.call(this,host,...args);};
 for(const name of Object.keys(dns))if(name.startsWith('resolve')&&typeof dns[name]==='function')dns[name]=deny;
 for(const name of Object.keys(dns.promises))if(name.startsWith('resolve')&&typeof dns.promises[name]==='function')dns.promises[name]=async()=>deny();
 return {networkGuard:true};
}
if(process.env.LAPLATA_LAB_GUARD==='1')install(process.env.LAPLATA_LAB_ROOT);
module.exports={connection,install};

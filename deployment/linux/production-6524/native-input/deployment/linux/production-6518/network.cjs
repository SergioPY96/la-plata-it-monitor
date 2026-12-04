const crypto=require('node:crypto'),M=require('./manual.cjs');
const hash=x=>crypto.createHash('sha256').update(x).digest('hex');
function render(uid,c){if(!Number.isSafeInteger(uid)||uid<100||uid>2147483647)throw Error('invalid_uid');const t=M.approval(c);return 'table inet laplata_monitor_pilot {\n chain pilot_output {\n type filter hook output priority 10; policy accept;\n'+
 ' meta skuid '+uid+' oifname "lo" ip daddr 127.0.0.1 tcp dport 5432 ct state { new, established } accept\n'+
 ' meta skuid '+uid+' oifname "lo" ip saddr 127.0.0.1 ip daddr 127.0.0.1 tcp sport 9443 ct state established accept\n'+
 (t.blocked?'':' meta skuid '+uid+(c.transport==='protected_http'?' oifname "'+c.encryptedInterface+'"':'')+' ip daddr '+t.ip+' tcp dport '+t.port+' ct state { new, established } accept\n')+
 ' meta skuid '+uid+' meta l4proto tcp reject with tcp reset\n'+
 ' meta skuid '+uid+' reject\n }\n chain pilot_input {\n type filter hook input priority 10; policy accept;\n tcp dport 9443 iifname != "lo" drop\n meta nfproto ipv6 tcp dport 9443 drop\n tcp dport 9443 ip daddr != 127.0.0.1 drop\n }\n}\n';}
function normalized(document){const data=JSON.parse(document);if(!Array.isArray(data.nftables))throw Error('nft_invalid');const clean=v=>Array.isArray(v)?v.map(clean):v&&typeof v==='object'?Object.fromEntries(Object.keys(v).filter(k=>!['handle','packets','bytes'].includes(k)).sort().map(k=>[k,clean(v[k])])):v;return JSON.stringify(clean(data.nftables.filter(row=>!row.metainfo)));}
function approve(document,c,uid){M.approval(c);if(c.uid!==uid||!/^\d+:\d+$/.test(c.ioDevice||'')||!/^[a-f0-9]{64}$/.test(c.nodeSha256||'')||hash(normalized(document))!==c.nftSha256)throw Error('network_not_approved');return true;}
module.exports={render,normalized,hash,approve};

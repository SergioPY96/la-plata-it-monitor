// Alternativa al filtro BPF: tabla nftables dedicada al UID aprobado.
const crypto=require('node:crypto');
const hash=x=>crypto.createHash('sha256').update(x).digest('hex');
function uid(value){if(!Number.isSafeInteger(value)||value<100||value>2147483647)throw Error('invalid_uid');return value;}
function render(value){uid(value);return `# FUTURA aplicacion autorizada: solo tabla nueva, nunca flush ruleset.
table inet laplata_monitor {
 chain monitor_output {
  type filter hook output priority 10; policy accept;
  meta skuid ${value} oifname "lo" ip daddr 127.0.0.1 tcp dport 5432 ct state { new, established } accept
  meta skuid ${value} oifname "lo" ip saddr 127.0.0.1 ip daddr 127.0.0.1 tcp sport 8443 ct state established accept
  meta skuid ${value} reject
 }
 chain monitor_input {
  type filter hook input priority 10; policy accept;
  tcp dport 8443 iifname != "lo" drop
  meta nfproto ipv6 tcp dport 8443 drop
  tcp dport 8443 ip daddr != 127.0.0.1 drop
 }
}
`;}
function normalized(document){const data=JSON.parse(document);if(!Array.isArray(data.nftables))throw Error('nft_invalid');
 // Metainfo de version cambia entre llamadas; handles/counters son dinamicos.
 const clean=v=>Array.isArray(v)?v.map(clean):v&&typeof v==='object'?Object.fromEntries(Object.keys(v).filter(k=>!['handle','packets','bytes'].includes(k)).sort().map(k=>[k,clean(v[k])])):v;
 return JSON.stringify(clean(data.nftables.filter(row=>!row.metainfo)));
}
function approve(document,config,actualUid){uid(actualUid);if(config?.version!==1||config.phase!=='empty'||config.uid!==actualUid||!/^\d+:\d+$/.test(config.ioDevice||'')||!/^[a-f0-9]{64}$/.test(config.nftSha256||'')||!/^[a-f0-9]{64}$/.test(config.nodeSha256||'')||!config.approvalReference||/REEMPLAZAR|NOT_AUTHORIZED/.test(config.approvalReference))throw Error('network_not_approved');
 if(hash(normalized(document))!==config.nftSha256)throw Error('nft_changed');return true;}
module.exports={render,normalized,hash,approve};
if(require.main===module){try{if(process.argv.length!==4||process.argv[2]!=='render')throw Error();process.stdout.write(render(Number(process.argv[3])));}catch{console.error('Indicar render UID numerico autorizado. No se aplica firewall.');process.exitCode=1;}}
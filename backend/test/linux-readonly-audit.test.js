import test from 'node:test';
import assert from 'node:assert/strict';
import audit from '../../deployment/linux/production-6513/audit-readonly.cjs';
test('6513: sockets se resumen sin exponer direcciones o argumentos de procesos',()=>{
 const text='LISTEN 0 100 127.0.0.1:5432 0.0.0.0:* users:(("PRIVATE_PROCESS",pid=123,fd=4))\nLISTEN 0 100 0.0.0.0:443 0.0.0.0:*\nLISTEN 0 100 172.16.1.2:8443 0.0.0.0:*';
 const r=audit.ports(text);assert.equal(r[5432][0].binding,'loopback');assert.equal(r[443][0].binding,'wildcard');assert.equal(r[8443][0].binding,'specific_address');assert.doesNotMatch(JSON.stringify(r),/PRIVATE|172\.16|pid=123/);
});
test('6513: resumen nft omite expresiones, comentarios y datos sensibles',()=>{
 const r=audit.nftSummary(JSON.stringify({nftables:[{table:{family:'inet',name:'filter'}},{chain:{family:'inet',table:'filter',name:'output',hook:'output',policy:'drop',prio:0}},{rule:{comment:'SECRET_TEST_ONLY',expr:[{match:{right:'172.16.1.2'}}]}}]}));
 assert.equal(r.rules,1);assert.equal(r.base_chains[0].policy,'drop');assert.equal(r.conflicts_not_excluded,true);assert.doesNotMatch(JSON.stringify(r),/SECRET|172\.16|expr/);
});
test('6513: JSON invalido no se interpreta como firewall sin conflictos',()=>{
 assert.throws(()=>audit.nftSummary('{}'));assert.throws(()=>audit.nftSummary('invalid response'));
});
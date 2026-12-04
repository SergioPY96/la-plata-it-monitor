// Adapt only the scoped promotion envelope; reuse the same verified updater/guard primitives.
const fs=require('fs'),path=require('path'),zlib=require('zlib'),crypto=require('crypto');
const dir=__dirname,patch=JSON.parse(fs.readFileSync(path.join(dir,'PATCH.json')));
let source=fs.readFileSync(path.join(dir,'../channel-evidence-collection/promote.cjs'),'utf8');
source=source.replaceAll('channel-evidence-validation','channel-list-pilot-validation')
 .replaceAll('6.5.42-channel-evidence','6.5.42-chanstatuslist-pilot')
 .replaceAll("deployment.stage!=='6.5.42-channel-metadata'","deployment.stage!=='6.5.42-channel-evidence'")
 .replaceAll('20261118T164403Z-e272b718','20261119T181852Z-f62585e1')
 .replaceAll('CHANNEL_EVIDENCE','CHANSTATUSLIST_PILOT').replaceAll('2026_11_19','2026_11_20').replaceAll('2026_11_16','2026_11_20')
 .replace(/const FILES=\[[^\n]+;/,'const FILES='+JSON.stringify(patch.map(p=>p.file))+';')
 .replace('patch.length!==6','patch.length!==4').replace('size!==6','size!==4').replace("x.file==='backend/src/diagnostics/channel-evidence.js'","x.file==='backend/src/diagnostics/channel-list-pilot.js'")
 .replace('receipt.totals.pass<30','receipt.totals.pass<70');
if(process.argv[2]==='RETRY_AFTER_SAFE_ROLLBACK'){
 // Explicitly pinned observed rollback baseline; source preimages are still
 // checked individually and must match the native-tested four-file patch.
 source=source.replace("deployment.stage!=='6.5.42-channel-evidence'","deployment.stage!=='6.5.42-chanstatuslist-pilot-rollback'").replaceAll('20261119T181852Z-f62585e1','20261120T125056Z-cd8c00e6');
}
fs.writeFileSync(path.join(dir,'promote.cjs'),source);
const payload={source};fs.writeFileSync(path.join(dir,'PROMOTION-PAYLOAD.json.gz'),zlib.gzipSync(JSON.stringify(payload)));
console.log(JSON.stringify({sha256:crypto.createHash('sha256').update(fs.readFileSync(path.join(dir,'PROMOTION-PAYLOAD.json.gz'))).digest('hex')}));

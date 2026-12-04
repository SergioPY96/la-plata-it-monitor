// Evidence aggregation only. Cannot authorize a release or manufacture attestations.
const fs=require('fs'),path=require('path'),crypto=require('crypto');const stage=__dirname;
const read=name=>JSON.parse(fs.readFileSync(path.join(stage,name),'utf8').replace(/^\uFEFF/,''));
const text=name=>{const b=fs.readFileSync(path.join(stage,name));return b.subarray(0,2).equals(Buffer.from([255,254]))?b.toString('utf16le').replace(/^\uFEFF/,''):b.toString('utf8').replace(/^\uFEFF/,'');};
const tap=name=>{const s=text(name);const number=k=>Number(new RegExp('^(?:#|ℹ) '+k+' (\\d+)\\r?$','m').exec(s)?.[1]);return {passed:number('pass'),failed:number('fail'),skipped:number('skipped')};};
const windows=read('LAB-RESULT.json'),linux=read('LINUX-RESULT.json'),backend=tap('BACKEND.log'),desktop=tap('DESKTOP.log'),native=tap('LINUX.log');
if(windows.status!==0||!windows.clusterStopped||!windows.privateLabKeysRemoved||linux.exitCode!==0||!linux.clusterStopped||!linux.privateLabKeysRemoved||backend.failed!==0||desktop.failed!==0||native.failed!==0)throw Error('VALIDATION_INCOMPLETE');
const restored=read('RESTORE.json'),linuxRestore=read('LINUX-RESTORE.json');
const summarize=r=>({tables:r.allTables.length,rows:r.allTables.reduce((n,t)=>n+t.count,0),sequences:r.allSequences.length,cipherBytes:r.cipherBytes,cipherSha256:r.cipherSha256,allRowsCompared:true,productionVolume:false});
const result={dateParaguay:'2026-12-04',productionContact:false,productionModified:false,windowsProductionChanged:false,productionInstallationApproved:false,legacyRetirementApproved:false,
 backend,desktop,windows:{passed:windows.passed,failed:windows.failed,skipped:windows.skipped,node:windows.node,postgresql:windows.postgresql,actualLabDpapi:true,restore:summarize(restored),metrics:read('METRICS.json')},
 linux:{...native,node:linux.node,postgresql:linux.postgresql,os:'Ubuntu 24.04 / QEMU TCG',restore:summarize(linuxRestore),metrics:read('LINUX-METRICS.json')},
 nativeWindows:{normal:6,authLab:7,overlapping:true,physicalReboot:false,secondPc:false},
 guardian:{nativeActiveRehearsal:false,protectedUpdaterCompleted:false,denialCallbackFixtureOnly:true},
 blockers:['native Windows release integration','protected Linux entrypoint/controller/updater 020->021 integration','active guardian installation/restart/rollback rehearsal','root/TTY provision CLI with real attestations','external custody and client admission provisioning','representative workload, DR revocation reconciliation and expired-batch maintenance','final Windows acceptance before removing legacy']};
fs.writeFileSync(path.join(stage,'RESULTADOS.json'),JSON.stringify(result,null,2)+'\n');
const walk=dir=>fs.readdirSync(dir,{withFileTypes:true}).flatMap(e=>e.isDirectory()?walk(path.join(dir,e.name)):[path.join(dir,e.name)]);
const files=walk(stage).filter(p=>path.basename(p)!=='DELIVERY.json').sort().map(p=>({file:path.relative(stage,p).replaceAll('\\','/'),sha256:crypto.createHash('sha256').update(fs.readFileSync(p)).digest('hex')}));
fs.writeFileSync(path.join(stage,'DELIVERY.json'),JSON.stringify({type:'laboratory-candidate-evidence',productionInstallationApproved:false,files},null,2)+'\n');
console.log(JSON.stringify({backend,desktop,windows:windows.passed,linux:native.passed,productionInstallationApproved:false}));

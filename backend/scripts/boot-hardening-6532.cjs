// Boot hardening 6.5.32. Resource caps and fail-closed checks remain in force.
const fs=require('node:fs'),path=require('node:path');
function replaceOnce(text,from,to){if(!text.includes(from))throw Error('6532_source_changed');return text.replace(from,to);}
function harden(out){
 const profile=path.join(out,'profile'),units=path.join(profile,'units');
 const p=JSON.parse(fs.readFileSync(path.join(profile,'policy.json'),'utf8'));
 p.storage.scanDeadlineMs=60000;p.attestationMaxAgeSeconds=240;
 fs.writeFileSync(path.join(profile,'policy.json'),JSON.stringify(p,null,2)+'\n');
 const edit=(name,fn)=>{const f=path.join(units,name);fs.writeFileSync(f,fn(fs.readFileSync(f,'utf8')));};
 edit('la-plata-it-monitor-pilot-network.service',s=>{
  s=replaceOnce(s,'After=laplatamonitor-pilot.slice','After=laplatamonitor-pilot.slice network-online.target nftables.service\nWants=network-online.target\nStartLimitIntervalSec=1800\nStartLimitBurst=3');
  return replaceOnce(s,'TimeoutStartSec=30','TimeoutStartSec=180\nRestart=on-failure\nRestartSec=15');
 });
 edit('la-plata-it-monitor-pilot-guard.service',s=>{
  s=replaceOnce(s,'Requires=la-plata-it-monitor-pilot-network.service','Requires=postgresql@16-main.service la-plata-it-monitor-pilot-network.service');
  return replaceOnce(s,'TimeoutStartSec=45','TimeoutStartSec=180');
 });
 edit('la-plata-it-monitor-pilot.service',s=>{
  s=replaceOnce(s,'Wants=network-online.target','Wants=network-online.target la-plata-it-monitor-pilot-backup.timer');
  return replaceOnce(s,'Requires=la-plata-it-monitor-pilot-guard.service','Requires=postgresql@16-main.service la-plata-it-monitor-pilot-network.service la-plata-it-monitor-pilot-guard.service');
 });
 const storage=path.join(profile,'storage.cjs');let s=fs.readFileSync(storage,'utf8');
 s=replaceOnce(s,"const start=Date.now(),queue=[root]","const now=()=>Number(process.hrtime.bigint()/1000000n);const start=now(),queue=[root]");
 s=replaceOnce(s,"let entries=0,bytes=0;const device=", "let entries=0,bytes=0;function exceeded(kind){const e=Error('scan_limit');e.scanFailure={root,kind,entries,elapsedMs:now()-start,maxEntries,deadlineMs};throw e;}const device=");
 s=replaceOnce(s,"if(++entries>maxEntries||Date.now()-start>deadlineMs)throw Error('scan_limit');","if(++entries>maxEntries)exceeded('entries');if(now()-start>deadlineMs)exceeded('deadline');");
 s=replaceOnce(s,"if(queue.length>maxEntries)throw Error('scan_limit');","if(queue.length>maxEntries)exceeded('queue');");
 fs.writeFileSync(storage,s);
 const guard=path.join(profile,'guard.cjs');s=fs.readFileSync(guard,'utf8');
 s=replaceOnce(s,"try{publish(result);}catch{}","if(error.scanFailure)result.scanFailure=error.scanFailure;try{publish(result);}catch{}");fs.writeFileSync(guard,s);
 return out;
}
module.exports={harden};

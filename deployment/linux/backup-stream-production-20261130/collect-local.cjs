const fs=require('fs'),path=require('path');
const root=path.join(__dirname,'../pilot-operational-20261130');
let latest;
for(const n of fs.readdirSync(root).filter(n=>/^BS-.*\.json$/.test(n)).sort()){
 const r=JSON.parse(fs.readFileSync(path.join(root,n)));fs.copyFileSync(path.join(root,n),path.join(__dirname,n));
 if(r.closed===true)continue;
 if(r.status!==0){console.log(JSON.stringify({operation:n,status:r.status,error:r.stderr}));continue;}
 let data;try{data=JSON.parse(r.stdout);}catch{continue;}
 if(data.files){for(const [name,value]of Object.entries(data.files))fs.writeFileSync(path.join(__dirname,name),typeof value==='string'?value:JSON.stringify(value,null,2)+'\n');if(!latest||data.at>latest.at)latest=data;}
}
if(latest){fs.writeFileSync(path.join(__dirname,'STATUS.json'),JSON.stringify(latest,null,2));const f=latest.files;const m=f['RESOURCE-METRICS.json'];console.log(JSON.stringify({at:latest.at,applied:f['APPLY-RESULT.json']?.exitCode===0,guard:latest.guard.ok,backup:f['BACKUP-RESULT.json'],restore:f['RESTORE-PROGRESS.json'],restored:f['RESTORE-VERIFIED.json']?.dataVerified,log:f['RESTORE.log'],metrics:m?Object.entries(m.units).filter(([k])=>!k.includes('-client-')).map(([unit,v])=>({unit,peakMiB:v.memoryPeakObserved/1024**2,oom:v.oomObserved,oomKill:v.oomKillObserved})):null},null,2));}

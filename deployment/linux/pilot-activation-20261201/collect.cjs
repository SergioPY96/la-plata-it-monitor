const fs=require('fs'),path=require('path'),root=path.resolve(__dirname,'../pilot-operational-20261130');let latest;
for(const n of fs.readdirSync(root).filter(n=>/^PA-.*\.json$/.test(n)).sort()){
 const r=JSON.parse(fs.readFileSync(path.join(root,n)));fs.copyFileSync(path.join(root,n),path.join(__dirname,n));if(r.closed)continue;if(r.status!==0){console.log(JSON.stringify({operation:n,status:r.status,error:r.stderr}));continue;}let v;try{v=JSON.parse(r.stdout)}catch{continue;}
 if(v.files){for(const[f,x]of Object.entries(v.files))fs.writeFileSync(path.join(__dirname,f),JSON.stringify(x,null,2)+'\n');if(!latest||latest.at<v.at)latest=v;}
 if(n==='PA-PREFLIGHT-01.json')fs.writeFileSync(__dirname+'/PREFLIGHT.json',JSON.stringify(v,null,2)+'\n');
 if(n==='PA-SANDBOX-01.json')fs.writeFileSync(__dirname+'/SANDBOX-VERIFIED.json',JSON.stringify(v,null,2)+'\n');
}
if(latest){fs.writeFileSync(__dirname+'/STATUS.json',JSON.stringify(latest,null,2)+'\n');console.log(JSON.stringify({at:latest.at,phase:latest.state.phase,start:latest.state.start,end:latest.state.end,guard:latest.guard.ok,scheduled:latest.files['SCHEDULED.json'],waiting:latest.files['WAITING.json'],targets:latest.targets,executions:latest.pilotExecutions,metrics:latest.metrics,log:latest.log},null,2));}

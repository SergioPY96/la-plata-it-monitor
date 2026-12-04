const fs=require('fs'),path=require('path'),root=path.resolve(__dirname,'../pilot-operational-20261130');let latest;
for(const n of fs.readdirSync(root).filter(n=>/^PC-.*\.json$/.test(n)).sort()){
 const r=JSON.parse(fs.readFileSync(path.join(root,n)));fs.copyFileSync(path.join(root,n),path.join(__dirname,n));if(r.closed)continue;if(r.status!==0){console.log(JSON.stringify({operation:n,status:r.status,error:r.stderr}));continue;}
 let v;try{v=JSON.parse(r.stdout);}catch{continue;}
 if(v.files){for(const [f,value]of Object.entries(v.files))fs.writeFileSync(path.join(__dirname,f),typeof value==='string'?value:JSON.stringify(value,null,2)+'\n');if(!latest||v.at>latest.at)latest=v;}
}
if(latest){fs.writeFileSync(__dirname+'/STATUS.json',JSON.stringify(latest,null,2));console.log(JSON.stringify({at:latest.at,guard:latest.guard.ok,apply:latest.files['APPLY-RESULT.json'],log:latest.files['APPLY.log'],observer:latest.files['OBSERVER-INSTALL.json'],postcheck:latest.files['POSTCHECK.json']?.passed},null,2));}

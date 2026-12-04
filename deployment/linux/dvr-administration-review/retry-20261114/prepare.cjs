const fs=require('node:fs'),path=require('node:path'),zlib=require('node:zlib');
const parent=path.resolve(__dirname,'..');let source=fs.readFileSync(path.join(parent,'promote.cjs'),'utf8');
const once=(a,b)=>{if(!source.includes(a))throw Error('review_anchor_missing');source=source.replace(a,b);};
once("const WORK='/var/lib/la-plata-it-monitor-pilot/dvr-administration-validation';","const WORK='/var/lib/la-plata-it-monitor-pilot/dvr-administration-validation-r2';");
once("deployment.stage!=='6.5.42-isapi-cache'","deployment.stage!=='6.5.42-dvr-inventory-rollback'||deployment.id!=='20261113T200035Z-1a94b997'");
source=source.replaceAll('2026_11_13','2026_11_14');
once('try{return await policy.execute({',`let phase='validate';const observed=operations=>Object.fromEntries(Object.entries(operations).map(([name,fn])=>[name,async()=>{phase=name;try{return await fn();}catch(error){const category=/^[a-z0-9_;]+$/.test(error.message||'')?error.message:error.code==='ERR_ASSERTION'?'assertion_failed':'verification_failed';const dest=WORK+'/FAILURE-'+name+'.json';if(!fs.existsSync(dest))fs.writeFileSync(dest,JSON.stringify({at:new Date().toISOString(),phase:name,checkpoint:error.checkpoint||null,category}),{mode:0o600,flag:'wx'});throw error;}}]));
 try{return await policy.execute(observed({`);
once(' });}finally{fs.closeSync(fd);fs.unlinkSync(lock);}',' }));}finally{fs.closeSync(fd);fs.unlinkSync(lock);}');
// Preserve the policy and all original security primitives; only the exact restored baseline,
// isolated receipt location and sanitized failure evidence differ from the first attempt.
fs.writeFileSync(path.join(__dirname,'promote.cjs'),source);
const patch=JSON.parse(fs.readFileSync(path.join(parent,'PATCH.json'))),verify=fs.readFileSync(path.join(__dirname,'verify-api.cjs'),'utf8');
fs.writeFileSync(path.join(__dirname,'promotion.json.gz'),zlib.gzipSync(JSON.stringify({script:source,patch,verify})));
console.log(JSON.stringify({scope:patch.map(x=>x.file),baseline:'20261113T200035Z-1a94b997',migrations:0,securityPrimitivesUnchanged:true}));

const fs=require('node:fs'),path=require('node:path'),crypto=require('node:crypto');
const root=path.resolve(__dirname,'../../..'),out=root+'/artifacts/pilot-observer-0103-20261130-r3',archive=out+'.zip';if(fs.existsSync(out)||fs.existsSync(archive))throw Error('new_observer_output_required');fs.mkdirSync(out);
const copy=(p,n)=>fs.copyFileSync(p,out+'/'+n),hash=p=>crypto.createHash('sha256').update(fs.readFileSync(p)).digest('hex');
for(const n of ['ops.cjs','runner.cjs','observer.service','observer.timer'])copy(__dirname+'/'+n,n);
for(const n of ['observer.cjs','decision.cjs','atomic-store.cjs','PLAN.json'])copy(root+'/deployment/linux/five-minute-pilot-0103-20261128/'+n,n);
copy(root+'/deployment/linux/pilot-0103-concurrency-20261128/pilot-api.cjs','pilot-api.cjs');
const log=fs.readFileSync(__dirname+'/NATIVE.log','utf8');if(!/# pass 60\b/.test(log)||!/# fail 0\b/.test(log)||!/# skipped 0\b/.test(log))throw Error('native_integration_required');
const files=fs.readdirSync(out).map(file=>({file,sha256:hash(out+'/'+file)}));const manifest={version:'pilot-observer-0103-20261130-r3',activationApproved:false,backendPackageSha256:'5df5d86c2123e122c4631632aa2bb3799ec6ee7bc4af15f7c2223eb355a8b644',nativeTests:60,nativeLogSha256:hash(__dirname+'/NATIVE.log'),files};
fs.writeFileSync(out+'/MANIFEST.json',JSON.stringify(manifest,null,2)+'\n');const sha256=require(root+'/backend/scripts/build-monitoring-phase11.cjs').zip(out,archive);fs.writeFileSync(__dirname+'/OBSERVER-PACKAGE.json',JSON.stringify({archive,sha256,manifestSha256:hash(out+'/MANIFEST.json'),nativeTests:60,activationApproved:false},null,2));console.log(JSON.stringify({archive,sha256}));

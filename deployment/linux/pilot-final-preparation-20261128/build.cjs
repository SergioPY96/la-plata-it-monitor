const fs=require('node:fs'),path=require('node:path'),crypto=require('node:crypto');
const project=path.resolve(__dirname,'../../..'),hash=f=>crypto.createHash('sha256').update(fs.readFileSync(f)).digest('hex');
const version='6.5.42-pilot-cas-20261128-r1';
function build(destination,archive){
 require(project+'/backend/scripts/verify-phase11-succession.cjs').verify(project);
 const base=project+'/artifacts/la-plata-linux-phase11-019-020-20261126-r7';
 if(hash(base+'/MANIFEST.json')!=='ab7c1d0f6c361287084778e7866a292ab2be57838f7a2e6d6f4219496a9d7be8')throw Error('baseline_manifest');
 const original=JSON.parse(fs.readFileSync(base+'/MANIFEST.json'));
 for(const row of [...original.files,...original.support])if(hash(base+'/'+row.file)!==row.sha256)throw Error('baseline_file');
 if(fs.existsSync(destination)||fs.existsSync(archive))throw Error('new_output_required');fs.mkdirSync(destination,{recursive:true});
 const copy=(from,to)=>{fs.mkdirSync(path.dirname(to),{recursive:true});fs.copyFileSync(from,to);};
 for(const row of original.files)copy(base+'/'+row.file,destination+'/'+row.file);
 for(const name of ['monitoring/service.js','routes/monitoring.js','monitoring/configuration-version.js'])copy(project+'/backend/src/'+name,destination+'/release/backend/src/'+name);
 for(const f of ['package.json','package-lock.json','node_modules/.package-lock.json']){const p=destination+'/release/'+f,d=JSON.parse(fs.readFileSync(p));d.version='6.5.42-pilot-cas.20261128.1';if(d.packages?.[''])d.packages[''].version=d.version;fs.writeFileSync(p,JSON.stringify(d,null,2)+'\n');}
 for(const name of ['updater.cjs','policy.cjs','legacy-6532.py','BASELINE.json'])copy(base+'/'+name,destination+'/r7/'+name);
 copy(__dirname+'/code-update.cjs',destination+'/code-update.cjs');
 // Same full streaming restore algorithm, now checking exactly the unchanged 020 ledger.
 const restore=fs.readFileSync(base+'/restore-proof.py','utf8').replace("WORK = ROOT / 'monitoring-update-019-020'","WORK = ROOT / 'pilot-cas-update-20261128'").replace("len(ledger)==19","len(ledger)==20");
 if(restore===fs.readFileSync(base+'/restore-proof.py','utf8')||restore.includes('len(ledger)==19'))throw Error('restore_adaptation');fs.writeFileSync(destination+'/restore-proof.py',restore);
 const support=['pilot-api.cjs','observer.cjs','decision.cjs','atomic-store.cjs','PLAN.json'];for(const name of support)copy(project+'/deployment/linux/'+(name==='pilot-api.cjs'?'pilot-0103-concurrency-20261128/':'five-minute-pilot-0103-20261128/')+name,destination+'/pilot-disabled/'+name);
 for(const name of ['CLIENT-SUCCESSION.json','RUNTIME-SUCCESSION.json'])copy(__dirname+'/'+name,destination+'/provenance/'+name);
 const files=dir=>fs.readdirSync(dir,{withFileTypes:true}).flatMap(e=>e.isDirectory()?files(dir+'/'+e.name):[dir+'/'+e.name]);
 const rows=files(destination).map(f=>({file:path.relative(destination,f).split(path.sep).join('/'),sha256:hash(f)})).sort((a,b)=>a.file.localeCompare(b.file,'en'));
 const m={format:'protected-code-update-020-v1',version,schema:20,securityToolsReplaced:false,intervalsChanged:false,productionDeploymentApproved:false,baselineToolingHash:'53cf061cd7e37e51dfdf618dbf79e7de54e5900aad26145187e8b63624f1fba0',baselineReleaseSha256:require(base+'/policy.cjs').treeHash(original.files,'release/'),files:rows.filter(r=>r.file.startsWith('release/')),support:rows.filter(r=>!r.file.startsWith('release/'))};
 for(const r of rows)if(/(^|\/)(?:frontend|desktop|test|tests|fixtures)(\/|$)|(^|\/)\.env|\.(?:pem|key|dpapi|pfx|p12)$/i.test(r.file))throw Error('forbidden_payload');
 fs.writeFileSync(destination+'/MANIFEST.json',JSON.stringify(m,null,2)+'\n');
 const zip=require(project+'/backend/scripts/build-monitoring-phase11.cjs').zip,sha256=zip(destination,archive),second=archive+'.repro';if(zip(destination,second)!==sha256)throw Error('not_reproducible');
 return{version,archive,sha256,manifestSha256:hash(destination+'/MANIFEST.json'),releaseFiles:m.files.length,supportFiles:m.support.length,reproducible:true,schema:20,migrationsApplied:0,productionModified:false};
}
module.exports={build};if(require.main===module)console.log(JSON.stringify(build(process.argv[2],process.argv[3]),null,2));

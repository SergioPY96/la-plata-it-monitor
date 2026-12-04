// Generates review candidates; the verifier pins must be reviewed/updated
// explicitly. Never edits old approvals, deployment receipts or source bytes.
const fs=require('node:fs'),path=require('node:path'),crypto=require('node:crypto'),root=path.resolve(__dirname,'../../..');
const h=file=>crypto.createHash('sha256').update(fs.readFileSync(path.join(root,file))).digest('hex'),out='deployment/linux/phase11-review';fs.mkdirSync(path.join(root,out),{recursive:true});
const old=require(path.join(root,'backend/scripts/verify-dev-reader-revision.cjs'));
const oldDeps=old.legacyDependencies||old.dependencies,oldReview='deployment/linux/dev-reader-review/SOURCE-CHANGES.json';
const header=kind=>({version:1,scope:'phase11_'+kind+'_source_succession',authorization:'MONITORING_PHASE_1_1_20261125',productionDeploymentApproved:false,backendDeploymentApproved:false,productionClientChanged:false,intervalsChanged:false,incidentsChanged:false,migrations:kind==='client'?[]:['020_monitoring_execution_trace.sql']});
const client={...header('client'),files:Object.entries(old.pins).map(([file,p])=>({file,baseSha256:p.base,previousSha256:p.after,sha256:h(file)})),predecessors:[{file:oldReview,sha256:h(oldReview)},...oldDeps.map(d=>({file:d.file,sha256:h(d.file)}))],snapshots:Object.entries(old.pins).map(([file,p])=>({file:p.snapshot,sha256:p.before}))};
const prior=JSON.parse(fs.readFileSync(path.join(root,oldReview),'utf8'));for(const f of client.files){const entry=Array.isArray(prior.files)?prior.files.find(x=>x.file===f.file):prior.files[f.file];if(!entry||(entry.sha256||entry.after)!==f.previousSha256)throw Error('Unmatched client predecessor');}
const proof='deployment/linux/production-6516/CHANGES.json',baseline=JSON.parse(fs.readFileSync(path.join(root,proof)));
const walk=p=>fs.readdirSync(path.join(root,p),{withFileTypes:true}).flatMap(e=>e.isDirectory()?walk(p+'/'+e.name):[p+'/'+e.name]);
const runtimeFiles=[...walk('backend/src'),...walk('database/migrations'),'package.json','package-lock.json'];
const runtime={...header('runtime'),files:runtimeFiles.sort().map(file=>({file,baseSha256:baseline.files.find(f=>f.file===file)?.sha256||null,sha256:h(file)})),predecessors:[proof,'deployment/linux/monitoring-phase1-20261125/SOURCE-CHANGES.json','deployment/linux/global-interval-review/SOURCE-CHANGES.json'].map(file=>({file,sha256:h(file)})),snapshots:[]};
const previousRuntime=out+'/RUNTIME-SUCCESSION-R2.json';if(fs.existsSync(path.join(root,previousRuntime))){if(h(previousRuntime)!=='1ccfabe3f7fb986be172063c07a1172c66bb5f703ee8c5e9982b1b478f444559')throw Error('Unmatched r2 predecessor');runtime.predecessors.push({file:previousRuntime,sha256:h(previousRuntime)});}
for(const[kind,record]of Object.entries({client,runtime})){const name=kind.toUpperCase()+'-SUCCESSION.json';fs.writeFileSync(path.join(root,out,name),JSON.stringify(record,null,2)+'\n');console.log(kind+':'+h(out+'/'+name));}

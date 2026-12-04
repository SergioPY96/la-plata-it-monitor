// Exact, additive source succession for development packaging. This is NOT a
// production deployment/guardian attestation and cannot authorize a migration.
const fs=require('node:fs'),path=require('node:path'),crypto=require('node:crypto');
const historicalReviews={client:{file:'deployment/linux/phase11-review/CLIENT-SUCCESSION.json',sha256:'95b80b551b5de555acac1bd1a3b9bae8ea9bd9c3498c430c0e9067484be6cef9'},runtime:{file:'deployment/linux/phase11-review/RUNTIME-SUCCESSION.json',sha256:'9c7c4d5714e3834426a8c2e1e669eebb88adf8c39d7cd42529941f4e84455c75'}};
const reviews={client:{file:'deployment/linux/pilot-final-preparation-20261128/CLIENT-SUCCESSION.json',sha256:'1aab3e578581ffc11029a5132f8228ebc1b908baf9eccb92b2bc36e7ee5b063c'},runtime:{file:'deployment/linux/pilot-final-preparation-20261128/RUNTIME-SUCCESSION.json',sha256:'253e61a21699717a0f0215a74d324b651b5f599ce9bfa1bbf90d100a66668693'}};
const hash=(root,file)=>crypto.createHash('sha256').update(fs.readFileSync(path.join(root,file))).digest('hex');
function review(root,kind){
 const pin=reviews[kind];if(!pin||hash(root,pin.file)!==pin.sha256)throw Error('Unreviewed source succession');
 const r=JSON.parse(fs.readFileSync(path.join(root,pin.file),'utf8'));
 if(r.version!==1||r.scope!=='pilot_final_'+kind+'_source_succession'||r.authorization!=='PREPARE_FINAL_PILOT_PACKAGE_20261128'||r.productionDeploymentApproved!==false||r.backendDeploymentApproved!==false||r.productionClientChanged!==false||r.intervalsChanged!==false||r.incidentsChanged!==false)throw Error('Invalid succession scope');
 const previous=historicalReviews[kind];if(!r.predecessors.some(x=>x.file===previous.file&&x.sha256===previous.sha256))throw Error('Missing historical source approval');
 for(const f of [...r.files,...r.predecessors,...r.snapshots]){if(!/^[a-zA-Z0-9_./-]+$/.test(f.file)||f.file.split('/').includes('..')||hash(root,f.file)!==f.sha256)throw Error('Source succession mismatch');}
 if(kind==='runtime'){
  const walk=rel=>fs.readdirSync(path.join(root,rel),{withFileTypes:true}).flatMap(e=>{if(e.isSymbolicLink())throw Error('Unexpected source link');return e.isDirectory()?walk(rel+'/'+e.name):[rel+'/'+e.name];});
  const actual=[...walk('backend/src'),...walk('database/migrations'),'package.json','package-lock.json'].sort();
  if(JSON.stringify(actual)!==JSON.stringify(r.files.map(f=>f.file).sort()))throw Error('Unexpected source file');
 }
 return r;
}
function approved(root,base,kind){try{if(!/^[a-f0-9]{64}$/.test(base?.sha256||''))return false;const r=review(root,kind);return r.files.some(f=>f.file===base.file&&f.baseSha256===base.sha256);}catch{return false;}}
function verify(root){return {client:review(root,'client'),runtime:review(root,'runtime'),deploymentApproved:false};}
module.exports={approved,verify,reviews,historicalReviews};

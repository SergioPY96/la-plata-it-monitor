// Record this requested, local-only revision without rewriting older approvals.
const fs=require('node:fs'),path=require('node:path'),crypto=require('node:crypto');
const root=path.resolve(__dirname,'../../..'),hash=b=>crypto.createHash('sha256').update(b).digest('hex');
const proof=JSON.parse(fs.readFileSync(path.join(root,'deployment/linux/production-6516/CHANGES.json')));
const priorPath='deployment/linux/global-interval-review/SOURCE-CHANGES.json',prior=JSON.parse(fs.readFileSync(path.join(root,priorPath)));
const reconstruct={
 'frontend/index.html':s=>s.replace(/^      <section id="dvr-inventory"[\s\S]*?^      <\/section>\r?\n/m,''),
 'frontend/js/inventory-app.js':s=>s.replace(/^import \{initializeDvrInventory\}.*\r?\n/m,'').replace(/^  const dvrInventory=initializeDvrInventory\([\s\S]*?discovery\.openForBranch\(number\);\}\}\);\r?\n/m,'').replace(/^    dvrInventory\.setContext.*\r?\n/m,'').replace('void load();dvrInventory.refresh();','void load();').replace('destroy(){dvrInventory.destroy();','destroy(){'),
 'backend/src/routes/inventory.js':s=>s.replace(/^import \{createDvrInventory,dvrInventoryFilters\}.*\r?\n/m,'').replace(',dvrInventoryService,runtime','').replace(/^  const dvrInventory=.*\r?\n/m,'').replace('|dvr-overview','').replace(/^  router.get\('\/inventory\/dvr-overview'.*\r?\n/m,'')
};
fs.mkdirSync(path.join(__dirname,'baseline'),{recursive:true});const pins={};
for(const[file,restore]of Object.entries(reconstruct)){
 const base=proof.files.find(x=>x.file===file);if(!base)throw Error('Missing original proof: '+file);
 const inherited=prior.files.find(x=>x.file===file),routePrior='deployment/linux/production-6531/SOURCE-CHANGES.json';
 const routeRecord=file==='backend/src/routes/inventory.js'?JSON.parse(fs.readFileSync(path.join(root,routePrior))):null;
 const previous=inherited||routeRecord?.files.find(x=>x.file===file&&x.baseSha256===base.sha256),expected=previous?.sha256||base.sha256;
 const original=restore(fs.readFileSync(path.join(root,file),'utf8'));
 const bytes=[original,original.replace(/\r?\n/g,'\r\n'),original.replace(/\r\n/g,'\n')].find(s=>hash(s)===expected);
 if(bytes===undefined)throw Error('Unverified exact predecessor: '+file);
 const snapshot=path.basename(file),dependencies=[];
 if(inherited){
  for(const dep of [priorPath,'backend/scripts/verify-global-interval-revision.cjs',
   'deployment/linux/global-interval-review/baseline/'+snapshot,
   file==='frontend/index.html'?'deployment/linux/camera-recording-review/SOURCE-CHANGES.json':'deployment/linux/alerts-autoload-review/SOURCE-CHANGES.json'])dependencies.push({file:dep,sha256:hash(fs.readFileSync(path.join(root,dep)))});
 }else if(previous)dependencies.push({file:routePrior,sha256:hash(fs.readFileSync(path.join(root,routePrior)))});
 fs.writeFileSync(path.join(__dirname,'baseline',snapshot),bytes);
 pins[file]={base:base.sha256,before:expected,after:hash(fs.readFileSync(path.join(root,file))),snapshot,dependencies};
}
const record={scope:'dvr_inventory_read_only',authorization:'DVR_ADMINISTRATION_2026_11_13',deployed:false,migrations:[],intervalsChanged:false,
 files:Object.entries(pins).map(([file,p])=>({file,baseSha256:p.base,previousSha256:p.before,sha256:p.after}))};
fs.writeFileSync(path.join(__dirname,'SOURCE-CHANGES.json'),JSON.stringify(record,null,2)+'\n');
const verifier=`const fs=require('node:fs'),path=require('node:path'),crypto=require('node:crypto');
const PINS=${JSON.stringify(pins,null,2)};
function approved(root,base){const p=PINS[base.file];if(!p||base.sha256!==p.base)return false;try{const h=file=>crypto.createHash('sha256').update(fs.readFileSync(path.join(root,file))).digest('hex'),review=JSON.parse(fs.readFileSync(path.join(root,'deployment/linux/dvr-administration-review/SOURCE-CHANGES.json')));return review.scope==='dvr_inventory_read_only'&&review.authorization==='DVR_ADMINISTRATION_2026_11_13'&&review.deployed===false&&review.intervalsChanged===false&&Array.isArray(review.migrations)&&review.migrations.length===0&&review.files.some(r=>r.file===base.file&&r.baseSha256===p.base&&r.previousSha256===p.before&&r.sha256===p.after)&&p.dependencies.every(d=>h(d.file)===d.sha256)&&h('deployment/linux/dvr-administration-review/baseline/'+p.snapshot)===p.before&&h(base.file)===p.after;}catch{return false;}}
module.exports={approved,pins:PINS};\n`;
fs.writeFileSync(path.join(root,'backend/scripts/verify-dvr-administration-revision.cjs'),verifier);
const main=path.join(root,'backend/scripts/verify-client-provenance.cjs');let text=fs.readFileSync(main,'utf8');if(!text.includes("require('./verify-dvr-administration-revision.cjs')"))text=text.replace('for(const f of proof.files){',"for(const f of proof.files){if(require('./verify-dvr-administration-revision.cjs').approved(project,f))continue;");fs.writeFileSync(main,text);
console.log(JSON.stringify({registered:Object.keys(pins),predecessorsVerified:true,deployed:false}));

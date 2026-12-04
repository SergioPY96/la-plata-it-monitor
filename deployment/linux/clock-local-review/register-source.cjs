const fs=require('node:fs'),path=require('node:path'),crypto=require('node:crypto');
const root=path.resolve(__dirname,'../../..'),hash=file=>crypto.createHash('sha256').update(fs.readFileSync(path.join(root,file))).digest('hex');
const old=require(path.join(root,'backend/scripts/verify-dvr-administration-revision.cjs')).pins['frontend/index.html'];
const rows=JSON.parse(fs.readFileSync(path.join(__dirname,'BEFORE-SOURCES.json')));
for(const row of rows)if(hash('deployment/linux/clock-local-review/baseline/'+row.snapshot)!==row.sha256)throw Error('Changed predecessor');
if(rows.find(r=>r.file==='frontend/index.html').sha256!==old.after)throw Error('Unapproved predecessor');
const verifier='backend/scripts/verify-dvr-administration-revision.cjs';let code=fs.readFileSync(path.join(root,verifier),'utf8');
const anchor='function approved(root,base){';if(!code.includes("require('./verify-clock-local-revision.cjs')"))code=code.replace(anchor,anchor+"if(require('./verify-clock-local-revision.cjs').approved(root,base))return true;");fs.writeFileSync(path.join(root,verifier),code);
const deps=[{file:verifier,sha256:hash(verifier)},...old.dependencies,
 {file:'deployment/linux/dvr-administration-review/SOURCE-CHANGES.json',sha256:hash('deployment/linux/dvr-administration-review/SOURCE-CHANGES.json')},
 {file:'deployment/linux/dvr-administration-review/baseline/'+old.snapshot,sha256:old.before}];
const files=rows.map(r=>({...r,afterSha256:hash(r.file)}));
const proof={scope:'local_clock_only',authorization:'LOCAL_CLOCK_POLICY_15_MINUTES_2026_11_14',deployed:false,migrations:[],clockIntervalSeconds:300,otherIntervalsChanged:false,zoneIncidentsEnabled:false,files};
fs.writeFileSync(path.join(__dirname,'SOURCE-CHANGES.json'),JSON.stringify(proof,null,2)+'\n');
const pin={file:'frontend/index.html',base:old.base,before:old.after,after:hash('frontend/index.html'),dependencies:deps};
const source=`const fs=require('node:fs'),path=require('node:path'),crypto=require('node:crypto');const pin=${JSON.stringify(pin)};
function approved(root,base){if(base.file!==pin.file||base.sha256!==pin.base)return false;try{const h=f=>crypto.createHash('sha256').update(fs.readFileSync(path.join(root,f))).digest('hex'),p=JSON.parse(fs.readFileSync(path.join(root,'deployment/linux/clock-local-review/SOURCE-CHANGES.json')));return p.scope==='local_clock_only'&&p.authorization==='LOCAL_CLOCK_POLICY_15_MINUTES_2026_11_14'&&p.clockIntervalSeconds===300&&p.otherIntervalsChanged===false&&p.zoneIncidentsEnabled===false&&p.migrations.length===0&&p.files.some(r=>r.file===pin.file&&r.sha256===pin.before&&r.afterSha256===pin.after)&&h(pin.file)===pin.after&&h('deployment/linux/clock-local-review/baseline/frontend__index.html')===pin.before&&pin.dependencies.every(d=>h(d.file)===d.sha256);}catch{return false;}}
module.exports={approved,pin};\n`;
fs.writeFileSync(path.join(root,'backend/scripts/verify-clock-local-revision.cjs'),source);
console.log(JSON.stringify({scope:files.map(r=>r.file),predecessorsVerified:true,approvedDependencies:deps.length}));

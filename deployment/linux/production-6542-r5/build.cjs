const fs=require('node:fs'),path=require('node:path');
const P=require('./policy.cjs');
const root=path.resolve(__dirname,'../../..'),out=path.join(root,'artifacts/la-plata-linux-6542-r5');
function build(){
 if(fs.existsSync(out))throw Error('fresh_output_required');
 const source=path.join(root,'deployment/linux/production-6542/package-r3');
 const zip=path.join(root,'artifacts/la-plata-linux-6542-r3.zip');
 if(P.digest(fs.readFileSync(zip))!=='ada63fb379eb577548946f861e5c95f0e5af78b0ce331d421741dae258a21bd3')throw Error('source_zip_changed');
 const original=JSON.parse(fs.readFileSync(path.join(source,'MANIFEST.json')));
 fs.mkdirSync(out,{recursive:true});const files=[];
 for(const row of original.files){if(!row.file.startsWith('release/')||row.file.split('/').includes('..'))throw Error('source_path');const file=path.join(source,row.file);if(P.digest(fs.readFileSync(file))!==row.sha256)throw Error('source_payload_changed');if(row.file.includes('/.bin/'))continue;const dst=path.join(out,row.file);fs.mkdirSync(path.dirname(dst),{recursive:true});fs.copyFileSync(file,dst);files.push(row);}
 files.sort((a,b)=>a.file.localeCompare(b.file));
 const support=[];for(const name of ['policy.cjs','updater.cjs','audit.cjs','README.md','INFORME.md']){fs.copyFileSync(path.join(__dirname,name),path.join(out,name));support.push({file:name,sha256:P.digest(fs.readFileSync(path.join(out,name)))});}
 fs.copyFileSync(path.join(root,'deployment/linux/production-6532/server.py'),path.join(out,'legacy-6532.py'));support.push({file:'legacy-6532.py',sha256:P.digest(fs.readFileSync(path.join(out,'legacy-6532.py')))});
 fs.copyFileSync(path.join(root,'artifacts/la-plata-linux-6542-compatible-r4-ready/CHECK-018.sql'),path.join(out,'CHECK-018.sql'));support.push({file:'CHECK-018.sql',sha256:P.digest(fs.readFileSync(path.join(out,'CHECK-018.sql')))});
 const manifest={stage:'6.5.42',revision:'r5',requiresStage:'6.5.40',base:P.BASE,monitoringDefaultsChanged:false,installationApproved:false,files,support};
 const history=files.filter(x=>x.file.startsWith('release/database/migrations/')&&!x.file.includes('019_')).map(x=>({name:x.file.split('/').at(-1),checksum:x.sha256}));P.validate({...P.BASE,id:'20261110T185314Z-7e729b7c'},history,manifest);
 fs.writeFileSync(path.join(out,'MANIFEST.json'),JSON.stringify(manifest,null,2)+'\n');return {out,files:files.length,support:support.length,schemaFrom:P.BASE.schemaHash,schemaTo:P.treeHash(files,'release/database/migrations/')};
}
if(require.main===module){try{console.log(JSON.stringify(build()));}catch(error){console.error(error.message);process.exitCode=1;}}
module.exports={build};

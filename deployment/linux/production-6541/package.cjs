const fs=require('node:fs'),path=require('node:path'),crypto=require('node:crypto');
const root=path.resolve(__dirname,'../../..'),out=path.join(__dirname,'package');
function files(dir){const result=[];for(const item of fs.readdirSync(dir,{withFileTypes:true})){const file=path.join(dir,item.name);if(item.isSymbolicLink())throw Error('Symlinks are not included.');if(item.isDirectory())result.push(...files(file));else result.push(file);}return result;}
function build(){
 if(fs.existsSync(out))throw Error('Fresh package output required.');
 require(path.join(root,'backend/scripts/verify-client-provenance.cjs')).verify(root);
 const {buildRelease}=require(path.join(root,'backend/scripts/build-vm-lab.cjs'));
 fs.mkdirSync(out);buildRelease(root,path.join(out,'release'));
 const entries=files(path.join(out,'release')).map(file=>({file:path.relative(out,file).split(path.sep).join('/'),sha256:crypto.createHash('sha256').update(fs.readFileSync(file)).digest('hex')})).sort((a,b)=>a.file.localeCompare(b.file));
 if(entries.some(item=>!item.file.startsWith('release/')||/\.env(?:\.|$)|(?:^|\/)(?:frontend|desktop|test|tests|fixtures)(?:\/|$)|\.(?:pem|key|pfx|p12)$/i.test(item.file)))throw Error('Package contains forbidden paths.');
 const migration=entries.find(item=>item.file==='release/database/migrations/019_dvr_hdd_event_evidence.sql');if(!migration)throw Error('Expected migration 019 is missing.');
 const manifest={stage:'6.5.41',requiresStage:'6.5.40',schemaChange:true,monitoringDefaultsChanged:false,newMigration:migration,files:entries};
 fs.writeFileSync(path.join(out,'MANIFEST.json'),JSON.stringify(manifest,null,2)+'\n');
 return {stage:manifest.stage,files:entries.length,migrationSha256:migration.sha256,packageDirectory:out};
}
if(require.main===module){try{console.log(JSON.stringify(build()));}catch(error){console.error('Package not produced: '+error.message);process.exitCode=1;}}
module.exports={build,files};

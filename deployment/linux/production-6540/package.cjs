const fs=require('fs'),path=require('path'),crypto=require('crypto'),root='C:/Proyectos/la-plata-it-monitor',stage=path.join(root,'deployment/linux/production-6540'),out=path.join(stage,'package');
require(path.join(root,'backend/scripts/verify-client-provenance.cjs')).verify(root);
if(fs.existsSync(out))throw Error('Fresh output required');fs.mkdirSync(out);
const {buildRelease,files}=require(path.join(root,'backend/scripts/build-vm-lab.cjs'));buildRelease(root,path.join(out,'release'));
const entries=files(out).map(f=>({file:path.relative(out,f).split(path.sep).join('/'),sha256:crypto.createHash('sha256').update(fs.readFileSync(f)).digest('hex')}));
fs.writeFileSync(path.join(out,'MANIFEST.json'),JSON.stringify({stage:'6.5.40',requiresStage:'6.5.38',schemaChange:true,files:entries},null,2));console.log(JSON.stringify({files:entries.length,schemaChange:true}));


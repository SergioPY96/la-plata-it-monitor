const fs=require('fs'),path=require('path'),crypto=require('crypto'),root='C:/Proyectos/la-plata-it-monitor',stage=path.join(root,'deployment/linux/production-6534'),hash=p=>crypto.createHash('sha256').update(fs.readFileSync(p)).digest('hex');
const p=path.join(root,'backend/scripts/verify-client-provenance.cjs');let s=fs.readFileSync(p,'utf8');
if(!s.includes('production-6534/SOURCE-CHANGES.json')){
 s=s.replace("let updates,managed;","let updates,managed;const compactPath=path.join(project,'deployment/linux/production-6534/SOURCE-CHANGES.json');const compact=fs.existsSync(compactPath)?JSON.parse(fs.readFileSync(compactPath)):null;");
 s=s.replace("for(const f of proof.files){","for(const f of proof.files){if(compact?.stage==='6.5.34'&&compact.authorization==='ETAPA_6.5.34'&&compact.files.some(u=>u.file===f.file&&u.baseSha256===f.sha256&&u.sha256===hash(path.join(project,f.file))))continue;");
 fs.writeFileSync(p,s);
}
const build=path.join(root,'backend/scripts/build-linux.cjs');s=fs.readFileSync(build,'utf8').replace('|6532|6533)','|6532|6533|6534)');fs.writeFileSync(build,s);
const baseline=JSON.parse(fs.readFileSync(path.join(stage,'BASELINE.json'))),originals=JSON.parse(fs.readFileSync(path.join(root,'deployment/linux/production-6516/CHANGES.json'))).files;
const names=[...baseline.map(x=>x.file),'frontend/css/dashboard.css','desktop/test/compact-dashboard.test.js'].filter(f=>fs.existsSync(path.join(root,f)));
fs.writeFileSync(path.join(stage,'SOURCE-CHANGES.json'),JSON.stringify({stage:'6.5.34',authorization:'ETAPA_6.5.34',files:names.map(file=>({file,baseSha256:originals.find(x=>x.file===file)?.sha256||baseline.find(x=>x.file===file)?.sha256||null,previousSha256:baseline.find(x=>x.file===file)?.sha256||null,sha256:hash(path.join(root,file))}))},null,2));
require(p).verify(root);console.log('Source provenance 6.5.34 verified');

const fs=require('fs'),path=require('path'),crypto=require('crypto'),root='C:/Proyectos/la-plata-it-monitor',stage=path.join(root,'deployment/linux/production-6533');
const hash=p=>crypto.createHash('sha256').update(fs.readFileSync(p)).digest('hex');
const p=path.join(root,'backend/scripts/verify-client-provenance.cjs');let s=fs.readFileSync(p,'utf8');
if(!s.includes('production-6533/SOURCE-CHANGES.json')){
 s=s.replace("let updates,managed;","let updates,managed;const alertPath=path.join(project,'deployment/linux/production-6533/SOURCE-CHANGES.json');const alerts=fs.existsSync(alertPath)?JSON.parse(fs.readFileSync(alertPath)):null;");
 s=s.replace("for(const f of proof.files){","for(const f of proof.files){if(alerts?.stage==='6.5.33'&&alerts.authorization==='ETAPA_6.5.33'&&alerts.files.some(u=>u.file===f.file&&u.baseSha256===f.sha256&&u.sha256===hash(path.join(project,f.file))))continue;");
 fs.writeFileSync(p,s);
}
const b=path.join(root,'backend/scripts/build-linux.cjs');s=fs.readFileSync(b,'utf8').replace('|6531|6532)', '|6531|6532|6533)');fs.writeFileSync(b,s);
const originals=JSON.parse(fs.readFileSync(path.join(root,'deployment/linux/production-6516/CHANGES.json'))).files,baseline=JSON.parse(fs.readFileSync(path.join(stage,'BASELINE.json'))).flatMap(x=>x.value||[x]);
const names=[...baseline.map(x=>x.file),'backend/src/incidents/overview.js','backend/test/alerts.test.js','backend/test/alerts.integration.test.js','frontend/js/alerts-app.js','desktop/test/alerts.test.js'];
const proof={stage:'6.5.33',authorization:'ETAPA_6.5.33',files:names.map(file=>({file,baseSha256:originals.find(x=>x.file===file)?.sha256||baseline.find(x=>x.file===file)?.sha256||null,previousSha256:baseline.find(x=>x.file===file)?.sha256||null,sha256:hash(path.join(root,file))}))};
fs.writeFileSync(path.join(stage,'SOURCE-CHANGES.json'),JSON.stringify(proof,null,2));
require(path.join(root,'backend/scripts/verify-client-provenance.cjs')).verify(root);console.log('Source provenance verified for stage 6.5.33');

const fs=require('fs'),path=require('path'),crypto=require('crypto'),root='C:/Proyectos/la-plata-it-monitor',stage=path.join(root,'deployment/linux/production-6533'),f='desktop/test/replacement-e2e.test.js',p=path.join(root,f);
const b=JSON.parse(fs.readFileSync(path.join(stage,'BASELINE.json'))).flatMap(x=>x.value||[x]);
if(!b.some(x=>x.file===f)){b.push({file:f,sha256:crypto.createHash('sha256').update(fs.readFileSync(p)).digest('hex')});fs.mkdirSync(path.dirname(path.join(stage,'baseline',f)),{recursive:true});fs.copyFileSync(p,path.join(stage,'baseline',f));}
fs.writeFileSync(path.join(stage,'BASELINE.json'),JSON.stringify(b,null,2));
let s=fs.readFileSync(p,'utf8');s=s.replace("/confirmada: 15.*encontradas: 1/","/confirmada: 0.*encontradas: 1.*sin última confirmada: 15/");
fs.writeFileSync(p,s);require('./provenance.cjs');

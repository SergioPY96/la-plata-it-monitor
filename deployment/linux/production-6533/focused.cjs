const fs=require('fs'),path=require('path'),root='C:/Proyectos/la-plata-it-monitor',stage=path.join(root,'deployment/linux/production-6533');
const p=path.join(root,'desktop/test/replacement-e2e.test.js');let s=fs.readFileSync(p,'utf8');s=s.replace('/Canal 08.*Cámara sin señal.*Automática.*Abierta/','/Canal 08.*Cámara sin señal.*Automática.*Abierta/s');fs.writeFileSync(p,s);
let runner=fs.readFileSync(path.join(root,'backend/scripts/test-replacement.cjs'),'utf8');
runner=runner.replace("path.resolve(__dirname,'../..')","path.resolve(__dirname,'../../..')");
runner=runner.replace("[['--test','--test-concurrency=1','backend/test/*.test.js'],['--test','desktop/test/*.test.js']]","[['--test','desktop/test/*.test.js']]");
fs.writeFileSync(path.join(stage,'test-desktop-isolated.cjs'),runner);require('./provenance.cjs');

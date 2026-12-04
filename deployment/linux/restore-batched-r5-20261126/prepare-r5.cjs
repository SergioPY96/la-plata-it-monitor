const fs=require('fs'),d=__dirname;for(const file of ['build.cjs','updater.test.cjs','production-run.py'])fs.writeFileSync(d+'/'+file,fs.readFileSync(d+'/'+file,'utf8').replaceAll('20261126-r4','20261126-r5'));
let s=fs.readFileSync(d+'/restore-proof.py','utf8').replace('res.wait(timeout=600)','res.wait(timeout=1800)').replace('RuntimeMaxSec=1800','RuntimeMaxSec=5400').replace("'-c','max_connections=8'","'-c','max_connections=8','-c','autovacuum=off'");fs.writeFileSync(d+'/restore-proof.py',s);
s=fs.readFileSync(d+'/production-run.py','utf8').replace("STAGE/'restore-proof.py','--run'],2100)","STAGE/'restore-proof.py','--run'],5700)");fs.writeFileSync(d+'/production-run.py',s);
s=fs.readFileSync(d+'/native-rehearsal.cjs','utf8').replace('timeout=1800000','timeout=6000000');fs.writeFileSync(d+'/native-rehearsal.cjs',s);
s=fs.readFileSync(d+'/lab-ssh.cjs','utf8').replace('timeout:1200000','timeout:7200000');fs.writeFileSync(d+'/lab-ssh.cjs',s);

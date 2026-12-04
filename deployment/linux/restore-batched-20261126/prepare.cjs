const fs=require('fs'),p=require('path'),d=__dirname;
let s=fs.readFileSync(p.resolve(d,'../guardian-pg-validation-20261126/launch-native-reboot.cjs'),'utf8').replace("||'updater019020-guardnative'","||'updater019020-batched'").replace("path.join(base,'overlay.qcow2'),disk","path.join(process.env.LOCALAPPDATA,'LaPlataMonitorLabs','updater019020-guardnative','overlay.qcow2'),disk");fs.writeFileSync(d+'/launch-lab.cjs',s);
s=fs.readFileSync(p.resolve(d,'../monitoring-updater-20261126/lab-ssh.cjs'),'utf8').replace("||'updater019020'","||'updater019020-batched'");fs.writeFileSync(d+'/lab-ssh.cjs',s);
s=fs.readFileSync(d+'/build.cjs','utf8').replaceAll('20261126-r1','20261126-r2');fs.writeFileSync(d+'/build.cjs',s);
s=fs.readFileSync(d+'/updater.test.cjs','utf8').replaceAll('20261126-r1','20261126-r2');fs.writeFileSync(d+'/updater.test.cjs',s);
s=fs.readFileSync(d+'/updater.cjs','utf8').replace("i<120;i++","i<366;i++").replace('setTimeout(resolve,1000)','setTimeout(resolve,5000)');if(!s.includes('i<366'))throw Error('Backup wait replacement failed');fs.writeFileSync(d+'/updater.cjs',s);

const fs=require('fs'),cp=require('child_process');let s='set -eu\n';
for(const name of ['cms-cap.cjs','run-cap-lab.cjs'])s+='printf %s '+fs.readFileSync(__dirname+'/'+name).toString('base64')+' | base64 -d > /home/lab/backup-stream-tests/'+name+'\n';
s+='sudo systemd-run --unit=laplata-cms-cap-controller --property=RuntimeMaxSec=900 --property=MemoryMax=256M --property=MemorySwapMax=0 --property=CPUQuota=25% --property=TasksMax=48 /usr/bin/node /home/lab/backup-stream-tests/run-cap-lab.cjs\n';
const r=cp.spawnSync(process.execPath,[__dirname+'/../restore-cursor-20261126/lab-ssh.cjs'],{input:s,encoding:'utf8',timeout:45000,env:{...process.env,LAPLATA_LAB_INSTANCE:'updater019020-finalpilot'}});console.log(r.stdout,r.stderr);process.exitCode=r.status??1;

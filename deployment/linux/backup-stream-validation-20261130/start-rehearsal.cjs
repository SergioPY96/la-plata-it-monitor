const fs=require('fs'),cp=require('child_process');
const p=JSON.parse(fs.readFileSync(__dirname+'/PACKAGE.json'));
let script='set -eu\ntest "$(hostname)" = monitor-phase11-lab\nmkdir -p /home/lab/backup-stream-tests\n';
for(const f of ['full-rehearsal.cjs','backup.test.cjs','source-proof.py','snapshot_preservation.py','snapshot_preservation_test.py','verify-reference-transition.py','metrics.py'])script+='printf %s '+fs.readFileSync(__dirname+'/'+f).toString('base64')+' | base64 -d > /home/lab/backup-stream-tests/'+f+'\n';
let native=fs.readFileSync(__dirname+'/../pilot-final-preparation-20261128/native-rehearsal.cjs','utf8').replaceAll("/var/lib/la-plata-it-monitor-pilot/staging/pilot-cas-r1","/var/lib/la-plata-it-monitor-pilot/staging/backup-stream-r4/cas");
// The database is larger than the former fixture; only the lab metadata timeout changes.
native=native.replace("'-c',q]));}","'-c',q],600000));}");
script+='printf %s '+Buffer.from(native).toString('base64')+' | base64 -d > /home/lab/backup-stream-tests/native-rehearsal.cjs\n';
script+='sudo install -d -m 700 /var/lib/la-plata-it-monitor-pilot/backup-stream-rehearsal\n';
script+='sudo systemd-run --unit=laplata-backup-stream-metrics --property=RuntimeMaxSec=14400 --property=MemoryMax=96M /usr/bin/python3 /home/lab/backup-stream-tests/metrics.py\n';
script+='sudo systemd-run --unit=laplata-backup-stream-full --property=RuntimeMaxSec=14400 --property=MemoryMax=512M --property=MemorySwapMax=0 --property=CPUQuota=25% --property=TasksMax=96 /usr/bin/node /home/lab/backup-stream-tests/full-rehearsal.cjs '+p.manifestSha256+'\n';
const r=cp.spawnSync(process.execPath,[__dirname+'/../restore-cursor-20261126/lab-ssh.cjs'],{input:script,encoding:'utf8',timeout:45000,env:{...process.env,LAPLATA_LAB_INSTANCE:'updater019020-finalpilot'}});console.log(r.stdout);console.error(r.stderr);process.exitCode=r.status??1;

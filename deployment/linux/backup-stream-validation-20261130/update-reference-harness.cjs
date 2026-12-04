const fs=require('fs'),cp=require('child_process');let script='set -eu\n';
for(const f of ['source-proof.py','snapshot_preservation.py','snapshot_preservation_test.py'])script+='printf %s '+fs.readFileSync(__dirname+'/'+f).toString('base64')+' | base64 -d > /home/lab/backup-stream-tests/'+f+'\n';
script+='python3 -B /home/lab/backup-stream-tests/snapshot_preservation_test.py\n';
const r=cp.spawnSync(process.execPath,[__dirname+'/../restore-cursor-20261126/lab-ssh.cjs'],{input:script,encoding:'utf8',timeout:45000,env:{...process.env,LAPLATA_LAB_INSTANCE:'updater019020-finalpilot'}});fs.writeFileSync(__dirname+'/REFERENCE-TESTS.log',(r.stdout||'')+(r.stderr||''));console.log(r.stdout,r.stderr);process.exitCode=r.status??1;

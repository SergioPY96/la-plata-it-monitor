const fs=require('fs'),cp=require('child_process');
const body=String.raw`const fs=require('fs'),os=require('os'),assert=require('assert/strict');
assert.equal(os.hostname(),'monitor-phase11-lab');assert.equal(process.getuid(),0);
const out='/var/lib/la-plata-it-monitor-pilot/backup-stream-rehearsal';assert.equal(JSON.parse(fs.readFileSync(out+'/COMPLETE.json')).passed,true);
const result={at:new Date().toISOString(),bootId:fs.readFileSync('/proc/sys/kernel/random/boot_id','utf8').trim(),productionModified:false};fs.writeFileSync(out+'/BOOT-BEFORE.json',JSON.stringify(result,null,2),{flag:'wx',mode:0o600});console.log('cold_boot_prepared');`;
let s='set -eu\nprintf %s '+fs.readFileSync(__dirname+'/post-boot.cjs').toString('base64')+' | base64 -d > /home/lab/backup-stream-tests/post-boot.cjs\n';
s+='printf %s '+Buffer.from(body).toString('base64')+' | base64 -d > /home/lab/backup-stream-tests/prepare-boot.cjs\nsudo node /home/lab/backup-stream-tests/prepare-boot.cjs\nsudo poweroff\n';
const r=cp.spawnSync(process.execPath,[__dirname+'/../restore-cursor-20261126/lab-ssh.cjs'],{input:s,encoding:'utf8',timeout:45000,env:{...process.env,LAPLATA_LAB_INSTANCE:'updater019020-finalpilot'}});fs.writeFileSync(__dirname+'/COLD-BOOT-SHUTDOWN.log',(r.stdout||'')+(r.stderr||''));console.log(r.stdout,r.stderr);process.exitCode=r.status??1;

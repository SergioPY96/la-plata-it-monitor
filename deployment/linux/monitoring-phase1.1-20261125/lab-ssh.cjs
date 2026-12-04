// Local emulator only; cannot target a different host/port or production key.
const fs=require('node:fs'),path=require('node:path'),{spawnSync}=require('node:child_process');
const dir=path.join(process.env.LOCALAPPDATA,'LaPlataMonitorLabs','phase11'),config=JSON.parse(fs.readFileSync(path.join(dir,'runtime.json')));
const args=['-p','22442','-i',path.join(dir,'lab-key'),'-o','BatchMode=yes','-o','ConnectTimeout=8','-o','StrictHostKeyChecking=yes','-o','UserKnownHostsFile='+path.join(dir,'known_hosts'),'lab@127.0.0.1','bash -s'];
const script=(process.argv[2]?fs.readFileSync(path.resolve(process.argv[2]),'utf8'):fs.readFileSync(0,'utf8')).replace(/\r\n/g,'\n');
if(config.sshPort!==22442||config.networkRestricted!==true)throw Error('Wrong emulator destination');
const r=spawnSync('ssh',args,{input:script,windowsHide:true,encoding:'utf8',maxBuffer:16000000,timeout:1200000});process.stdout.write(r.stdout||'');process.stderr.write(r.stderr||'');process.exitCode=r.status??1;

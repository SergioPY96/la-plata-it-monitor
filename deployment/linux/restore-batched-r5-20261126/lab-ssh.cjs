const fs=require('node:fs'),path=require('node:path'),cp=require('node:child_process');
const instance=process.env.LAPLATA_LAB_INSTANCE||'updater019020-batched';if(!/^updater019020(?:-[a-z0-9]{1,24})?$/.test(instance))throw Error('Invalid lab instance');
const dir=path.join(process.env.LOCALAPPDATA,'LaPlataMonitorLabs',instance),cfg=JSON.parse(fs.readFileSync(path.join(dir,'runtime.json')));
if(cfg.sshPort!==22442||cfg.networkRestricted!==true)throw Error('Wrong isolated destination');
const input=(process.argv[2]?fs.readFileSync(process.argv[2],'utf8'):fs.readFileSync(0,'utf8')).replace(/\r\n/g,'\n');
const r=cp.spawnSync('ssh',['-p','22442','-i',path.join(dir,'lab-key'),'-o','BatchMode=yes','-o','ConnectTimeout=8','-o','StrictHostKeyChecking=yes','-o','UserKnownHostsFile='+path.join(dir,'known_hosts'),'lab@127.0.0.1','bash -s'],{input,encoding:'utf8',windowsHide:true,maxBuffer:16000000,timeout:7200000});process.stdout.write(r.stdout||'');process.stderr.write(r.stderr||'');process.exitCode=r.status??1;

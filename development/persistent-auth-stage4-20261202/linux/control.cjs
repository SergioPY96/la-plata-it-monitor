// Maintains only the isolated child reached through the pinned loopback SSH key.
const fs=require('node:fs'),path=require('node:path'),cp=require('node:child_process'),crypto=require('node:crypto');
const stage=path.resolve(__dirname,'..'),lab=path.join(process.env.LOCALAPPDATA,'LaPlataMonitorLabs/updater019020-auth4'),cfg=JSON.parse(fs.readFileSync(path.join(lab,'runtime.json')));
if(cfg.sshPort!==22442||cfg.networkRestricted!==true)throw Error('WRONG_LAB');process.kill(cfg.pid,0);
const opts=['-i',path.join(lab,'lab-key'),'-o','BatchMode=yes','-o','StrictHostKeyChecking=yes','-o','UserKnownHostsFile='+path.join(lab,'known_hosts')],host='lab@127.0.0.1',remote='/home/lab/auth4-src-20261202/development/persistent-auth-stage4-20261202';
const ssh=(command,timeout=180000)=>{const r=cp.spawnSync('ssh',['-p','22442',...opts,host,command],{encoding:'utf8',windowsHide:true,timeout,maxBuffer:2097152});if(r.status!==0)throw Error('LAB_COMMAND_FAILED '+(r.stderr||r.stdout));return r.stdout;};
if(process.argv[2]==='update'){
 const checks=[];for(const name of ['auth.test.cjs','run.sh']){const file=path.join(stage,'linux',name),sha256=crypto.createHash('sha256').update(fs.readFileSync(file)).digest('hex');const r=cp.spawnSync('scp',['-P','22442',...opts,file,host+':'+remote+'/linux/'+name],{encoding:'utf8',windowsHide:true,timeout:60000});if(r.status!==0)throw Error('LAB_UPDATE_FAILED');ssh("echo '"+sha256+'  '+remote+'/linux/'+name+"' | sha256sum -c -");checks.push({file:'linux/'+name,sha256});}fs.writeFileSync(path.join(stage,'SUPPLEMENTAL-INPUT.json'),JSON.stringify({files:checks,productionContact:false},null,2));console.log('Verified laboratory sources updated');
}else if(process.argv[2]==='collect'){
 for(const name of ['LINUX.log','LINUX-METRICS.json','LINUX-EXIT.json']){const r=cp.spawnSync('scp',['-P','22442',...opts,host+':'+remote+'/'+name,path.join(stage,name)],{encoding:'utf8',windowsHide:true,timeout:60000});if(r.status!==0)throw Error('LAB_EVIDENCE_FAILED '+name);}console.log('Linux evidence collected');
}else if(process.argv[2]==='shutdown'){
 const output=ssh("test $(hostname) = monitor-phase11-lab && test $(systemd-detect-virt) = qemu && test $(ss -lnt 'sport = :25464' | wc -l) -eq 1 && sudo -n shutdown -h now",30000);console.log(output);
}else throw Error('USE update, collect or shutdown');

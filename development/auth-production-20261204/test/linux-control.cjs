// This tool has no production host argument: a pinned QEMU loopback laboratory only.
const fs=require('fs'),path=require('path'),cp=require('child_process'),crypto=require('crypto');
const root=path.resolve(__dirname,'../../..'),stage=path.dirname(__dirname),lab=path.join(process.env.LOCALAPPDATA,'LaPlataMonitorLabs/updater019020-authprod4');
const cfg=JSON.parse(fs.readFileSync(path.join(lab,'runtime.json')));if(cfg.sshPort!==22442||cfg.networkRestricted!==true)throw Error('ISOLATED_QEMU_REQUIRED');process.kill(cfg.pid,0);
const host='lab@127.0.0.1',options=['-i',path.join(lab,'lab-key'),'-o','BatchMode=yes','-o','StrictHostKeyChecking=yes','-o','UserKnownHostsFile='+path.join(lab,'known_hosts')];
function ssh(command,input,timeout=60000){const r=cp.spawnSync('ssh',['-p','22442',...options,host,command],{input,encoding:input?'buffer':'utf8',windowsHide:true,timeout,maxBuffer:2097152});if(r.status!==0)throw Error('LAB_SSH_FAILED '+String(r.stderr||r.stdout));return r.stdout;}
const remote='/home/lab/authprod-src-20261204',remoteStage=remote+'/development/auth-production-20261204';
const guard='test "$(hostname)" = monitor-phase11-lab && test "$(systemd-detect-virt)" = qemu && ';
if(process.argv[2]==='transfer'){
 const sources=['package.json','package-lock.json','node_modules','backend/src','database/migrations','development/persistent-auth-20261202/client/persistent-session.js','development/auth-production-20261204'];
 const tar=path.join(lab,'candidate-auth-input.tar');const r=cp.spawnSync('tar',['-cf',tar,...sources],{cwd:root,encoding:'utf8',windowsHide:true,timeout:60000});if(r.status!==0)throw Error('LAB_TAR_FAILED');
 const bytes=fs.readFileSync(tar),sha256=crypto.createHash('sha256').update(bytes).digest('hex');
 ssh(guard+"mkdir '"+remote+"' && cat > /home/lab/candidate-auth-input.tar && echo '"+sha256+"  /home/lab/candidate-auth-input.tar' | sha256sum -c - && tar -xf /home/lab/candidate-auth-input.tar -C '"+remote+"'",bytes,120000);
 fs.writeFileSync(path.join(stage,'LINUX-INPUT.json'),JSON.stringify({sha256,bytes:bytes.length,sources,host:'127.0.0.1',port:22442,networkRestricted:true,productionContact:false},null,2));console.log('Verified candidate transferred to restricted QEMU child');
}else if(process.argv[2]==='update'){
 const client='development/persistent-auth-20261202/client/persistent-session.js';
 ssh(guard+"mkdir -p '"+remote+"/development/persistent-auth-20261202/client'");
 const cr=cp.spawnSync('scp',['-P','22442',...options,path.join(root,client),host+':'+remote+'/'+client],{encoding:'utf8',windowsHide:true,timeout:60000});if(cr.status!==0)throw Error('LAB_CLIENT_TRANSFER_FAILED');
 const clientSha256=crypto.createHash('sha256').update(fs.readFileSync(path.join(root,client))).digest('hex');ssh(guard+"echo '"+clientSha256+"  "+remote+'/'+client+"' | sha256sum -c -");
 const names=['backend/application.js','backend/service.js','backend/router.js','backend/permissions.js','backend/provision.js','backend/admission.js','backend/crypto.js','backend/migration.js','backend/cms-delivery.js','backend/roles.js','sql/recovery.sql','sql/021_persistent_support_auth.sql','MIGRATION-POLICY.json','test/validation.test.mjs','test/backup.mjs'];
 for(const name of names){const file=path.join(stage,name),sha256=crypto.createHash('sha256').update(fs.readFileSync(file)).digest('hex');const r=cp.spawnSync('scp',['-P','22442',...options,file,host+':'+remoteStage+'/'+name],{encoding:'utf8',windowsHide:true,timeout:60000});if(r.status!==0)throw Error('LAB_UPDATE_FAILED');ssh(guard+"echo '"+sha256+"  "+remoteStage+'/'+name+"' | sha256sum -c -");}
 fs.writeFileSync(path.join(stage,'LINUX-UPDATE.json'),JSON.stringify({client:{file:client,sha256:clientSha256},files:names.map(file=>({file,sha256:crypto.createHash('sha256').update(fs.readFileSync(path.join(stage,file))).digest('hex')})),productionContact:false},null,2));console.log('Updated candidate files verified');
}else if(process.argv[2]==='run'){console.log(ssh(guard+"bash '"+remoteStage+"/test/linux.sh'",null,600000));
}else if(process.argv[2]==='collect'){
 for(const name of ['LINUX.log','LINUX-RESULT.json','METRICS.json','RESTORE.json']){const target=name.startsWith('LINUX')?name:'LINUX-'+name;const r=cp.spawnSync('scp',['-P','22442',...options,host+':'+remoteStage+'/'+name,path.join(stage,target)],{encoding:'utf8',windowsHide:true,timeout:60000});if(r.status!==0)throw Error('LAB_COLLECT_FAILED '+name);}console.log('Linux evidence collected');
}else if(process.argv[2]==='shutdown'){console.log(ssh(guard+"test $(ss -lnt 'sport = :25464' | wc -l) -eq 1 && sudo -n shutdown -h now",null,30000));
}else throw Error('USE transfer/run/collect/shutdown');

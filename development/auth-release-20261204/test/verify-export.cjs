// Use the already isolated native Python; Windows Store's python alias is unavailable.
const fs=require('fs'),path=require('path'),cp=require('child_process'),assert=require('assert/strict'),base=path.resolve(__dirname,'..'),lab=path.join(process.env.LOCALAPPDATA,'LaPlataMonitorLabs/updater019020-authrelease'),cfg=JSON.parse(fs.readFileSync(lab+'/runtime.json'));
assert.equal(cfg.sshPort,22442);assert.equal(cfg.networkRestricted,true);process.kill(cfg.pid,0);
const opts=['-i',lab+'/lab-key','-o','BatchMode=yes','-o','StrictHostKeyChecking=yes','-o','UserKnownHostsFile='+lab+'/known_hosts'],host='lab@127.0.0.1';
function ssh(command,input){const r=cp.spawnSync('ssh',['-p','22442',...opts,host,command],{input,encoding:'utf8',windowsHide:true,timeout:30000,maxBuffer:1048576});if(r.status!==0)throw Error('LAB_PACKAGE_AUDIT_FAILED:'+String(r.stderr).slice(0,200));return r.stdout;}
ssh('test $(hostname) = monitor-phase11-lab && test $(cat /sys/class/dmi/id/sys_vendor) = QEMU && mkdir /home/lab/public-r11-audit');
for(const n of ['la-plata-auth-020-021-lab-r11.tar','la-plata-auth-020-021-lab-r11.repro.tar']){const r=cp.spawnSync('scp',['-P','22442',...opts,base+'/'+n,host+':/home/lab/public-r11-audit/'+n],{windowsHide:true,timeout:30000,encoding:'utf8'});if(r.status!==0)throw Error('PUBLIC_PACKAGE_TRANSFER_FAILED');}
const script=fs.readFileSync(__dirname+'/verify-public-package.py','utf8').replace("base = pathlib.Path(__file__).resolve().parent.parent","base = pathlib.Path('/home/lab/public-r11-audit')");
const result=JSON.parse(ssh('python3 -',script));assert.equal(result.passed,true);fs.writeFileSync(base+'/PUBLIC-PACKAGE-VERIFIED.json',JSON.stringify({...result,environment:'Ubuntu isolated native Python'},null,2)+'\n');console.log(JSON.stringify(result));

const fs=require('node:fs');const {spawnSync}=require('node:child_process');
const S=require('./storage.cjs'),N=require('./network.cjs');
const ADMIN='/etc/la-plata-it-monitor-pilot/admin';
function run(args){return spawnSync('/usr/sbin/nft',args,{encoding:'utf8',timeout:5000,maxBuffer:1024*1024,env:{PATH:'/usr/sbin:/usr/bin:/sbin:/bin',LANG:'C.UTF-8'}});}
function ensure(){
 if(process.platform!=='linux'||process.getuid()!==0)throw Error('linux_root_required');
 for(const name of ['host-approval.json','monitor.nft']){const s=S.securePath(ADMIN+'/'+name,{secret:true});if(s.mode&0o077)throw Error('admin_permissions');}
 const c=JSON.parse(fs.readFileSync(ADMIN+'/host-approval.json'));const script=fs.readFileSync(ADMIN+'/monitor.nft','utf8');
 const identity=spawnSync('/usr/bin/id',['-u','laplata-monitor'],{encoding:'utf8',timeout:5000});if(identity.status!==0||c.uid!==Number(identity.stdout.trim())||script!==N.render(c.uid,c))throw Error('network_script_changed');
 if(c.phase!=='manual_pilot'||!/^[a-f0-9]{64}$/.test(c.nftSha256||'')||!c.approvalReference||/NOT_AUTHORIZED|REEMPLAZAR/.test(c.approvalReference))throw Error('network_not_approved');
 require('../authorization.cjs').verifyHost(c);let current=run(['-j','-nn','list','table','inet','laplata_monitor_pilot']);
 if(current.status!==0){for(const args of [['--check','--file',ADMIN+'/monitor.nft'],['--file',ADMIN+'/monitor.nft']]){const r=run(args);if(r.error||r.status!==0)throw Error('nft_apply_failed');}current=run(['-j','-nn','list','table','inet','laplata_monitor_pilot']);}
 if(current.error||current.status!==0)throw Error('nft_unavailable');N.approve(current.stdout,c,c.uid,{staticOnly:!!c.managedInventory?.targetControl});
 return {networkReady:true,table:'laplata_monitor_pilot',phase:'manual_pilot',bpfRequired:false};
}
module.exports={ensure};if(require.main===module){try{if(process.argv.length!==2)throw Error();console.log(JSON.stringify(ensure()));}catch{console.error('Politica nftables no disponible o distinta a la aprobada.');process.exitCode=1;}}
// Isolated diagnostic only. Calls the real functions and prints safe error codes.
const fs=require('fs');if(require('os').hostname()!=='monitor-phase11-lab')throw Error('lab_only');
const t='/opt/la-plata-it-monitor-pilot/tools/production-6518',c=JSON.parse(fs.readFileSync('/etc/la-plata-it-monitor-pilot/admin/host-approval.json'));
(async()=>{for(const [name,fn]of [['host',()=>require(t+'/profile/guard.cjs').checkHost(c,{staticOnly:true})],['targets',()=>require(t+'/target-controller.cjs').synchronize(c)],['collect',()=>require(t+'/profile/guard.cjs').collect(c)]])try{await fn();console.log('LAB_GUARD_'+name+'=ok');}catch(e){console.log('LAB_GUARD_'+name+'='+e.code+':'+e.message);}})().catch(()=>process.exitCode=1);

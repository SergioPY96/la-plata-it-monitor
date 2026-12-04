// Only reports safe codes/frames. Does not alter startup checks or privileges.
if(require('os').hostname()!=='monitor-phase11-lab')throw Error('lab_only');
const startup=require('/opt/la-plata-it-monitor-pilot/tools/production-6518/entry.cjs').start();
startup.catch(e=>{console.error(JSON.stringify({component:'lab-entry-trace',name:e.name,category:e.category,code:e.code,safeMessage:/^[a-zA-Z0-9_:-]{1,100}$/.test(e.message||'')?e.message:'redacted',frames:e.stack?.split('\n').filter(x=>x.trim().startsWith('at ')).map(x=>x.trim()).slice(0,12)}));process.exitCode=1;});
process.once('SIGTERM',()=>void startup.then(v=>v.stop()).finally(()=>process.exit()));

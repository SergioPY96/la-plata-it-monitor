const fs=require('node:fs');const policy=require('./policy.json');
function compare(name,actual){
 const p=policy.units[name];if(!p||!actual)return {ok:false,reasons:['cgroup_missing']};const reasons=[];
 const expected='/laplatamonitor.slice/laplatamonitor-pilot.slice'+(name==='laplatamonitor-pilot.slice'?'':'/'+name);
 if(actual.path!==expected)reasons.push('cgroup_wrong_path');
 const [quota,period]=String(actual['cpu.max']||'').trim().split(/\s+/).map(Number);
 if(!Number.isFinite(quota)||quota<=0||!period||quota/period>p.cpuPercent/100+1e-8)reasons.push('cpu_unbounded');
 for(const [key,max] of [['memory.high',p.memoryHighMiB*2**20],['memory.max',p.memoryMaxMiB*2**20],['pids.max',p.tasksMax]]){const n=Number(String(actual[key]).trim());if(!Number.isFinite(n)||n<=0||n>max)reasons.push(key+'_unbounded');}
 if(String(actual['memory.swap.max']).trim()!=='0')reasons.push('swap_enabled');
 return {ok:!reasons.length,reasons};
}
function io(text,device){
 if(!/^\d+:\d+$/.test(device))throw Error('io_device_unapproved');
 const rows=String(text).trim().split('\n').filter(l=>l.startsWith(device+' '));if(rows.length!==1)throw Error('io_device_missing');
 const row=Object.fromEntries(rows[0].split(/\s+/).slice(1).map(v=>v.split('=')));
 for(const [key,max] of [['rbps',policy.io.readBytesPerSecond],['wbps',policy.io.writeBytesPerSecond],['riops',policy.io.readIops],['wiops',policy.io.writeIops]])if(!/^\d+$/.test(row[key]||'')||Number(row[key])<=0||Number(row[key])>max)throw Error('io_unbounded');
 return true;
}
function read(group){const root='/sys/fs/cgroup'+group;return {path:group,...Object.fromEntries(['cpu.max','memory.high','memory.max','memory.swap.max','pids.max','io.max'].map(k=>[k,fs.readFileSync(root+'/'+k,'utf8').trim()]))};}
function self(name,device){
 if(process.platform!=='linux'||!policy.units[name]||name==='laplatamonitor-pilot.slice')throw Error('linux_unit_required');
 const own=fs.readFileSync('/proc/self/cgroup','utf8').split('\n').find(v=>v.startsWith('0::'))?.slice(3);
 if(own!=='/laplatamonitor.slice/laplatamonitor-pilot.slice/'+name)throw Error('wrong_own_cgroup');
 const slice=read('/laplatamonitor.slice/laplatamonitor-pilot.slice');io(slice['io.max'],device);
 for(const unit of ['laplatamonitor-pilot.slice',name,'systemd-journald@la-plata-it-monitor-pilot.service'])if(!compare(unit,unit==='laplatamonitor-pilot.slice'?slice:read('/laplatamonitor.slice/laplatamonitor-pilot.slice/'+unit)).ok)throw Error('kernel_limits_invalid');
 return true;
}
module.exports={compare,io,self};
// Verificador de SOLO LECTURA. No instala, inicia, habilita ni modifica unidades.
const fs=require('node:fs'),path=require('node:path'),{spawnSync}=require('node:child_process');
const policy=JSON.parse(fs.readFileSync(path.join(__dirname,'resource-policy.json')));
function positive(value){return /^\d+$/.test(String(value))&&Number(value)>0?Number(value):null;}
function compare(unit,actual){
 const p=policy.units[unit];if(!p)throw Error('Unidad no autorizada');const errors=[];
 if(!actual)return {unit,valid:false,errors:['cgroup_missing']};
 const expectedGroup='/laplatamonitor.slice'+(unit==='laplatamonitor.slice'?'':'/'+unit);if(actual['cgroup.path']!==expectedGroup)errors.push('wrong_slice_or_unit');
 const cpu=String(actual['cpu.max']||'').trim().split(/\s+/),quota=positive(cpu[0]),period=positive(cpu[1]);
 if(cpu.length!==2||!quota||!period||quota/period>p.cpuPercent/100+0.000001)errors.push('cpu_unbounded_or_excess');
 for(const [key,limit] of [['memory.high',p.memoryHighMiB*1024**2],['memory.max',p.memoryMaxMiB*1024**2],['pids.max',p.tasksMax]]){const value=positive(String(actual[key]).trim());if(!value||value>limit)errors.push(key+'_unbounded_or_excess');}
 if(String(actual['memory.swap.max']).trim()!=='0')errors.push('swap_not_disabled');
 return {unit,valid:errors.length===0,errors};
}
function inspect(snapshot){if(!snapshot||typeof snapshot!=='object')throw Error('Snapshot inválido');return {limits: Object.keys(policy.units).map(unit=>compare(unit,snapshot[unit])),installationApproved:false,ipFilterEnforced:'requires_kernel_evidence',ioLimitsEnforced:'requires_device_mapping_and_io_max',postgresqlCovered:false,pendingGates:policy.unresolvedGates};}
function collect(){
 if(process.platform!=='linux')throw Error('Lectura cgroups requiere Linux');const snapshot={};
 for(const unit of Object.keys(policy.units)){
  const r=spawnSync('/usr/bin/systemctl',['show','--property=ControlGroup','--value',unit],{encoding:'utf8',timeout:5000,env:{PATH:'/usr/bin:/bin',LANG:'C.UTF-8'}});
  const relative=(r.stdout||'').trim();if(r.error||r.status!==0||!relative.startsWith('/')||relative==='/'||relative.split('/').includes('..')){snapshot[unit]=null;continue;}
  const root='/sys/fs/cgroup'+relative;snapshot[unit]={'cgroup.path':relative};for(const file of ['cpu.max','memory.high','memory.max','memory.swap.max','pids.max','io.max']){try{snapshot[unit][file]=fs.readFileSync(path.join(root,file),'utf8').trim();}catch{snapshot[unit][file]=null;}}
 }
 return snapshot;
}
function self(unit='la-plata-it-monitor.service'){
 if(process.platform!=='linux')throw Error('Requiere cgroup propio Linux');
 const line=fs.readFileSync('/proc/self/cgroup','utf8').split('\n').find(v=>v.startsWith('0::'));
 const group=line?.slice(3);if(!['la-plata-it-monitor.service','la-plata-it-monitor-backup.service'].includes(unit)||group!=='/laplatamonitor.slice/'+unit)throw Error('Cgroup inesperado');
 const read=relative=>({'cgroup.path':relative,...Object.fromEntries(['cpu.max','memory.high','memory.max','memory.swap.max','pids.max'].map(file=>[file,fs.readFileSync('/sys/fs/cgroup'+relative+'/'+file,'utf8').trim()]))});
 const rows=[compare('laplatamonitor.slice',read('/laplatamonitor.slice')),compare(unit,read(group)),compare('systemd-journald@la-plata-it-monitor.service',read('/laplatamonitor.slice/systemd-journald@la-plata-it-monitor.service'))];
 if(rows.some(r=>!r.valid))throw Error('Límites de kernel ausentes o excesivos');
 return {kernelCpuMemoryPidsVerified:true,installationApproved:false,networkStoragePostgresqlApprovalRequired:true};
}
function main(args){const [action='proposal',...rest]=args;
 if(['self','self-backup'].includes(action)&&!rest.length){console.log(JSON.stringify(self(action==='self'?'la-plata-it-monitor.service':'la-plata-it-monitor-backup.service')));return;}
 if(action==='proposal'&&!rest.length){console.log(JSON.stringify(policy));return;}
 let snapshot;if(action==='live'&&!rest.length)snapshot=collect();else if(action==='snapshot'&&rest.length===1)snapshot=JSON.parse(fs.readFileSync(rest[0]));else throw Error('Acción no admitida');
 const result=inspect(snapshot);console.log(JSON.stringify(result));if(result.limits.some(r=>!r.valid))process.exitCode=2;
}
module.exports={compare,inspect,collect,self,main};if(require.main===module){try{main(process.argv.slice(2));}catch{console.error('No se verificaron límites efectivos; instalación no aprobada.');process.exitCode=1;}}

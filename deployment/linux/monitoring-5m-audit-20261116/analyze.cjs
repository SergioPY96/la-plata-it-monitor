const fs=require('node:fs'),path=require('node:path'),assert=require('node:assert/strict');
const dir=__dirname,x=JSON.parse(fs.readFileSync(path.join(dir,'EVIDENCIA.json'))),sup=JSON.parse(fs.readFileSync(path.join(dir,'SUPLEMENTO.json'))),queues=JSON.parse(fs.readFileSync(path.join(dir,'COLA.json')));
const inv=x.snapshot.filter(r=>r.kind==='inventory'),enabled=inv.filter(r=>r.type==='dvr'&&r.lifecycle==='active'&&r.device_enabled&&r.branch_enabled&&r.method==='isapi'),a=x.windows.before24,b=x.windows.first24,c=x.windows.latest24;
const pairs=a.cohorts.filter(r=>r.cache==='all').map(before=>({before,after:b.cohorts.find(r=>r.device===before.device&&r.cache==='all')})).filter(r=>r.after);
const avg=arr=>arr.reduce((s,x)=>s+x,0)/arr.length;
const paired={devices:pairs.length,before_ops:avg(pairs.map(r=>r.before.attempts/r.before.n)),after_ops:avg(pairs.map(r=>r.after.attempts/r.after.n)),before_mean_ms:avg(pairs.map(r=>r.before.avg_ms)),after_mean_ms:avg(pairs.map(r=>r.after.avg_ms)),before_avg_per_device_p95:avg(pairs.map(r=>r.before.p95_ms)),after_avg_per_device_p95:avg(pairs.map(r=>r.after.p95_ms))};paired.saving=1-paired.after_ops/paired.before_ops;
const observations=Object.fromEntries(Object.entries(c.summary).map(([k,v])=>[k,{...v,logical_per_check:['automatic_clock','automatic_tcp','automatic_icmp'].includes(k)?null:v.n?v.attempts/v.n:0,error_rate:(v.status.error||0)/v.n}]));
const others=inv.filter(r=>r.type!=='dvr'&&r.lifecycle==='active'&&r.device_enabled&&r.branch_enabled&&r.interval).reduce((s,r)=>s+3600/r.interval,0),rec=enabled.filter(r=>r.recording_enabled),recPerHour=rec.reduce((s,r)=>s+3600/r.recording_interval,0);
const forecasts=[];
for(const [name,n,diag] of [['current63',enabled.length,enabled.reduce((s,r)=>s+3600/r.interval,0)],['65_current_intervals',65,enabled.reduce((s,r)=>s+3600/r.interval,0)+(65-enabled.length)*4],['65_pilot01_05',65,enabled.reduce((s,r)=>s+3600/r.interval,0)+(65-enabled.length)*4+5*8],['65_all5m',65,65*12],['65_all5m_recordings65',65,65*12]]){
 const recordings=name.endsWith('recordings65')?65:recPerHour,clock=n*12;
 const means={general:c.summary.automatic_isapi.avg_ms/1000,clock:c.summary.automatic_clock.avg_ms/1000,recordings:c.summary.automatic_recordings.avg_ms/1000,tcp:c.summary.automatic_tcp.avg_ms/1000};
 const p95={general:c.summary.automatic_isapi.p95_ms/1000,clock:c.summary.automatic_clock.p95_ms/1000,recordings:c.summary.automatic_recordings.p95_ms/1000,tcp:c.summary.automatic_tcp.p95_ms/1000};
 // Current observed shape: two fresh logical operations per healthy general check;
 // once per hour, identity + modern compatibility + logSearch add three operations.
 const generalLogical=diag*2+n*3;
 const recLogicalPerJob=c.summary.automatic_recordings.attempts/c.summary.automatic_recordings.n;
 const slot=values=>diag*values.general+clock*values.clock+recordings*values.recordings+others*values.tcp;
 const conservative=Object.fromEntries(Object.entries(p95).map(([k,v])=>[k,(v+.2)*1.5]));
 forecasts.push({name,dvrs:n,jobsPerHour:{general:diag,clock,recordings,other:others,total:diag+clock+recordings+others},
  logicalIsapiPerHour:generalLogical+clock+recordings*recLogicalPerJob,generalLogicalPerHour:generalLogical,
  slotUtilizationMean:slot(means)/7200,slotUtilizationConservative:slot(conservative)/7200,dispatchUtilization:(diag+clock+recordings+others)/3600,
  recordingLaneConservative:recordings*conservative.recordings/3600,
  estimatedRowBytesPerDay:24*(diag*Number(sup.rows.find(r=>r.kind==='storage_per_check'&&r.type==='automatic_isapi').avg_row_bytes)+clock*Number(sup.rows.find(r=>r.kind==='storage_per_check'&&r.type==='automatic_clock').avg_row_bytes)+recordings*Number(sup.rows.find(r=>r.kind==='storage_per_check'&&r.type==='automatic_recordings').avg_row_bytes))});
}
const cpuSeconds=Number(x.units['.service'].CPUUsageNSec)/1e9,boot=Date.parse('2026-11-14T13:41:34Z'),elapsed=(Date.parse(x.captured_at)-boot)/1000;
const result={captured_at:x.captured_at,paired,observations,forecasts,
  cpu:{lifetimeSeconds:cpuSeconds,elapsedSeconds:elapsed,meanFractionOfOneCore:cpuSeconds/elapsed,tenSecondFractionOfOneCore:sup.cpu_one_core_fraction,quotaFractionOfOneCore:.25},
  inventory:{registered:inv.filter(r=>r.type==='dvr').length,enabled:enabled.length,fast:enabled.filter(r=>r.interval===300).map(r=>r.branch),pending:Array.from({length:65},(_,i)=>i+1).filter(n=>!inv.some(r=>r.type==='dvr'&&r.branch===n))},
  queue:{samples:queues.length,maximumPending:Math.max(...queues.map(r=>r.general_due+r.clock_due+r.recording_due)),maxExpiredLeases:Math.max(...queues.map(r=>r.expired)),maxClockLateness:Math.max(...queues.map(r=>r.clock_lateness_s))},
  safetyExplanation:'identity_hit marks cache selection; three latest failed requests deliberately remove identity/authenticated evidence. Zero successful authenticated responses have an out-of-TTL identity.'};
assert.equal(result.inventory.enabled,63);assert.equal(result.queue.maxExpiredLeases,0);assert.equal(sup.rows.find(r=>r.kind==='cache_group'&&r.warm==='true').successful_invalid_identity_age,0);
fs.writeFileSync(path.join(dir,'CALCULOS.json'),JSON.stringify(result,null,2)+'\n');
const cols=['window','branch','device','cache','n','attempts','ops_per_check','avg_ms','p95_ms','errors','timeouts'];
const csv=[cols.join(',')];for(const [window,v]of Object.entries(x.windows))for(const r of v.cohorts)csv.push([window,r.branch,r.device,r.cache,r.n,r.attempts,(r.attempts/r.n).toFixed(6),r.avg_ms,r.p95_ms,r.status.error||0,r.timeouts].join(','));fs.writeFileSync(path.join(dir,'COHORTES.csv'),csv.join('\n')+'\n');
const lines=['# Inventario observado, 16/11/2026','',`Captura UTC: ${x.captured_at}. Consulta de solo lectura. General = conectividad ISAPI, señal y HDD; reloj independiente a 5 minutos.`, '', '| Sucursal | ID DVR | Habilitado efectivo | General (min) | Comprobaciones/24 h | Media / p95 (ms) | Errores / timeouts | Grabaciones |','| --- | --- | --- | --- | --- | --- | --- | --- |'];
for(let n=1;n<=65;n++){
 const devices=inv.filter(r=>r.type==='dvr'&&r.branch===n);if(!devices.length){lines.push(`| ${String(n).padStart(2,'0')} | — | Sin DVR registrado | — | — | — | — | Disponibilidad no comprobada |`);continue;}
 for(const d of devices){const r=c.cohorts.find(r=>r.device===d.device&&r.cache==='all');lines.push(`| ${String(n).padStart(2,'0')} | ${d.device} | ${enabled.includes(d)?'Sí':'No'} | ${d.interval/60} | ${r?.n??0} | ${r?Math.round(r.avg_ms)+' / '+Math.round(r.p95_ms):'—'} | ${r?.status.error||0} / ${r?.timeouts||0} | ${d.recording_enabled?d.recording_interval/60+' min':'No habilitadas'} |`);}
}
lines.push('','La computadora TCP de la sucursal 65 conserva su intervalo de 15 minutos. No se registraron ni habilitaron dispositivos durante la auditoría.');fs.writeFileSync(path.join(dir,'INVENTARIO.md'),lines.join('\n')+'\n');
console.log(JSON.stringify(result));

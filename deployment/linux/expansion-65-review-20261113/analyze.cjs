const fs=require('node:fs'),path=require('node:path'),assert=require('node:assert/strict');
const {pathToFileURL}=require('node:url');
const dir=__dirname,root=path.resolve(dir,'../../..');
(async()=>{
 const r=JSON.parse(fs.readFileSync(path.join(dir,'EVIDENCIA.json'))),branches=r.rows.filter(x=>x.kind==='branch'),devices=r.rows.filter(x=>x.kind==='device');
 assert.equal(branches.length,65);assert.equal(new Set(branches.map(x=>x.number)).size,65);
 const active=devices.filter(x=>x.lifecycle==='active'&&x.device_enabled&&x.branch_enabled&&x.general_seconds);
 const missing=branches.filter(x=>x.registered===0);
 const other=r.rows.filter(x=>x.kind==='other_scheduling').reduce((a,v)=>a+v.n*3600/v.seconds,0);
 const observations=r.rows.filter(x=>x.kind==='load_24h').map(x=>({check_type:x.type,p95_ms:x.p95_ms}));
 // Pure calculation from the existing local candidate. No service/database calls.
 const {intervalCapacity}=await import(pathToFileURL(path.join(root,'backend/src/monitoring/global-interval.js')));
 const conservative=[900,600,300].map(interval=>({interval,...intervalCapacity(interval,observations,other)}));
 const duration=conservative[0].duration_seconds;
 const currentGeneral=active.reduce((a,v)=>a+3600/v.general_seconds,0),currentClock=active.length*12;
 const currentRecordings=active.filter(x=>x.recordings_enabled).reduce((a,v)=>a+3600/v.recording_seconds,0);
 const pilot=active.filter(x=>x.branch>=1&&x.branch<=5).reduce((a,v)=>a+12-3600/v.general_seconds,0);
 const additional=missing.length; // One hypothetical DVR per missing branch, not an inventory fact.
 const scenario=(name,general,clock,recordings)=>{
  const slots=general*duration.automatic_isapi+clock*duration.automatic_clock+recordings*duration.automatic_recordings+other*3.3;
  return {name,general_per_hour:general,clock_per_hour:clock,recordings_per_hour:recordings,other_per_hour:other,
   total_per_hour:general+clock+recordings+other,estimated_slot_seconds:slots,estimated_slot_percent:100*slots/7200,
   dispatch_percent:100*(general+clock+recordings+other)/3600};};
 const scenarios=[scenario('actual',currentGeneral,currentClock,currentRecordings),
  scenario('piloto_01_05',currentGeneral+pilot,currentClock,currentRecordings),
  scenario('65_dvr_nuevos_a_15min',currentGeneral+additional*4,currentClock+additional*12,currentRecordings),
  scenario('65_dvr_y_piloto_01_05',currentGeneral+additional*4+pilot,currentClock+additional*12,currentRecordings),
  scenario('65_dvr_general_5min',65*12,65*12,currentRecordings),
  scenario('estres_65_general_5min_y_65_grabaciones_horarias',65*12,65*12,65)];
 const out={captured_at:r.captured_at,registeredBranches:branches.filter(x=>x.registered>0).map(x=>x.number),
  missingBranches:missing.map(x=>x.number),registeredDvrs:devices.length,enabledDvrs:active.length,
  currentIntervals:active.reduce((a,v)=>(a[v.general_seconds]=(a[v.general_seconds]||0)+1,a),{}),
  observations,conservative65:conservative,scenarios,authorizationGranted:false,nativeLoadTestPerformed:false,
  caveat:'24h p95 mostly predates cache deployment; recording sample covers only DVR 08 and 65; these are estimates, not authorization.'};
 fs.writeFileSync(path.join(dir,'CAPACIDAD.json'),JSON.stringify(out,null,2)+'\n');
 const date=new Intl.DateTimeFormat('es-PY',{timeZone:'America/Asuncion',dateStyle:'short',timeStyle:'medium',hourCycle:'h23'});
 const format=x=>x?date.format(new Date(x)):'Sin comprobar';
 const safe=x=>String(x??'').replaceAll('|','/').replaceAll('\n',' ');
 const csv=x=>{let v=String(x??'');if(/^[=+@-]/.test(v))v="'"+v;return '"'+v.replaceAll('"','""')+'"';};
 const rows=[],md=['# Inventario DVR por sucursal','',`Fotografía: ${format(r.captured_at)} · Paraguay. Consulta de PostgreSQL; no se probaron equipos nuevos.`,
  '',`**${devices.length} DVR registrados en ${branches.filter(x=>x.registered>0).length} sucursales; ${missing.length} sucursales sin DVR registrado.**`,
  '', 'Habilitado indica configuración; la última observación está fechada y no es un estado en vivo. Una sucursal sin DVR registrado no se considera desconectada.',
  '', '| Suc. | DVR ID | Modelo | IP registrada / propuesta | General | Monitoreo configurado | Último diagnóstico guardado | Fecha · Paraguay |',
  '| --- | --- | --- | --- | --- | --- | --- | --- |'];
 for(const branch of branches){const found=devices.filter(x=>x.branch===branch.number);
  for(const d of found.length?found:[null]){
   const number=String(branch.number).padStart(2,'0'),enabled=!!d&&d.lifecycle==='active'&&d.device_enabled&&d.branch_enabled&&!!d.general_seconds;
   const row={sucursal:number,nombre_sucursal:branch.name,dvr_id:d?.id??'',nombre_dvr:d?.name??'',modelo:d?.model??'',ip:d?.ip??branch.proposed_ip,
    origen_ip:d?'Registrada':'Propuesta, sin verificar',estado_inventario:d?'Registrado':'Sin DVR registrado',
    ciclo_vida:d?.lifecycle??'',monitoreo_configurado:d?(enabled?'Habilitado':'Deshabilitado/incompleto'):'No aplica',
    intervalo_general_segundos:d?.general_seconds??'',intervalo_reloj_segundos:enabled?300:'',
    grabaciones_habilitadas:d?.recordings_enabled??false,intervalo_grabaciones_segundos:d?.recording_seconds??'',
    credenciales_configuradas:d?.configured_credentials??'',destino_gestionado:d?.target_state??'',
    ultimo_resultado:d?.last_check_status??'',ultima_comprobacion_utc:d?.last_check_at??''};rows.push(row);
   md.push('| '+[number,d?.id??'—',d?.model??'Pendiente de registrar',d?d.ip:branch.proposed_ip+' (propuesta)',
    d?.general_seconds?d.general_seconds/60+' min':'—',d?(enabled?'Habilitado':d.lifecycle+' / deshabilitado'):'No aplica',
    d?.last_check_status??'Sin comprobar',d?format(d.last_check_at):'—'].map(safe).join(' | ')+' |');
  }
 }
 const headers=Object.keys(rows[0]);fs.writeFileSync(path.join(dir,'INVENTARIO.csv'),'\uFEFF'+[headers.map(csv).join(','),...rows.map(x=>headers.map(h=>csv(x[h])).join(','))].join('\r\n')+'\r\n');
 fs.writeFileSync(path.join(dir,'INVENTARIO.md'),md.join('\n')+'\n');
 console.log(JSON.stringify({registered:out.registeredDvrs,missing:out.missingBranches,intervals:out.currentIntervals,scenarios,conservative:conservative.map(x=>({interval:x.interval,slotPercent:100*x.slot_utilization,recordingPercent:100*x.recording_utilization,estimateOnly:true}))}));
})().catch(error=>{console.error(error.message);process.exitCode=1;});

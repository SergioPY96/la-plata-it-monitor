// Development presentation only. Reads saved observations; never diagnoses or writes.
export const signalEvidenceLabels={confirmed:'Pérdida de señal confirmada',pending:'Incidencia abierta · Verificación pendiente'};
const id=v=>/^[1-9]\d*$/.test(String(v));
export function classifySignalIncident(incident,entry,{now=()=>performance.now()}={}){
 const pending=(reason,observedAt=null)=>({group:'pending',label:signalEvidenceLabels.pending,reason,observedAt,checkId:entry?.data?.diagnostic?.observation?.id||null});
 if(!entry)return pending('Sin consulta de evidencia reciente');
 const data=entry.data;
 if(String(data?.device?.id)!==String(incident.device_id))return pending('La evidencia no corresponde al equipo');
 const camera=data.cameras?.find(c=>String(c.id)===String(incident.channel_id)&&Number(c.number)===Number(incident.channel_number)),s=camera?.signal;
 if(!s)return pending('El canal no tiene evidencia guardada suficiente');
 if(entry.jobFailed)return pending('El último intento no completó la comprobación de señal',s.observed_at);
 const unavailable={never_checked:'Sin comprobaciones guardadas',incomplete:'Comprobación incompleta',configuration_changed:'Configuración actual sin verificar',device_inactive:'Equipo inactivo',interrupted:'Comprobación interrumpida'};
 if(unavailable[s.reason])return pending(unavailable[s.reason],s.observed_at);
 const interval=Number(data.camera_monitoring?.signal_interval_seconds),stamp=Date.parse(s.observed_at),generated=Date.parse(data.generated_at);
 const elapsed=Math.max(0,now()-entry.receivedAt)/1000,age=(generated-stamp)/1000+elapsed;
 if(!Number.isFinite(interval)||interval<1||!Number.isFinite(age)||age<0)return pending('Fecha o intervalo de evidencia no verificable',s.observed_at);
 if(age>Math.max(120,interval*2+30)||s.reason==='stale')return pending('Evidencia antigua; falta una comprobación reciente',s.observed_at);
 if(entry.active!==true)return pending('Monitoreo no activo; se conserva la incidencia',s.observed_at);
 if(s.source!=='automatic')return pending('Lectura no automática; falta confirmación automática',s.observed_at);
 if(s.state==='no_video'&&s.reason==='signal_evidence')return {group:'confirmed',label:signalEvidenceLabels.confirmed,reason:'El DVR declara pérdida de señal',observedAt:s.observed_at,checkId:s.check_id||null};
 if(s.state==='signal_present'&&s.reason==='signal_evidence')return pending('Señal presente; recuperación pendiente de confirmación',s.observed_at);
 const reasons={never_checked:'Sin comprobaciones guardadas',incomplete:'Comprobación incompleta',configuration_changed:'Configuración actual sin verificar',device_inactive:'Equipo inactivo',interrupted:'Comprobación interrumpida',timeout:'Tiempo de espera agotado; señal no verificable',no_connection:'Sin comunicación suficiente para verificar la señal',authentication:'Autenticación no verificable',unsupported:'Función de señal no compatible',channel_disabled:'Canal deshabilitado; recuperación no demostrada'};
 if(reasons[s.reason])return pending(reasons[s.reason],s.observed_at);
 const resolution=s.legacy_metadata?.res_desc;
 return pending(resolution==='PAL'?'PAL es configuración; no confirma señal':resolution?'Resolución configurada; señal no verificable':'El DVR no informa evidencia suficiente de señal',s.observed_at);
}
export function createSignalEvidenceReader({now=()=>performance.now()}={}){
 let cache=new Map();
 return {clear(){cache=new Map();},async read(call,incidents,current=()=>true){
  const ids=[...new Set(incidents.filter(i=>i.problem_type==='signal'&&['open','acknowledged'].includes(i.status)&&i.origin==='automatic'&&!['replaced','retired','inactive'].includes(i.lifecycle_status)).map(i=>String(i.device_id)))];
  if(ids.some(v=>!id(v)))throw Error('Invalid signal device');
  if(!ids.length){if(current())cache=new Map();return new Map();}
  // One existing bulk stored-inventory GET detects changed parent checks.
  const bulk=await call('/inventory/dvr-overview?limit=65&offset=0');if(!current())return null;
  if(bulk?.read_only!==true||bulk.network_requests!==0||!Array.isArray(bulk.branches)||!Number.isInteger(bulk.total)||bulk.total!==bulk.branches.length||bulk.total>65)throw Error('Incomplete signal inventory');
  const devices=new Map();for(const b of bulk.branches){if(!Array.isArray(b.devices))throw Error('Invalid signal inventory');for(const d of b.devices){if(!id(d.id)||devices.has(String(d.id)))throw Error('Duplicate signal device');devices.set(String(d.id),d);}}
  const result=new Map(),work=[];
  for(const deviceId of ids){const d=devices.get(deviceId);if(!d?.observation||!d.monitoring)throw Error('Signal device missing');
   const key=JSON.stringify([d.observation.check_id,d.observation.checked_at,d.observation.status,d.observation.configuration_matches,d.observation.source,d.observation.job_failed,d.observation.job_failed?d.observation.last_attempt_at:null,d.lifecycle_status,d.monitoring.enabled,d.monitoring.effective,d.monitoring.interval_seconds,d.monitoring.method]);
   const previous=cache.get(deviceId);
   if(previous?.key===key){result.set(deviceId,previous);continue;}
   work.push({deviceId,key,active:d.lifecycle_status==='active'&&d.monitoring.effective===true,jobFailed:d.observation.job_failed===true});
  }
  let index=0;const failures=[];
  await Promise.all(Array.from({length:Math.min(2,work.length)},async()=>{while(current()&&index<work.length){const item=work[index++];try{
   const data=await call('/devices/'+item.deviceId+'/diagnostic-overview');if(!current())return;
   if(data?.read_only!==true||data.network_requests!==0||String(data.device?.id)!==item.deviceId||!Array.isArray(data.cameras)||!Number.isFinite(Date.parse(data.generated_at)))throw Error('Invalid saved camera evidence');
   const numbers=new Set(),channels=new Set();for(const c of data.cameras){if(!id(c.id)||!Number.isInteger(c.number)||c.number<1||numbers.has(c.number)||channels.has(String(c.id))||!c.signal)throw Error('Invalid saved channel');numbers.add(c.number);channels.add(String(c.id));}
   result.set(item.deviceId,{...item,data,receivedAt:now()});
  }catch(error){failures.push(error);}}}));
  if(!current())return null;if(failures.length)throw failures[0];
  cache=result;return new Map(result);
 }};
}

import {formatRecordingDate} from './recordings-presentation.js';
const latest=new WeakMap();
function formatWallClock(wall,fallback){const m=/^(\d{4})-(\d{2})-(\d{2})T(\d{2}:\d{2}:\d{2})$/.exec(wall||'');return m?m[3]+'/'+m[2]+'/'+m[1]+' '+m[4]:formatRecordingDate(fallback);}
export function clockDifference(value){
 if(typeof value!=='number'||!Number.isFinite(value))return 'No verificable';
 if(value===0)return '0 h 00 min';
 const absolute=Math.abs(value),direction=value>0?'adelantado':'atrasado';
 if(absolute<60)return 'Menos de 1 min · '+direction;
 const minutes=Math.round(absolute/60),hours=Math.floor(minutes/60),remainder=minutes%60;
 const approximate=Math.abs(absolute-minutes*60)>0.000001;
 return (approximate?'≈ ':'')+hours+' h '+String(remainder).padStart(2,'0')+' min · '+direction;
}

const reasons={measurement_boundary:'Lectura cerca del umbral o de medianoche; se requiere una medici\u00f3n concluyente',server_not_synchronized:'Referencia NTP del servidor no sincronizada',reference_unavailable:'Referencia del servidor no disponible',authentication:'Autenticación rechazada',authentication_cooldown:'Pausa tras un rechazo de autenticación',unsupported:'Modelo o consulta no compatible',invalid_time:'Hora o zona horaria no interpretable',measurement_unreliable:'Medición afectada por latencia o cambio del reloj',monitoring_disabled:'Monitoreo deshabilitado o pausado',configuration_changed:'Cambió el destino registrado',stale_or_never_checked:'Sin comprobación reciente',configuration:'Revise el destino y las credenciales autorizadas',no_connection:'Sin conexión con el DVR',timeout:'El DVR no respondió a tiempo',tls:'Certificado del DVR no válido',backend_unavailable:'No se pudo actualizar el estado desde el servidor',interrupted:'Comprobación interrumpida'};
export function renderClockWarning(document){
 const node=document.getElementById('recordings-clock-warning');if(!node)return;const row=(latest.get(document)||[]).find(r=>String(r.device_id)===node.dataset.deviceId),confirmed=['warning','critical'].includes(row?.confirmed_level),zone=row?.zone?.informational!==true&&row?.zone?.confirmed_level==='critical';
 node.hidden=!confirmed&&!zone;node.dataset.error=String(confirmed||zone);const parts=[];
 if(confirmed)parts.push('Posible afectaci\u00f3n de grabaciones por fecha/hora incorrecta. Desfase del reloj visible confirmado: '+clockDifference(row.confirmed_observation?.difference_seconds)+' · '+formatRecordingDate(row.confirmed_observation?.checked_at)+'.');
 if(zone)parts.push('Zona horaria incorrecta: configurada '+(row.zone.confirmed_observation?.configured_zone||row.zone.configured||'No verificable')+'; esperada '+row.zone.expected+'. La zona puede afectar la interpretación de grabaciones.');
 if((confirmed&&row.state!=='verified')||(zone&&row.zone.state!=='verified'))parts.push('Estado actual: No verificable; se conserva la última confirmación.');node.textContent=parts.join(' ');

}
export function updateClockViews(document,rows=[]){
 latest.set(document,Array.isArray(rows)?rows:[]);renderClockWarning(document);const list=document.getElementById('clock-monitor-list');if(!list)return;list.replaceChildren();
 for(const r of latest.get(document).slice(0,200)){
  const tr=document.createElement('tr');tr.dataset.clockDevice=String(r.device_id);const cell=text=>{const td=document.createElement('td');td.textContent=text;tr.append(td);return td;};
  cell(String(r.branch_number).padStart(2,'0'));cell(r.device_name+' · '+(r.ip_address||'IP sin registrar'));const detected=cell('Reloj local: '+formatWallClock(r.clock_wall_time,r.dvr_time));const reference=document.createElement('small');reference.textContent='Referencia: '+formatWallClock(r.reference_wall_time,r.server_time)+' · Paraguay';detected.append(reference);if(r.dvr_reported_time){const details=document.createElement('details'),summary=document.createElement('summary'),raw=document.createElement('small');summary.textContent='Hora original y zona';raw.textContent='Reportada: '+r.dvr_reported_time+(r.time_zone?' · '+r.time_zone:'');details.append(summary,raw);detected.append(details);}cell(clockDifference(r.difference_seconds));
  const state=cell(''),badge=document.createElement('span');badge.className='recording-state clock-state';badge.dataset.level=r.state!=='verified'?'unverifiable':r.confirmed_level==='normal'&&r.observed_level!=='normal'?'pending':r.confirmed_level;badge.dataset.tone=r.state!=='verified'?'unverified':r.confirmed_level==='normal'?'confirmed':'neutral';badge.textContent=r.state==='verified'?r.label:'No verificable';state.append(badge);if(r.state==='verified'&&r.alert_reason){const impact=document.createElement('small');impact.textContent='Posible afectaci\u00f3n de grabaciones por fecha/hora incorrecta';state.append(impact);const reason=document.createElement('small');reason.textContent=r.alert_reason==='incorrect_date'?'Fecha incorrecta en Paraguay':'Desfase mayor a 15 minutos';state.append(reason);}
  if(r.state!=='verified'){const small=document.createElement('small');small.textContent=reasons[r.reason]||'No hay una medición válida';state.append(small);}
  const zoneCell=cell(''),z=r.zone||{},zoneBadge=document.createElement('span');zoneBadge.className='recording-state clock-state';zoneBadge.dataset.level=z.state!=='verified'?'unverifiable':z.confirmed_level==='critical'?'critical':z.observed_level==='critical'?'pending':'normal';zoneBadge.textContent=z.label||'No verificable';zoneCell.append(zoneBadge);const offsets=document.createElement('small');offsets.textContent='Configurada: '+(z.configured||'No verificable')+' · Esperada: '+(z.expected||'UTC-03:00');zoneCell.append(offsets);
  cell(formatRecordingDate(r.checked_at));list.append(tr);
 }
 if(!list.children.length){const tr=document.createElement('tr'),td=document.createElement('td');td.colSpan=7;td.textContent='No verificable · sin comprobaciones horarias disponibles.';tr.append(td);list.append(tr);}
 const references=rows.filter(r=>r.server_reference?.checked_at).sort((a,b)=>Date.parse(b.server_reference.checked_at)-Date.parse(a.server_reference.checked_at));const ref=references[0]?.server_reference;
 const node=document.getElementById('clock-reference-status');if(node)node.textContent=ref?'Referencia Ubuntu: '+(ref.synchronized?'sincronizada por NTP':'No verificable · NTP no confirmado')+' · comprobada '+formatRecordingDate(ref.checked_at)+'.':'Referencia Ubuntu: No verificable · sin comprobaciones.';
}
export function markClockStale(document){updateClockViews(document,(latest.get(document)||[]).map(r=>({...r,state:'unverifiable',label:'No verificable',reason:'backend_unavailable',difference_seconds:null,zone:{...r.zone,state:'unverifiable',label:'No verificable'}})));const ref=document.getElementById('clock-reference-status');if(ref)ref.textContent='Referencia Ubuntu: No verificable · no se pudo actualizar desde el servidor.';}
// Render known stored clock observations without rewriting incident history.
export function clockIncidentDescription(incident){
 const original=incident.description||incident.title;
 if(incident.problem_type!=='clock'||typeof original!=='string')return original;
 const m=/^(.*?)Hora DVR: ([^;]+); hora servidor: ([^;]+); diferencia DVR [\u2212-] servidor: (-?\d+(?:\.\d+)?) s; comprobaci\u00f3n: (\S+)\.$/.exec(original);
 if(!m)return original;
 const difference=Number(m[4]),a=Date.parse(m[2]),b=Date.parse(m[3]);
 if(!Number.isFinite(a)||!Number.isFinite(b)||Math.abs((a-b)/1000-difference)>0.001)return original;
 return m[1]+'Hora DVR: '+formatRecordingDate(m[2])+' (Paraguay); hora servidor: '+formatRecordingDate(m[3])+' (Paraguay); diferencia DVR − servidor: '+clockDifference(difference)+'; comprobación: '+formatRecordingDate(m[5])+'.';
}

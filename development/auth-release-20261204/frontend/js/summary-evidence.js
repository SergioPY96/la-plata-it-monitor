import {categorizedIncidents} from './incident-cards.js';
import {classifySignalIncident} from './signal-evidence.js';

// Same saved-evidence classification as Alerts. Does not alter incident records.
export function summarizeSignalEvidence(rows,entries,{now=()=>performance.now()}={}){
 const incidents=categorizedIncidents(rows).find(g=>g.id==='signal').incidents,byId=new Map();
 for(const row of incidents)byId.set(String(row.id),classifySignalIncident(row,entries.get(String(row.device_id)),{now}));
 const confirmed=[...byId.values()].filter(p=>p.group==='confirmed').length;
 return {total:incidents.length,confirmed,pending:incidents.length-confirmed,byId};
}
export function initializeSummaryEvidence(document){
 const f=id=>document.getElementById(id);
 for(const [id,label]of [['active','Incidencias abiertas'],['branches','Sucursales con incidencias'],['signal','Cámaras · pérdida confirmada'],['hdd','HDD · incidencias abiertas'],['offline','DVR · incidencias de conexión']])f('alerts-count-'+id).closest('.overview-metric').querySelector('.metric-label>span').textContent=label;
 const card=f('alerts-count-signal').closest('.overview-metric'),pending=document.createElement('p');pending.id='home-signal-evidence';pending.className='overview-note';pending.setAttribute('aria-live','polite');card.append(pending);
 const note=document.createElement('p');note.id='home-data-context';note.className='help';note.textContent='Conexión al servidor, monitoreo habilitado y evidencia guardada son estados distintos. Última consulta no equivale a última comprobación del DVR. El seguimiento completo está en Alertas.';f('alerts-summary').before(note);
 for(const [id,label]of [['dashboard-count-monitored-devices','equipos con monitoreo configurado'],['dashboard-count-monitored','DVR con monitoreo configurado']]){const count=f(id);if(count?.parentElement.lastChild?.nodeType===3)count.parentElement.lastChild.textContent=' '+label;}
 const effective=document.createElement('span');effective.id='home-effective-monitoring';effective.textContent='Ejecución efectiva: sin consultar';document.querySelector('.coverage-context').append(effective);
 const last=document.createElement('p');last.id='home-last-observation';last.className='help';last.textContent='Última comprobación guardada: sin consultar';note.after(last);
 f('home-incidents-title').textContent='Últimas incidencias abiertas';
 return {clear(){pending.textContent='Pendientes: — · Sin consulta de evidencia';card.dataset.evidence='unknown';},render(model){pending.textContent=model.pending+' pendientes de verificación · '+model.total+' abiertas';card.dataset.evidence=model.confirmed?'confirmed':model.pending?'pending':'none';}};
}

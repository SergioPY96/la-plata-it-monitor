import {formatRecordingDate} from './recordings-presentation.js';
import {clockIncidentDescription} from './clock-presentation.js';
export const alertCategories=[
 {id:'time',title:'Fecha y horario',types:['clock','timezone'],hint:'Fecha, hora o zona horaria incorrecta',icon:'◷'},
 {id:'signal',title:'Cámaras sin señal',types:['signal'],hint:'Canales con pérdida de video confirmada',icon:'▣'},
 {id:'storage',title:'HDD y grabaciones',types:['hdd','recording'],hint:'Fallas confirmadas de almacenamiento o grabación',icon:'▤'},
 {id:'offline',title:'DVR fuera de línea',types:['connection'],hint:'DVR con pérdida de comunicación confirmada',icon:'⌁'}
];
export function categorizedIncidents(records){
 const unique=new Map();
 for(const row of records){if(!row||!/^\d+$/.test(String(row.id))||!['open','acknowledged'].includes(row.status)||row.origin!=='automatic'||['replaced','retired','inactive'].includes(row.lifecycle_status))continue;unique.set(String(row.id),row);}
 return alertCategories.map(category=>{
  const incidents=[...unique.values()].filter(row=>category.types.includes(row.problem_type)&&(category.id!=='offline'||['dvr','nvr'].includes(row.device_type))).sort((a,b)=>a.branch_number-b.branch_number||(Number(b.priority)||0)-(Number(a.priority)||0)||(a.channel_number||0)-(b.channel_number||0)||String(a.id).localeCompare(String(b.id)));
  return {...category,incidents,count:incidents.length,branches:new Set(incidents.map(i=>i.branch_number)).size};
 });
}
// Existing administrative GET only. Never infer incidents from raw checks.
export async function readActiveIncidents(call,current=()=>true){
 const unique=new Map(),pages=new Set(),started=performance.now();let offset=0;
 for(let page=0;page<100;page++){
  if(performance.now()-started>20000)throw Error('Active incident time limit');
  const data=await call('/incidents?status=active&origin=automatic&limit=100&offset='+offset);if(!current())return null;
  if(!Array.isArray(data.incidents)||!Number.isSafeInteger(data.total)||data.total<0||data.incidents.length>100||data.incidents.some(row=>!row||!/^\d+$/.test(String(row.id))))throw Error('Invalid incident page');
  const signature=data.incidents.map(i=>String(i.id)).join(',');
  if(data.incidents.length&&pages.has(signature)||!data.incidents.length&&offset<data.total)throw Error('Incomplete incident pagination');
  pages.add(signature);for(const row of data.incidents)unique.set(String(row.id),row);
  offset+=data.incidents.length;if(offset>=data.total){if(unique.size<data.total)throw Error('Incomplete incident pagination');return [...unique.values()];}
 }
 // Never publish a truncated list as a complete count. Keep the last good data.
 throw Error('Active incident safety limit');
}
export function initializeIncidentCards({document,onIncident,problemLabel,onCategory=()=>{},compact=false}){
 const find=id=>document.getElementById(id),root=find('incident-category-cards'),panel=find('incident-category-details');let groups=[],selected=null;
 const buttons=new Map();
 for(const category of alertCategories){
  const button=document.createElement('button');button.type='button';button.className='incident-category';button.dataset.alertCategory=category.id;button.setAttribute('aria-controls',compact?'alerts-active-workspace':'incident-category-details');button.setAttribute('aria-expanded','false');button.disabled=true;
  const icon=document.createElement('span');icon.className='incident-category-icon';icon.setAttribute('aria-hidden','true');icon.textContent=category.icon;
  const title=document.createElement('span');title.className='incident-category-title';title.textContent=category.title;
  const count=document.createElement('strong');count.className='incident-category-count';count.textContent='—';
  const branches=document.createElement('span');branches.className='incident-category-branches';branches.textContent='Sin consultar';
  const hint=document.createElement('small');hint.textContent=category.hint;button.append(icon,title,count,branches,hint);root.append(button);buttons.set(category.id,button);
 }
 function renderDetails(){
  if(compact){panel.hidden=true;return;}
  const group=groups.find(g=>g.id===selected);panel.hidden=!group;if(!group)return;
  find('incident-category-title').textContent=group.title;find('incident-category-total').textContent=group.count+' incidencia'+(group.count===1?'':'s')+' activa'+(group.count===1?'':'s')+' · '+group.branches+' sucursal'+(group.branches===1?'':'es');
  const container=find('incident-category-groups');container.replaceChildren();
  if(!group.count){const empty=document.createElement('p');empty.className='help';empty.textContent='Sin incidencias activas en esta categoría.';container.append(empty);}
  const branches=new Map();for(const row of group.incidents){if(!branches.has(row.branch_number))branches.set(row.branch_number,[]);branches.get(row.branch_number).push(row);}
  for(const [number,rows]of branches){
   const section=document.createElement('section');section.className='incident-branch-group';section.dataset.incidentBranch=String(number);
   const heading=document.createElement('h4'),name=typeof rows[0].branch_name==='string'?rows[0].branch_name.trim():'';
   const defaultName=name.toLowerCase().replace(/\s+/g,'').replace(/^sucursal0*/,'sucursal')==='sucursal'+Number(number);
   heading.textContent='Sucursal '+String(number).padStart(2,'0')+(name&&!defaultName?' · '+name:'');
   const scroll=document.createElement('div');scroll.className='table-scroll';const table=document.createElement('table'),caption=document.createElement('caption');caption.className='sr-only';caption.textContent=group.title+' · sucursal '+number;
   const head=document.createElement('thead'),hr=document.createElement('tr');for(const label of ['Equipo','Canal','Falla y descripción','Gravedad','Estado','Última comprobación con falla']){const th=document.createElement('th');th.scope='col';th.textContent=label;hr.append(th);}head.append(hr);const body=document.createElement('tbody');
   for(const incident of rows){
    const tr=document.createElement('tr');tr.dataset.categoryIncidentId=String(incident.id);const cell=text=>{const td=document.createElement('td');td.textContent=text;tr.append(td);return td;};
    const device=cell(incident.device_name||'Equipo sin nombre');if(incident.ip_address){const ip=document.createElement('small');ip.textContent=incident.ip_address;device.append(ip);}
    cell(incident.channel_number?'Canal '+String(incident.channel_number).padStart(2,'0'):'No corresponde');
    const description=cell(''),button=document.createElement('button');button.type='button';button.className='text-button';button.dataset.categoryIncident=String(incident.id);button.textContent=problemLabel(incident)||incident.title||'Incidencia';description.append(button);
    const text=document.createElement('small');text.textContent=clockIncidentDescription(incident)||incident.description||'Consulte el detalle y su historial.';if(text.textContent!==button.textContent)description.append(text);
    if(group.id==='offline'){const cause=document.createElement('small');cause.textContent='Causa sin determinar. Verifique alimentación eléctrica y conexión de red.';description.append(cause);}
    const severity=cell(({critical:'Crítica',warning:'Advertencia',info:'Informativa'})[incident.severity]||'Sin clasificar');severity.dataset.severity=incident.severity||'unknown';
    cell(incident.status==='acknowledged'?'En seguimiento':'Abierta');cell(formatRecordingDate(incident.last_detected_at||incident.opened_at));body.append(tr);
   }
   table.append(caption,head,body);scroll.append(table);section.append(heading,scroll);container.append(section);
  }
 }
 const choose=event=>{const button=event.target.closest('[data-alert-category]');if(!button||button.disabled)return;selected=button.dataset.alertCategory;for(const [key,node]of buttons){node.setAttribute('aria-expanded',String(key===selected));node.dataset.selected=String(key===selected);}renderDetails();onCategory(selected);if(!compact)panel.scrollIntoView?.({block:'start'});};
 const open=event=>{const button=event.target.closest('[data-category-incident]');if(button)onIncident(button.dataset.categoryIncident);};root.addEventListener('click',choose);panel.addEventListener('click',open);
 return {
  select(id){selected=id||null;for(const [key,node]of buttons){node.dataset.selected=String(key===selected);node.setAttribute('aria-expanded',String(key===selected));}renderDetails();},
  render(records){groups=categorizedIncidents(records);for(const group of groups){const button=buttons.get(group.id);button.querySelector('strong').textContent=String(group.count);button.querySelector('.incident-category-branches').textContent=group.branches+' sucursal'+(group.branches===1?'':'es')+' afectada'+(group.branches===1?'':'s');button.dataset.hasIncidents=String(group.count>0);button.title=group.count+' incidencias activas · '+group.branches+' sucursales';}root.dataset.stale='false';find('incident-category-updated').textContent='Incidencias automáticas confirmadas · Actualizado '+formatRecordingDate(new Date().toISOString())+' · cada 30 s';renderDetails();},
  busy(value,authorized){for(const button of buttons.values())button.disabled=value||!authorized||!groups.length;},
  stale(reason='No se pudieron actualizar las tarjetas.'){root.dataset.stale='true';find('incident-category-updated').textContent=reason+(groups.length?' Últimos datos conservados, desactualizados hasta recuperar la consulta.':' Sin datos confirmados; esto no significa cero alertas.');if(!groups.length)for(const button of buttons.values())button.querySelector('.incident-category-branches').textContent='Pendiente de comprobación';},
  clear(){groups=[];selected=null;panel.hidden=true;find('incident-category-groups').replaceChildren();root.dataset.stale='true';find('incident-category-updated').textContent='Conecte y autorice la aplicación para consultar alertas.';for(const button of buttons.values()){button.querySelector('strong').textContent='—';button.querySelector('.incident-category-branches').textContent='Sin consultar';button.disabled=true;button.setAttribute('aria-expanded','false');button.dataset.selected='false';}},
  destroy(){root.removeEventListener('click',choose);panel.removeEventListener('click',open);}
 };
}

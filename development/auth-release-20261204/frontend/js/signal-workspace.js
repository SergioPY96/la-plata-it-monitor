import {initializeAlertWorkspace} from './alert-workspace.js';
import {categorizedIncidents} from './incident-cards.js';
import {classifySignalIncident} from './signal-evidence.js';
import {formatRecordingDate} from './recordings-presentation.js';
// Evidence presentation shared by production and Dev; permissions remain in the caller.
export function initializeSignalWorkspace({document,onDevice=()=>{},onCategory=()=>{},now=()=>performance.now(),presentationClarity=false}){
 const f=id=>document.getElementById(id),root=f('alerts-active-workspace'),branch=f('alerts-filter-branch'),category=f('alerts-filter-category'),state=f('alerts-filter-state'),filter=f('alerts-filter-evidence'),panel=f('signal-evidence-panel'),list=f('alerts-active-list');
 let records=[],known=false,model={entries:new Map(),known:false,stale:false},stale=true;
 const listeners=[];const listen=(node,type,fn)=>{node.addEventListener(type,fn);listeners.push(()=>node.removeEventListener(type,fn));};
 let filterNote,reset;
 if(presentationClarity){
  branch.value='';category.value='';state.value='active';filter.value='';
  filterNote=document.createElement('p');filterNote.id='alerts-filter-context';filterNote.className='help';filterNote.setAttribute('role','status');
  reset=document.createElement('button');reset.id='alerts-reset-filters';reset.type='button';reset.className='secondary';reset.textContent='Ver todas las abiertas';
  const actions=document.createElement('div');actions.className='alerts-filter-context';actions.append(filterNote,reset);root.querySelector('.alerts-filters').after(actions);
 }
 root.classList.add('signal-evidence-enabled');f('alerts-evidence-filter').hidden=false;category.querySelector('[value="signal"]').textContent='Incidencias de cámaras';
 root.querySelector('.alerts-list-heading h3').textContent='Incidencias abiertas';
 f('incidents').querySelector('.server-heading .help').textContent='Incidencias abiertas · evidencia reciente y datos guardados, sin diagnósticos al navegar.';
 list.closest('table').querySelector('caption').textContent='Incidencias abiertas y evidencia actual por canal; fechas de Paraguay';
 for(const button of panel.querySelectorAll('[data-signal-filter]'))button.setAttribute('aria-controls','alerts-active-list');
 const base=initializeAlertWorkspace({document,onDevice,onCategory:id=>{if(id!=='signal')filter.value='';onCategory(id);refresh();}});
 function projection(row){return classifySignalIncident(row,model.entries.get(String(row.device_id)),{now});}
 function decorate(){
  panel.hidden=!!category.value&&category.value!=='signal';
  const signals=categorizedIncidents(records).find(g=>g.id==='signal').incidents.filter(i=>(!branch.value||String(i.branch_number)===branch.value)&&(state.value==='active'||i.status===state.value));
  const confirmed=signals.filter(i=>projection(i).group==='confirmed').length;
  f('signal-confirmed-count').textContent=known&&model.known?String(confirmed):'—';
  f('signal-pending-count').textContent=known&&model.known?String(signals.length-confirmed):'—';
  f('signal-evidence-status').textContent=!known?'Información restringida o sin consultar.':!model.known?'Evidencia reciente pendiente de consulta; no se interpreta como cero.':signals.length+' incidencias de cámaras abiertas en estos filtros · '+(stale||model.stale?'Últimos datos conservados; evidencia desactualizada.':'Clasificación visual; estado e historial originales conservados.');
  for(const button of panel.querySelectorAll('[data-signal-filter]'))button.setAttribute('aria-pressed',String(button.dataset.signalFilter===filter.value));
  for(const tr of list.querySelectorAll('[data-alert-incident]')){
   const incident=records.find(i=>String(i.id)===tr.dataset.alertIncident);if(incident?.problem_type!=='signal')continue;
   const p=projection(incident),cell=tr.children[2];tr.dataset.signalEvidence=p.group;cell.replaceChildren();
   const badge=document.createElement('span');badge.className='signal-evidence-badge';badge.dataset.evidence=p.group;badge.textContent=p.label;cell.append(badge);
   for(const text of [p.reason,'Última evidencia: '+formatRecordingDate(p.observedAt),'Última pérdida: '+formatRecordingDate(incident.last_detected_at)]){const note=document.createElement('small');note.textContent=text;cell.append(note);}
   tr.children[5].dataset.severity=p.group==='confirmed'?'critical':'warning';
  }
  const shown=list.querySelectorAll('[data-alert-incident]').length;
  if(known)f('alerts-active-count').textContent=category.value==='signal'
   ?shown+' mostradas de '+categorizedIncidents(records).find(g=>g.id==='signal').incidents.length+' incidencias de cámaras abiertas'
   :shown+' incidencias abiertas';
  if(presentationClarity){
   // Keep auxiliary data in its category without clearing its stored rows/filters.
   const clock=document.getElementById('clock-attention');if(clock)clock.hidden=!!category.value&&category.value!=='time';
   f('alerts-evidence-filter').hidden=!!category.value&&category.value!=='signal';
   root.dataset.category=category.value||'all';
   const all=categorizedIncidents(records).reduce((n,g)=>n+g.count,0);
   if(known&&category.value!=='signal')f('alerts-active-count').textContent=shown+' mostradas de '+all+' incidencias abiertas';
   const narrowed=!!(branch.value||category.value||filter.value||state.value!=='active');
   const selected=[branch,category,filter,state].filter(n=>n.value&&(n!==state||n.value!=='active')).map(n=>n.selectedOptions[0]?.textContent).filter(Boolean);
   filterNote.textContent=!known?'Pendiente de consultar; no equivale a cero incidencias.':narrowed?'Filtros activos: '+selected.join(' · ')+'. Pueden quedar incidencias abiertas fuera del listado.':'Todas las incidencias abiertas y en seguimiento, incluidas las verificaciones pendientes.';
   reset.disabled=!known;reset.hidden=!narrowed;
   if(known&&!shown){const cell=list.querySelector('td[colspan]');if(cell)cell.textContent='No hay incidencias abiertas que coincidan con estos filtros. Revise las verificaciones pendientes o quite los filtros.';}
  }
  if(stale||model.stale)root.dataset.stale='true';
 }
 function refresh(){
  if(known)base.render(filter.value?records.filter(i=>i.problem_type==='signal'&&projection(i).group===filter.value):records);
  decorate();
 }
 if(reset)listen(reset,'click',()=>{branch.value='';category.value='';state.value='active';filter.value='';base.selectCategory('');onCategory('');refresh();});
 listen(branch,'change',refresh);listen(state,'change',refresh);listen(list,'click',decorate);
 listen(filter,'change',()=>{if(filter.value){base.selectCategory('signal');onCategory('signal');}refresh();});
 listen(panel,'click',event=>{const button=event.target.closest('[data-signal-filter]');if(!button)return;filter.value=button.dataset.signalFilter;base.selectCategory('signal');onCategory('signal');refresh();});
 return {
  render(rows,evidence){records=rows;known=true;if(evidence)model=evidence;stale=model.stale;refresh();},
  stale(){stale=true;base.stale();decorate();},
  clear(){records=[];known=false;model={entries:new Map(),known:false,stale:false};stale=true;base.clear();decorate();},
  selectCategory(id){if(id!=='signal')filter.value='';base.selectCategory(id);refresh();},
  setContext(next){base.setContext(next);refresh();},
  destroy(){listeners.forEach(fn=>fn());base.destroy();root.classList.remove('signal-evidence-enabled');panel.hidden=true;f('alerts-evidence-filter').hidden=true;}
 };
}

import {clockIncidentDescription} from './clock-presentation.js';
import { InventoryApiError } from './inventory-api.js';
import { formatRecordingDate } from './recordings-presentation.js';
import {initializeIncidentCards,readActiveIncidents,alertCategories} from './incident-cards.js';
import {categoryHistoryTypes,readCategoryHistory} from './category-history.js';
import {initializeSignalWorkspace} from './signal-workspace.js';
import {createSignalEvidenceReader} from './signal-evidence.js';
export const incidentStatuses={open:'Abierta',acknowledged:'En seguimiento',resolved:'Resuelta'};
export const incidentTypes={connection:'DVR sin conexión',hdd:'HDD con falla confirmada',signal:'Cámara sin señal',recording:'Grabación',clock:'Fecha y hora del reloj',timezone:'Zona horaria incorrecta',manual:'Registro manual'};
export function incidentProblemLabel(incident){return incident.problem_type==='connection'&&incident.origin==='automatic'&&['dvr','nvr'].includes(incident.device_type)?incident.status==='resolved'?'Incidencia de conexión resuelta':'DVR fuera de línea':incidentTypes[incident.problem_type||'manual'];}
export function incidentDuration(value){const seconds=Number(value);if(!Number.isFinite(seconds)||seconds<0)return 'Sin calcular';const minutes=Math.floor(seconds/60),days=Math.floor(minutes/1440),hours=Math.floor(minutes%1440/60);return (days?days+' d ':'')+(hours?hours+' h ':'')+(minutes%60)+' min';}
const trackingLabels={new:'Nueva',persistent:'Persistente',acknowledged:'Reconocida',recovered:'Recuperada confirmada',administratively_resolved:'Cerrada por administración'};
const eventLabels={opened:'Apertura confirmada',failure_observed:'Falla nuevamente detectada',recovery_pending:'Primera verificación satisfactoria',recovered:'Recuperación confirmada',status_changed:'Cambio administrativo'};
export function initializeIncidents({document,request,confirm=message=>document.defaultView.confirm(message),setTimer=setTimeout,clearTimer=clearTimeout,refreshMs=30000,ensureAuthorization=async()=>false,onDevice=()=>{},signalReader,presentationClarity=false}={}) {
  const find=id=>document.getElementById(id),view=find('incidents'),listeners=[];
  let context={},identity='',scope='',generation=0,busy=false,destroyed=false,controller,offset=0,total=0,selected=null,eventOffset=0,eventTotal=0,deviceFilter=null,timer,failures=0;
  let opened=false,returnScroll=0,historyVisited=false;
  let historyCategory='',historyRevision=0,historyReloadPending=false;
  const historyTypesByCategory=new Map();
  let historyScopeNote;
  if(presentationClarity){historyScopeNote=document.createElement('p');historyScopeNote.id='incident-history-scope';historyScopeNote.className='help';historyScopeNote.setAttribute('role','status');find('incidents-history-browser').querySelector('summary').after(historyScopeNote);historyScopeNote.textContent='Historial centralizado · Todas las categorías. Se conservan los filtros de sucursal, estado y origen.';}
  const evidenceReader=signalReader||createSignalEvidenceReader();
  let evidenceModel={entries:new Map(),known:false,stale:false};
  const workspace=initializeSignalWorkspace({document,presentationClarity,onDevice:row=>{returnScroll=document.defaultView.scrollY||0;onDevice(row);},onCategory:id=>{cards.select(id);changeHistoryCategory(id);}});
  const cards=initializeIncidentCards({document,compact:true,onCategory:id=>{workspace.selectCategory(id);changeHistoryCategory(id);},problemLabel:incidentProblemLabel,onIncident:id=>{eventOffset=0;void detail(id);}});
  function historyAllows(incident){const types=categoryHistoryTypes(historyCategory,find('incidents-type').value);return !types||types.includes(incident?.problem_type||'manual');}
  function requestHistoryReload(){if(!presentationClarity||!historyReloadPending||busy||!context.authorized||!find('incidents-history-browser').open)return;void load(true);}
  function changeHistoryCategory(id,{defer=false}={}){
    if(!presentationClarity||historyCategory===(id||''))return;
    const input=find('incidents-type'),previous=input.value;historyTypesByCategory.set(historyCategory,previous);historyCategory=id||'';historyRevision++;offset=0;eventOffset=0;
    const allowed=categoryHistoryTypes(historyCategory),saved=historyTypesByCategory.has(historyCategory)?historyTypesByCategory.get(historyCategory):previous;
    for(const option of input.options)option.disabled=!!option.value&&!!allowed&&!allowed.includes(option.value);
    input.value=!saved||!allowed||allowed.includes(saved)?saved:'';
    const title=historyCategory==='signal'?'Incidencias de cámaras':alertCategories.find(g=>g.id===historyCategory)?.title||'Todas las categorías';
    historyScopeNote.textContent='Historial centralizado · '+title+'. Actualizando los registros de esta categoría; se mantienen los demás filtros.';
    find('incidents-history-browser').querySelector('summary').textContent='Historial y seguimiento de incidencias'+(historyCategory?' · '+title:'');
    find('incidents-list').replaceChildren();find('incidents-table').hidden=true;find('incidents-page').textContent='Pendiente de consulta para esta categoría';total=0;
    if(selected&&!historyAllows(selected))clear();
    historyReloadPending=true;
    if(!defer)requestHistoryReload();
  }
  async function refreshCards(call,current){
    const rows=await readActiveIncidents(call,current);if(!rows||!current())return;
    const publish=()=>{cards.render(rows);workspace.render(rows,evidenceModel);const card=find('incident-category-cards').querySelector('[data-alert-category="signal"]');card.querySelector('.incident-category-title').textContent='Incidencias de cámaras';card.querySelector('small').textContent='Abiertas; evidencia actual clasificada por separado';const updated=find('incident-category-updated');updated.textContent=updated.textContent.replace('Incidencias automáticas confirmadas','Incidencias automáticas abiertas');};
    if(!view.hidden&&document.visibilityState!=='hidden'){
      try{const entries=await evidenceReader.read(call,rows,current);if(!entries||!current())return;evidenceModel={entries,known:true,stale:false};}
      catch(error){if(current()){evidenceModel={...evidenceModel,stale:true};publish();}throw error;}
    }
    if(current())publish();
  }
  function stopTimer(){if(timer!==undefined)clearTimer(timer);timer=undefined;}
  function schedule(){stopTimer();if(!destroyed&&context.authorized&&document.visibilityState!=='hidden'){timer=setTimer(()=>{timer=undefined;void load(true);},Math.min(120000,refreshMs*2**Math.min(failures,2)));timer?.unref?.();}}
  function message(value,error=false){find('incidents-message').textContent=value;find('incidents-message').dataset.error=String(error);}
  function controls(){
    const allowed=context.authorized&&!busy&&!destroyed;
    find('incidents-refresh').disabled=!allowed;find('incidents-prev').disabled=!allowed||offset===0;find('incidents-next').disabled=!allowed||offset+50>=total;
    find('incident-save').disabled=context.canWrite===false||!allowed||!selected||selected.status==='resolved';find('incident-state').disabled=context.canWrite===false||!allowed||!selected||selected.status==='resolved';
    find('incident-events-prev').disabled=!allowed||eventOffset===0;find('incident-events-next').disabled=!allowed||eventOffset+50>=eventTotal;
    view.setAttribute('aria-busy',String(busy));
    cards.busy(busy||destroyed,context.authorized);
  }
  function clear(){selected=null;find('incident-detail').hidden=true;find('incident-note').value='';find('incident-events').replaceChildren();}
  function cell(row,value){const td=document.createElement('td');td.textContent=value;row.append(td);return td;}
  async function action(work){
    if(!context.authorized||busy||destroyed){if(!context.authorized)message('Autorice la sesión administrativa en Dispositivos para consultar incidencias.');return;}
    stopTimer();const current=++generation,revision=historyRevision;controller=new AbortController();const signal=controller.signal,server=context.base,token=context.token;
    const valid=()=>current===generation&&(!presentationClarity||revision===historyRevision);
    busy=true;controls();message('Consultando incidencias…');
    const call=(route,options={})=>request(server,route,{...options,token,signal});
    try{await work(call,valid);if(valid()){failures=0;message(total?'Incidencias registradas. Los resultados corresponden a las fechas indicadas.':'No hay incidencias para estos filtros.');}}
    catch(error){if(valid()){failures++;const reason=error?.status===401?'La sesión administrativa no pudo validarse. Se recuperará mediante la autorización del equipo.':error?.status===403?'Acceso denegado por el servidor. Verifique la autorización y el origen permitido.':error?.status===0?'Error de conexión con el servidor.':error instanceof InventoryApiError?error.message:'La respuesta de incidencias no pudo validarse.';cards.stale(reason+' Reintento automático limitado.');message(reason+' Los datos conservados pueden estar desactualizados; no se confirmó ausencia de alertas.',true);if(historyScopeNote)historyScopeNote.textContent='No se pudo actualizar el historial de la categoría seleccionada. Los datos conservados pueden estar desactualizados.';}}
    finally{if(current===generation){if(find('incident-category-cards').dataset.stale==='true')workspace.stale();busy=false;controls();schedule();if(historyReloadPending)queueMicrotask(requestHistoryReload);}}
  }
  function load(preserveDetail=false){return action(async(call,current)=>{
    if(presentationClarity)historyReloadPending=false;
    await refreshCards(call,current);if(!current())return;
    const query=new URLSearchParams({limit:'50',offset:String(offset)});
    for(const [field,id]of [['branch_number','incidents-branch'],['type','incidents-type'],['status','incidents-status'],['origin','incidents-origin']])if(find(id).value)query.set(field,find(id).value);
    if(deviceFilter)query.set('device_id',deviceFilter.device_id);
    const data=presentationClarity?await readCategoryHistory(call,query,historyCategory,current):await call('/incidents?'+query);if(!current()||!data)return;
    if(!Array.isArray(data.incidents)||!Number.isInteger(data.total))throw Error('Contract');total=data.total;if(!preserveDetail)clear();const list=find('incidents-list');list.replaceChildren();
    for(const incident of data.incidents){
      const row=document.createElement('tr');row.dataset.priority=String(incident.priority||0);row.dataset.tracking=incident.tracking_state||incident.status;cell(row,incident.priority>=90||['clock','timezone'].includes(incident.problem_type)&&incident.severity==='critical'?'Crítica':incident.priority>=70?'Alta':({critical:'Crítica',warning:'Media',info:'Informativa'}[incident.severity]||'Sin clasificar'));cell(row,String(incident.branch_number).padStart(2,'0'));cell(row,incident.device_name+(incident.ip_address?' · '+incident.ip_address:'')+(incident.lifecycle_status==='replaced'?' · Reemplazado':''));cell(row,incident.channel_number?'Canal '+String(incident.channel_number).padStart(2,'0'):'—');
      const button=document.createElement('button');button.type='button';button.className='text-button';button.dataset.incidentId=String(incident.id);button.textContent=incidentProblemLabel(incident);const problem=cell(row,'');problem.append(button);const description=document.createElement('small');description.textContent=clockIncidentDescription(incident);problem.append(description);
      cell(row,incident.origin==='automatic'?'Automática':'Manual');cell(row,incidentStatuses[incident.status]+(trackingLabels[incident.tracking_state]?' · '+trackingLabels[incident.tracking_state]:''));cell(row,formatRecordingDate(incident.last_detected_at));cell(row,formatRecordingDate(incident.first_detected_at||incident.opened_at));cell(row,formatRecordingDate(incident.resolved_at));cell(row,incidentDuration(incident.duration_seconds));list.append(row);
    }
    if(presentationClarity&&selected&&!historyAllows(selected))clear();
    if(preserveDetail&&selected){const details=await call('/incidents/'+encodeURIComponent(selected.id)+'/events?limit=50&offset='+eventOffset);if(!current())return;renderDetail(details,true);if(selected?.status==='resolved'&&find('incidents-status').value==='active')clear();}
    find('incidents-table').hidden=!data.incidents.length;find('incidents-page').textContent=total?(offset+1)+'–'+(offset+data.incidents.length)+' de '+total:'0 incidencias';
    if(historyScopeNote)historyScopeNote.textContent='Historial centralizado · '+(historyCategory==='signal'?'Incidencias de cámaras':alertCategories.find(g=>g.id===historyCategory)?.title||'Todas las categorías')+' · '+total+' registros para los filtros actuales. Incluye cambios de estado y recuperaciones en el detalle.';
  });}
  function renderDetail(data,preserveNote=false){
    if(presentationClarity&&data.incident&&!historyAllows(data.incident)){clear();return;}
    if(!data.incident||!Array.isArray(data.events)||!Number.isInteger(data.total))throw Error('Contract');selected=data.incident;eventTotal=data.total;
    find('incident-detail').hidden=false;find('incident-title').textContent=selected.problem_type==='connection'?incidentProblemLabel(selected):selected.title;const facts=find('incident-facts');facts.replaceChildren();
    for(const [label,value]of [['Sucursal',selected.branch_number],['DVR',selected.device_name],['IP actual',selected.ip_address||'Sin registrar'],['Descripción',clockIncidentDescription(selected)],['Seguimiento',trackingLabels[selected.tracking_state]||incidentStatuses[selected.status]],['Duración',incidentDuration(selected.duration_seconds)],['Equipo',selected.lifecycle_status==='replaced'?'Reemplazado · historial conservado':'Activo'],['Canal',selected.channel_number??'No corresponde'],['Problema',incidentProblemLabel(selected)],['Origen',selected.origin==='automatic'?'Automática':'Manual'],['Estado',incidentStatuses[selected.status]],['Primera detección',formatRecordingDate(selected.first_detected_at)],['Última detección',formatRecordingDate(selected.last_detected_at)],['Apertura',formatRecordingDate(selected.opened_at)],['Resolución',formatRecordingDate(selected.resolved_at)]]){
      const item=document.createElement('div'),dt=document.createElement('dt'),dd=document.createElement('dd');dt.textContent=label;dd.textContent=value;item.append(dt,dd);facts.append(item);
    }
    if(!preserveNote){find('incident-state').value=selected.status;find('incident-note').value='';}const list=find('incident-events');list.replaceChildren();
    for(const event of data.events){const item=document.createElement('li');item.textContent=formatRecordingDate(event.created_at)+' · '+(eventLabels[event.event_type]||'Evento')+' · '+(event.actor==='automatic'?'Automático':'Administrador')+' · '+(incidentStatuses[event.previous_status]?incidentStatuses[event.previous_status]+' → ':'')+incidentStatuses[event.status]+(event.note?' · '+event.note:'');list.append(item);}
    find('incident-events-empty').hidden=data.events.length>0;find('incident-events-page').textContent=eventTotal?(eventOffset+1)+'–'+(eventOffset+data.events.length)+' de '+eventTotal:'Sin eventos adicionales';
  }
  function detail(id){return action(async(call,current)=>{
    const data=await call('/incidents/'+encodeURIComponent(id)+'/events?limit=50&offset='+eventOffset);if(!current())return;
    let categoryChanged=false;
    if(presentationClarity&&historyCategory&&data.incident&&!categoryHistoryTypes(historyCategory).includes(data.incident.problem_type||'manual')){
      const category=alertCategories.find(g=>g.types.includes(data.incident.problem_type))?.id||'';
      workspace.selectCategory(category);cards.select(category);changeHistoryCategory(category,{defer:true});find('incidents-type').value='';categoryChanged=true;
    }
    renderDetail(data);if(categoryChanged)message('Detalle consultado. El historial corresponde a la categoría de esta incidencia.');
  });}
  function listen(id,event,fn){find(id).addEventListener(event,fn);listeners.push(()=>find(id).removeEventListener(event,fn));}
  function open(filters={}){const preserve=opened&&!Object.keys(filters).length;opened=true;const directory=find('technical-directory');if(directory)directory.hidden=true;find('technical-directory-tab')?.removeAttribute('aria-current');if(!preserve)find('incidents-history-browser').open=!!filters.branch_number||!!filters.device_id;find('branches').hidden=true;find('devices').hidden=true;find('dashboard').hidden=true;find('dashboard-tab').removeAttribute('aria-current');view.hidden=false;for(const id of ['branches-tab','devices-tab'])find(id).removeAttribute('aria-current');find('incidents-tab').setAttribute('aria-current','page');if(!preserve){deviceFilter=filters.device_id?{device_id:String(filters.device_id),device_name:filters.device_name}:null;find('incidents-device-filter').hidden=!deviceFilter;find('incidents-device-label').textContent=deviceFilter?'DVR: '+(deviceFilter.device_name||deviceFilter.device_id):'';find('incidents-branch').value=filters.branch_number?String(filters.branch_number):'';find('incidents-type').value='';find('incidents-status').value='active';find('incidents-origin').value='';offset=0;}if(filters.incident_id){eventOffset=0;void detail(String(filters.incident_id));}else void load(preserve);}
  listen('incidents-tab','click',event=>{event.preventDefault();open();if(!context.authorized)void ensureAuthorization();});
  listen('incidents-device-clear','click',()=>{deviceFilter=null;find('incidents-device-filter').hidden=true;offset=0;void load();});
  listen('incidents-refresh','click',()=>void load());
  listen('incidents-history-browser','toggle',()=>{if(!find('incidents-history-browser').open)return;if(!historyVisited){historyVisited=true;if(!deviceFilter&&!find('incidents-branch').value){find('incidents-status').value='resolved';offset=0;if(presentationClarity)historyReloadPending=true;else void load(true);}}if(presentationClarity)requestHistoryReload();});
  for(const id of ['incidents-branch','incidents-type','incidents-status','incidents-origin'])listen(id,'change',()=>{offset=0;void load();});
  listen('incidents-prev','click',()=>{offset=Math.max(0,offset-50);void load();});listen('incidents-next','click',()=>{offset+=50;void load();});
  listen('incidents-list','click',event=>{const node=event.target.closest('[data-incident-id]');if(node){eventOffset=0;void detail(node.dataset.incidentId);}});
  listen('incident-events-prev','click',()=>{if(selected){eventOffset=Math.max(0,eventOffset-50);void detail(selected.id);}});listen('incident-events-next','click',()=>{if(selected){eventOffset+=50;void detail(selected.id);}});
  listen('incident-state-form','submit',event=>{
    event.preventDefault();if(context.canWrite===false||!context.authorized||busy||!selected||selected.status==='resolved'||presentationClarity&&!historyAllows(selected))return;
    const id=selected.id,status=find('incident-state').value,note=find('incident-note').value.trim();
    if(!confirm('¿Guardar el estado de esta incidencia? Una resolución administrativa no confirma una recuperación física del equipo.'))return;
    void action(async(call,current)=>{await call('/incidents/'+encodeURIComponent(id)+'/state',{method:'PATCH',body:{confirm:'UPDATE_INCIDENT_STATE',status,note}});if(!current())return;eventOffset=0;const data=await call('/incidents/'+encodeURIComponent(id)+'/events?limit=50&offset=0');if(current())renderDetail(data);await refreshCards(call,current);if(current()&&status==='resolved'&&find('incidents-status').value==='active'){const button=find('incidents-list').querySelector('[data-incident-id="'+id+'"]');button?.closest('tr')?.remove();clear();}});
  });
  document.addEventListener('visibilitychange',visibility);listeners.push(()=>document.removeEventListener('visibilitychange',visibility));
  function visibility(){if(document.visibilityState==='hidden'){generation++;controller?.abort();busy=false;stopTimer();controls();}else if(context.authorized)void load(true);}
  return {open,returnToAlerts(){open();document.defaultView.requestAnimationFrame?.(()=>document.defaultView.scrollTo?.(0,returnScroll));},
    setContext(next){
      if(destroyed)return;const key=JSON.stringify([next.base,next.token,next.authorized,next.retainData===false]);context=next;workspace.setContext(next);
      const filter=find('incidents-branch'),previous=filter.value;filter.replaceChildren();const all=document.createElement('option');all.value='';all.textContent='Todas';filter.append(all);
      for(const branch of next.branches||[]){const option=document.createElement('option');option.value=String(branch.number);option.textContent=String(branch.number).padStart(2,'0')+' · '+branch.name;filter.append(option);}filter.value=previous;
      if(identity!==key){const reset=scope!==next.base||next.retainData===false;identity=key;scope=next.base;generation++;controller?.abort();stopTimer();busy=false;failures=0;
       if(reset){evidenceReader?.clear();evidenceModel={entries:new Map(),known:false,stale:false};opened=false;deviceFilter=null;find('incidents-device-filter').hidden=true;offset=0;total=0;clear();cards.clear();workspace.clear();find('incidents-list').replaceChildren();find('incidents-table').hidden=true;find('incidents-page').textContent='Sin consulta confirmada';}
       const reason=next.authorized?'Consultando alertas guardadas…':next.authorizationMessage||'Falta una sesión administrativa válida. Se requiere autorización del equipo.';message(reason,!next.authorized);cards.stale(reason);if(next.authorized)void load(true);
      }else if(!next.authorized&&next.authorizationMessage){message(next.authorizationMessage,true);cards.stale(next.authorizationMessage);}
      if(!next.authorized)workspace.stale();controls();
    },load,
    destroy(){workspace.destroy();cards.destroy();destroyed=true;generation++;controller?.abort();stopTimer();context={};listeners.forEach(remove=>remove());}
  };
}

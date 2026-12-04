import {formatRecordingDate} from './recordings-presentation.js';
import {resultAge} from './diagnostics-app.js';
import {observationLabels,componentSummary} from './observation-presentation.js';

const reasons={authentication:'Error de autenticación',no_connection:'Sin comunicación',timeout:'Tiempo de espera agotado',tls:'Certificado no verificable',unsupported:'Función no compatible',invalid_response:'Respuesta no interpretable',device_error:'Error de diagnóstico',configuration:'Configuración no válida',configuration_changed:'Configuración modificada; falta comprobar',interrupted:'Comprobación interrumpida',security_unavailable:'Seguridad no disponible',credentials_unavailable:'Credenciales no disponibles',target_not_authorized:'Destino no autorizado',incomplete:'Comprobación sin finalizar',busy:'Equipo ocupado'};
export function dvrObservationText(value={}) {
 const c=value.communication||{};
 const communication={online:'Comunicación confirmada',offline:'Fuera de línea confirmado',pending:'Sin comunicación; pendiente de confirmación',recovering:'Comunicación recuperada; pendiente de confirmación',error:value.issue==='authentication'?'Error de autenticación':'Comunicación no verificable',unverified:'Sin verificar'}[c.state]||'Sin verificar';
 const result=value.issue==='authentication'?'Error de autenticación':value.issue==='connection'?'Sin comunicación':value.issue==='unverified'?'Sin comprobar':value.issue==='diagnostic'?(value.status==='critical'?'Problema diagnosticado':reasons[value.reason]||'Diagnóstico parcial o no verificable'):'Sin errores informados en la última comprobación';
 return {communication,result:value.assessment&&!value.job_failed?(observationLabels[value.assessment]||result)+' · '+componentSummary(value.components):result,history:value.job_failed?'Último intento fallido; no se confirma comunicación':!value.configuration_matches&&value.check_id?'Configuración actual sin comprobar':!value.checked_at?'Sin observación vigente':!value.fresh?'Observación antigua, no vigente':'Observación guardada; no es una lectura en vivo'};
}
// Presentation only: retain the server assessment; configuration is not signal evidence.
export function compactDvrObservation(value={}) {
 const view=dvrObservationText(value),state=value.job_failed||value.issue==='authentication'?'unverified':value.communication?.state==='offline'?'no_connection':value.assessment||'unverified';
 const label=value.issue==='authentication'?'Error de autenticación':value.communication?.state==='offline'?'Sin comunicación':observationLabels[state]||'Sin verificar';
 const notes=[];
 if(value.job_failed)notes.push(reasons[value.reason]||'Último intento fallido');
 else if(value.reason&&value.reason!=='normal'&&value.issue!=='authentication')notes.push(reasons[value.reason]||'Resultado no verificable');
 if(value.check_id&&value.configuration_matches===false)notes.push('Configuración pendiente de comprobar');
 if(value.checked_at&&value.fresh===false)notes.push('Resultado antiguo');
 return {label,state,note:[...new Set(notes)].filter(n=>n!==label).join(' · '),communication:view.communication};
}
export function initializeDvrInventory({document,request,onDevice=()=>{},onAdd=()=>{},onSnapshot=()=>{},setTimer=setTimeout,clearTimer=clearTimeout,refreshMs=30000}) {
 const f=id=>document.getElementById(id),root=f('dvr-inventory');
 if(!root)return {setContext(){},refresh(){},destroy(){}};
 let context={},key='',generation=0,controller,timer,busy=false,destroyed=false,data=null,offset=0,failures=0;
 const list=f('dvr-inventory-list'),presence=f('dvr-inventory-presence'),issue=f('dvr-inventory-issue');
 const visible=()=>!f('devices').hidden&&document.visibilityState!=='hidden';
 const stop=()=>{if(timer!==undefined)clearTimer(timer);timer=undefined;};
 const message=(text,error=false)=>{f('dvr-inventory-message').textContent=text;f('dvr-inventory-message').dataset.error=String(error);};
 function controls(){root.setAttribute('aria-busy',String(busy));f('dvr-inventory-refresh').disabled=busy||!context.authorized;presence.disabled=busy;issue.disabled=busy;
  f('dvr-inventory-prev').disabled=busy||!context.authorized||!data||offset===0;f('dvr-inventory-next').disabled=busy||!context.authorized||!data||offset+data.limit>=data.total;
  root.querySelectorAll('[data-dvr-detail],[data-dvr-add]').forEach(b=>b.disabled=busy||!context.authorized||context.actionsEnabled===false||b.dataset.unregistered==='true'||(b.hasAttribute('data-dvr-add')&&context.canWrite===false));
  for(const row of list.querySelectorAll('[data-dvr-id]'))row.dataset.selected=String(row.dataset.dvrId===String(context.selectedId));}
 function schedule(){stop();if(!destroyed&&visible()&&context.authorized){const delay=failures?[10000,30000,60000,300000][Math.min(failures-1,3)]:refreshMs;timer=setTimer(()=>{timer=undefined;void load();},delay);timer?.unref?.();}}
 function clear(){data=null;list.replaceChildren();for(const id of ['registered','enabled','pending'])f('dvr-inventory-'+id).textContent='—';f('dvr-inventory-page').textContent='Sin consultar';f('dvr-inventory-counts').textContent='';root.dataset.stale='true';}
 function cell(row,text){const td=document.createElement('td');td.textContent=text??'';row.append(td);return td;}
 function action(td,label,key,value,unregistered=false){const b=document.createElement('button');b.type='button';b.className='text-button';b.textContent=label;b.dataset[key]=String(value);if(unregistered)b.dataset.unregistered='true';td.append(b);}
 function render(){
  for(const [id,key]of [['registered','registered_dvrs'],['enabled','enabled_dvrs'],['pending','pending_branches']])f('dvr-inventory-'+id).textContent=String(data.summary[key]);
  f('dvr-inventory-counts').textContent=data.summary.branches_with_dvr+' de '+data.summary.total_branches+' sucursales con DVR vigente · '+data.summary.replaced_dvrs+' DVR reemplazados conservados en el historial.';
  const runtime={active:'Activo',paused:'Pausado',disabled:'Deshabilitado',blocked:'Bloqueado',starting:'Iniciando',unknown:'Sin verificar'}[data.runtime.status]||'Sin verificar';
  f('dvr-inventory-runtime').textContent='Programador central: '+runtime+'.';
  list.replaceChildren();
  for(const branch of data.branches){for(const d of branch.devices.length?(branch.has_dvr?branch.devices:[...branch.devices,null]):[null]){
   const row=document.createElement('tr');row.dataset.dvrBranch=String(branch.number);row.dataset.observedState=d?compactDvrObservation(d.observation).state:'unverified';if(d)row.dataset.dvrId=String(d.id);
   cell(row,String(branch.number).padStart(2,'0')+' · '+branch.name);
   if(!d){cell(row,branch.registered?(branch.devices.length?'Sin DVR vigente; historial conservado':'Sin DVR registrado'):'Sucursal pendiente de registrar');cell(row,'Sin verificar');cell(row,'No aplica');cell(row,'Sin comprobaciones');const td=cell(row,'');action(td,branch.registered?'Agregar DVR':'Registre la sucursal en Administración','dvrAdd',branch.number,!branch.registered);}
   else{const name=cell(row,d.name);const small=document.createElement('small');small.textContent=(d.model||'Modelo no informado')+' · '+d.ip_address;name.append(small);
    const view=compactDvrObservation(d.observation),result=cell(row,'');result.dataset.dvrIssue=d.observation.issue;result.dataset.communication=d.observation.communication?.state||'unverified';const badge=document.createElement('span');badge.className='dvr-observed-state';badge.dataset.state=view.state;badge.textContent=view.label;result.append(badge);if(view.note){const note=document.createElement('small');note.textContent=view.note;result.append(note);}
    const interval=cell(row,d.monitoring.interval_seconds==null?'Sin programar':d.monitoring.interval_seconds%60===0?d.monitoring.interval_seconds/60+' min':d.monitoring.interval_seconds+' s');
    const monitoring=document.createElement('small');monitoring.textContent=d.lifecycle_status==='replaced'?'Reemplazado · historial':!d.monitoring.configured?'Sin programación':!branch.enabled?'Sucursal deshabilitada':!d.enabled?'Dispositivo deshabilitado':!d.monitoring.enabled?'Habilitación incompleta':d.monitoring.effective?'Habilitado':'Programador sin ejecutar';interval.append(monitoring);
    const checked=cell(row,formatRecordingDate(d.observation.checked_at));const age=document.createElement('small');age.textContent=resultAge(d.observation.checked_at);checked.append(age);
    if(d.observation.job_failed){const attempt=document.createElement('small');attempt.textContent='Último intento: '+formatRecordingDate(d.observation.last_attempt_at);checked.append(attempt);}
    const td=cell(row,'');action(td,d.lifecycle_status==='replaced'?'Consultar histórico':'Ver DVR','dvrDetail',d.id);td.dataset.branch=String(branch.number);
   }
   list.append(row);
  }}
  if(!data.branches.length){const row=document.createElement('tr'),td=cell(row,'No hay sucursales que coincidan con los filtros.');td.colSpan=6;list.append(row);}
  applyStateFilter();
  f('dvr-inventory-page').textContent=data.total?String(data.offset+1)+'–'+Math.min(data.offset+data.limit,data.total)+' de '+data.total+' sucursales':'0 sucursales';
 }
 function applyStateFilter(){const state=f('dvr-inventory-state');if(!state)return;if(!data){f('dvr-state-count').textContent='Información restringida o pendiente de consulta; no hay conteos verificados.';return;}let shown=0,total=0;for(const row of list.querySelectorAll('[data-dvr-branch]')){total++;row.hidden=!!state.value&&row.dataset.observedState!==state.value;if(!row.hidden)shown++;}f('dvr-state-count').textContent=state.value?shown+' de '+total+' equipos/filas en esta página. El filtro de estado se aplica a la página consultada.':'';}
 function valid(value){return value?.read_only===true&&value.network_requests===0&&value.runtime&&Array.isArray(value.branches)&&value.summary&&
  ['registered_dvrs','enabled_dvrs','pending_branches','replaced_dvrs','branches_with_dvr','total_branches'].every(k=>Number.isInteger(value.summary[k])&&value.summary[k]>=0)&&
  Number.isInteger(value.total)&&value.total>=0&&Number.isInteger(value.limit)&&value.limit>0&&Number.isInteger(value.offset)&&value.offset>=0&&
  value.branches.every(b=>Number.isInteger(b.number)&&b.number>=1&&b.number<=65&&Array.isArray(b.devices)&&b.devices.every(d=>/^\d+$/.test(String(d.id))&&d.observation&&d.monitoring));}
 async function load(){
  if(destroyed||busy||!context.authorized||!visible())return;stop();const current=++generation;controller=new AbortController();busy=true;controls();message('Leyendo inventario y comprobaciones guardadas…');
  const query=new URLSearchParams({limit:'10',offset:String(offset)});if(context.branchNumber)query.set('branch_number',String(context.branchNumber));if(presence.value)query.set('presence',presence.value);if(issue.value)query.set('issue',issue.value);
  try{const value=await request(context.base,'/inventory/dvr-overview?'+query,{token:context.token,signal:controller.signal});if(current!==generation)return;if(!valid(value))throw Error('Contract');
   data=value;failures=0;offset=value.offset;root.dataset.stale='false';render();onSnapshot(value);message('Datos consultados: '+formatRecordingDate(value.generated_at)+' · Paraguay. Actualización cada 30 s; no se iniciaron diagnósticos.');
  }catch(error){if(current!==generation)return;failures++;root.dataset.stale='true';const why=error.status===401||error.status===403?'Falta autorización administrativa vigente.':error.status===404?'El backend requiere la actualización de la vista de DVR.':error.status===0?'Sin conexión con el servidor central.':error.status===503?'La consulta no está disponible en el servidor.':'Respuesta de inventario no válida.';
   message(why+(data?' Se conserva la consulta anterior, desactualizada; puede corresponder a otros filtros.':' No se conoce la cantidad de DVR o incidencias; no se interpreta como cero.')+' Se reintentará automáticamente con límites.',true);
  }finally{if(current===generation){busy=false;controls();schedule();}}
 }
 const listeners=[];function listen(node,event,fn){node.addEventListener(event,fn);listeners.push(()=>node.removeEventListener(event,fn));}
 function changed(){generation++;controller?.abort();busy=false;offset=0;root.dataset.stale='true';void load();}
 function navigation(){queueMicrotask(()=>{if(!visible()){generation++;controller?.abort();busy=false;stop();controls();}else void load();});}
 if(f('dvr-inventory-state'))listen(f('dvr-inventory-state'),'change',applyStateFilter);
 listen(presence,'change',changed);listen(issue,'change',changed);listen(f('dvr-inventory-refresh'),'click',()=>void load());
 listen(f('dvr-inventory-prev'),'click',()=>{offset=Math.max(0,offset-10);void load();});listen(f('dvr-inventory-next'),'click',()=>{offset+=10;void load();});
 listen(list,'click',event=>{if(!context.authorized||busy||context.actionsEnabled===false)return;const detail=event.target.closest('[data-dvr-detail]'),add=event.target.closest('[data-dvr-add]');if(detail)void onDevice(detail.dataset.dvrDetail,Number(detail.parentElement.dataset.branch));else if(add&&add.dataset.unregistered!=='true')void onAdd(Number(add.dataset.dvrAdd));});
 for(const id of ['devices-tab','branches-tab','dashboard-tab','incidents-tab','technical-directory-tab'].filter(id=>f(id)))listen(f(id),'click',navigation);listen(document,'visibilitychange',navigation);
 clear();controls();
 return {setContext(next){const nextKey=JSON.stringify([next.base,next.token,next.authorized,next.branchNumber]);const serverChanged=context.base!==next.base,branchChanged=context.branchNumber!==next.branchNumber;context=next;
   if(nextKey!==key){key=nextKey;generation++;controller?.abort();busy=false;stop();failures=0;if(serverChanged||next.retainData===false)clear();if(branchChanged)offset=0;root.dataset.stale='true';controls();if(next.authorized&&visible())void load();else message(next.authorized?'Abra Dispositivos para consultar los DVR.':'Información restringida. La vista de DVR requiere la autorización administrativa existente.');}else controls();},
  ensureLoaded(){if(!data&&!busy&&context.authorized&&visible())return load();},
  refresh(){return load();},destroy(){destroyed=true;generation++;controller?.abort();stop();listeners.forEach(remove=>remove());}};
}

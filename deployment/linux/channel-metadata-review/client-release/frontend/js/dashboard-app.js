import {runtimeLabel} from './monitoring-presentation.js';
import {InventoryApiError} from './inventory-api.js';
import {formatRecordingDate} from './recordings-presentation.js';
import {resultAge} from './diagnostics-app.js';
import {observationLabels,componentSummary} from './observation-presentation.js';
export const dashboardStates=observationLabels;
const reasons={icmp_reply:'Respuesta ICMP recibida; servicios, HDD, video y grabacion sin verificar',tcp_connected:'Servicio TCP disponible; HDD, video y grabacion sin verificar',never_checked:'Sin diagnósticos guardados',incomplete:'Diagnóstico sin finalizar',configuration_changed:'Observación de otra configuración',stale:'Observación antigua',no_connection:'Sin conexión observada',confirmed_problem:'Falla explícita observada',normal:'Resultado satisfactorio guardado',inconclusive:'Evidencia insuficiente'};
export function initializeDashboard({document,request,onDevice=()=>{},onIncidents=()=>{},refreshMs=30000,setTimer=setTimeout,clearTimer=clearTimeout,onRefresh=()=>{}}={}) {
  const find=id=>document.getElementById(id),view=find('dashboard'),listeners=[];
  let context={},identity='',generation=0,busy=false,destroyed=false,controller,timer,offset=0,total=0,branch=null,deviceOffset=0,deviceTotal=0,failures=0;
  function stopTimer(){if(timer!==undefined)clearTimer(timer);timer=undefined;}
  function visible(){return !view.hidden&&document.visibilityState!=='hidden';}
  function controls(){
    const allowed=context.authorized&&!busy&&!destroyed;
    find('dashboard-refresh').disabled=!allowed;find('dashboard-prev').disabled=!allowed||offset===0;find('dashboard-next').disabled=!allowed||offset+20>=total;
    find('dashboard-devices-prev').disabled=!allowed||deviceOffset===0;find('dashboard-devices-next').disabled=!allowed||deviceOffset+20>=deviceTotal;
    for(const id of ['dashboard-branch','dashboard-state','dashboard-incidents'])find(id).disabled=!allowed;
    find('dashboard-authorize').hidden=context.canWrite===true;view.setAttribute('aria-busy',String(busy));
  }
  function message(value,error=false){find('dashboard-message').textContent=value;find('dashboard-message').dataset.error=String(error);}
  function schedule(){stopTimer();if(!destroyed&&context.authorized&&visible()&&find('dashboard-auto').checked){timer=setTimer(()=>{timer=undefined;void load();},Math.min(120000,refreshMs*Math.max(1,2**failures)));timer?.unref?.();}}
  for(const value of ['partial','no_connection']){const select=find('dashboard-state');if(!Array.from(select.options).some(o=>o.value===value)){const option=document.createElement('option');option.value=value;option.textContent=dashboardStates[value];select.append(option);}}
  function clear(){find('dashboard-table').hidden=true;find('dashboard-list').replaceChildren();find('dashboard-devices').hidden=true;find('dashboard-device-list').replaceChildren();find('dashboard-updated').textContent='Sin actualización';find('dashboard-runtime').textContent='Estado del monitoreo sin consultar';find('dashboard-runtime').dataset.active='false';for(const id of ['branches','dvrs','monitored','incidents','cameras','hdd','devices','monitored-devices']){const node=find('dashboard-count-'+id);if(node)node.textContent='—';}}
  function cell(row,value){const td=document.createElement('td');td.textContent=value;row.append(td);return td;}
  function badge(row,state){const span=document.createElement('span');span.className='dashboard-state';span.dataset.state=state;span.textContent=dashboardStates[state]||dashboardStates.unverified;cell(row,'').append(span);}
  function button(row,label,data){const node=document.createElement('button');node.type='button';node.className='text-button';node.textContent=label;Object.assign(node.dataset,data);cell(row,'').append(node);}
  function dateCell(row,date){const td=cell(row,formatRecordingDate(date));const age=document.createElement('small');age.className='dashboard-age';age.textContent=resultAge(date);td.append(age);}
  async function action(work){
    if(!context.authorized||busy||destroyed)return;stopTimer();const current=++generation;controller=new AbortController();const signal=controller.signal,base=context.base,token=context.token;
    busy=true;controls();message('Leyendo datos guardados del servidor…');
    const call=route=>request(base,route,{token,signal});
    try{await work(call,()=>current===generation);if(current===generation){failures=0;message(total?'Datos guardados consultados. Las observaciones están fechadas; no representan video en vivo.':'No hay sucursales para estos filtros.');}}
    catch(error){if(current===generation){failures=Math.min(2,failures+1);clear();if(error.category==='database_unavailable')find('dashboard-runtime').textContent='Programador bloqueado · PostgreSQL no disponible; no se iniciarán nuevas verificaciones';message(error instanceof InventoryApiError?error.message:'No se pudo actualizar el panel. Verifique la conexión y reintente.',true);}}
    finally{if(current===generation){busy=false;controls();schedule();}}
  }
  function render(data){
    if(!Array.isArray(data.branches)||!Array.isArray(data.branch_options)||!data.summary||!data.runtime||!Number.isInteger(data.total))throw Error('Contract');
    total=data.total;find('dashboard-count-devices').textContent=String(data.summary.active_devices??data.summary.active_dvrs);find('dashboard-count-monitored-devices').textContent=String(data.summary.monitored_devices??data.summary.monitored_dvrs);
    for(const [id,key]of [['branches','registered_branches'],['dvrs','active_dvrs'],['monitored','monitored_dvrs'],['incidents','active_incidents'],['cameras','cameras_no_signal'],['hdd','hdd_failures']]){if(!Number.isInteger(data.summary[key]))throw Error('Contract');const node=find('dashboard-count-'+id);if(node)node.textContent=String(data.summary[key]);}
    find('dashboard-runtime').textContent=runtimeLabel(data.runtime).replace('Programador','Monitoreo');
    find('dashboard-runtime').dataset.active=String(data.runtime.active);find('dashboard-updated').textContent='Datos consultados: '+formatRecordingDate(data.generated_at)+' · Paraguay';
    const filter=find('dashboard-branch'),previous=filter.value;filter.replaceChildren();const all=document.createElement('option');all.value='';all.textContent='Todas las sucursales';filter.append(all);
    for(const item of data.branch_options){const option=document.createElement('option');option.value=String(item.number);option.textContent=String(item.number).padStart(2,'0')+' · '+item.name;filter.append(option);}filter.value=previous;
    const list=find('dashboard-list');list.replaceChildren();
    for(const item of data.branches){const row=document.createElement('tr');row.dataset.branchNumber=String(item.number);cell(row,String(item.number).padStart(2,'0'));cell(row,item.name);button(row,item.device_count===undefined?String(item.dvr_count)+' DVR':String(item.device_count)+' equipos',{dashboardBranch:String(item.number)});badge(row,item.state);for(const c of item.components||[]){const detail=document.createElement('small');detail.className='dashboard-age';detail.textContent=c.name+': '+componentSummary(c);row.lastElementChild.append(detail);}cell(row,(item.monitored_devices??item.monitored_dvrs)+' / '+(item.device_count??item.dvr_count));button(row,String(item.active_incidents)+' activas',{dashboardIncidents:String(item.number)});dateCell(row,item.last_checked_at);list.append(row);}
    find('dashboard-table').hidden=!data.branches.length;find('dashboard-page').textContent=total?(offset+1)+'–'+(offset+data.branches.length)+' de '+total:'0 sucursales';
  }
  async function renderDevices(call,current){
    const data=await call('/dashboard/branches/'+branch+'/devices?limit=20&offset='+deviceOffset);if(!current())return;
    if(!Array.isArray(data.devices)||!data.branch||!Number.isInteger(data.total))throw Error('Contract');deviceTotal=data.total;find('dashboard-devices').hidden=false;find('dashboard-device-title').textContent='Equipos · '+String(data.branch.number).padStart(2,'0')+' · '+data.branch.name;
    const list=find('dashboard-device-list');list.replaceChildren();
    for(const device of data.devices){const row=document.createElement('tr');button(row,device.name,{dashboardDevice:device.id,branch:String(branch)});cell(row,device.model||'No informado');badge(row,device.state);
      const td=cell(row,device.connection?.label||reasons[device.observation_reason]||'Sin verificar');if(device.connection?.message){const hint=document.createElement('small');hint.textContent=device.connection.message+' Causa sin determinar.';td.append(hint);}const observed=document.createElement('small');observed.className='dashboard-age';observed.textContent='Último resultado: '+dashboardStates[device.observed_state]+' · '+(device.source==='automatic'?'Automático':device.source==='manual'?'Manual':'Sin fuente');td.append(observed);const coverage=document.createElement('small');coverage.className='dashboard-age';coverage.textContent=componentSummary(device.components);td.append(coverage);
      cell(row,(device.monitoring_enabled?'Habilitado':'Deshabilitado')+' · '+device.interval_seconds/60+' min');button(row,String(device.active_incidents)+' activas',{dashboardDeviceIncidents:device.id,branch:String(branch),name:device.name});dateCell(row,device.last_checked_at);list.append(row);}
    find('dashboard-devices-empty').hidden=data.devices.length>0;find('dashboard-devices-page').textContent=deviceTotal?(deviceOffset+1)+'–'+(deviceOffset+data.devices.length)+' de '+deviceTotal:'0 equipos';
  }
  function load(){return action(async(call,current)=>{const query=new URLSearchParams({limit:'20',offset:String(offset)});for(const [id,key]of [['dashboard-branch','branch_number'],['dashboard-state','state'],['dashboard-incidents','incidents']])if(find(id).value)query.set(key,find(id).value);
    const data=await call('/dashboard?'+query);if(!current())return;render(data);if(branch!==null)await renderDevices(call,current);});}
  function hide(){view.hidden=true;find('dashboard-tab').removeAttribute('aria-current');generation++;controller?.abort();busy=false;stopTimer();controls();}
  function listen(target,event,handler){target.addEventListener(event,handler);listeners.push(()=>target.removeEventListener(event,handler));}
  listen(find('dashboard-tab'),'click',event=>{event.preventDefault();for(const id of ['branches','devices','incidents']){find(id).hidden=true;find(id+'-tab').removeAttribute('aria-current');}view.hidden=false;find('dashboard-tab').setAttribute('aria-current','page');if(context.authorized)void load();else message('Autorice la sesión administrativa en Dispositivos para consultar el panel.');});
  for(const id of ['branches-tab','devices-tab','incidents-tab'])listen(find(id),'click',hide);
  listen(find('dashboard-authorize'),'click',()=>{find('devices-tab').click();const details=find('inventory-auth-form').closest('details');if(details)details.open=true;find('inventory-token').focus();});
  listen(find('dashboard-refresh'),'click',()=>{void load();onRefresh();});listen(find('dashboard-auto'),'change',schedule);
  for(const id of ['dashboard-branch','dashboard-state','dashboard-incidents'])listen(find(id),'change',()=>{offset=0;branch=null;find('dashboard-devices').hidden=true;void load();});
  listen(find('dashboard-prev'),'click',()=>{offset=Math.max(0,offset-20);void load();});listen(find('dashboard-next'),'click',()=>{offset+=20;void load();});
  listen(find('dashboard-list'),'click',event=>{const node=event.target.closest('button');if(!node)return;if(node.dataset.dashboardBranch){branch=Number(node.dataset.dashboardBranch);deviceOffset=0;void action((call,current)=>renderDevices(call,current));}else if(node.dataset.dashboardIncidents)onIncidents({branch_number:Number(node.dataset.dashboardIncidents)});});
  listen(find('dashboard-device-list'),'click',event=>{const node=event.target.closest('button');if(!node)return;if(node.dataset.dashboardDevice)onDevice(node.dataset.dashboardDevice,Number(node.dataset.branch));else if(node.dataset.dashboardDeviceIncidents)onIncidents({branch_number:Number(node.dataset.branch),device_id:node.dataset.dashboardDeviceIncidents,device_name:node.dataset.name});});
  listen(find('dashboard-devices-prev'),'click',()=>{deviceOffset=Math.max(0,deviceOffset-20);void action((call,current)=>renderDevices(call,current));});listen(find('dashboard-devices-next'),'click',()=>{deviceOffset+=20;void action((call,current)=>renderDevices(call,current));});
  listen(document,'visibilitychange',()=>{if(!visible()){generation++;controller?.abort();busy=false;stopTimer();controls();}else if(context.authorized)void load();});
  return {load,hide,setContext(next){if(destroyed)return;const key=JSON.stringify([next.base,next.token,next.authorized]);context=next;if(identity!==key){identity=key;generation++;controller?.abort();busy=false;stopTimer();offset=0;total=0;branch=null;deviceTotal=0;clear();message(next.authorized?'Seleccione Panel general para consultar los datos guardados.':'Autorice la sesión administrativa en Dispositivos para consultar el panel.');if(next.authorized&&visible())void load();}controls();},destroy(){destroyed=true;generation++;controller?.abort();stopTimer();context={};listeners.forEach(remove=>remove());}};
}

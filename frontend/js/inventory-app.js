import {initializeBranchCameras} from './branch-cameras.js';
import {initializeDvrInventory} from './dvr-inventory.js';
import {initializeGlobalInterval} from './global-interval-app.js';
import {initializeAlerts} from './alerts-app.js';
import {createSignalEvidenceReader} from './signal-evidence.js';
import {createNativeAdmin,nativeAdminMessage} from './admin-native.js';
import {initializeNotifications} from './notifications-app.js';
import { initializeDashboard } from './dashboard-app.js';
import { initializeIncidents } from './incidents-app.js';
import { initializeMonitoring } from './monitoring-app.js';
import { initializeDiscovery } from './discovery-app.js';
import { initializeRecordings } from './recordings-app.js';
import { initializeDiagnostics } from './diagnostics-app.js';
import {formatRecordingDate} from './recordings-presentation.js';
import { readBackendUrl } from './backend-config.js';
import { getRuntimePolicy } from './runtime-policy.js';
import { getBranches } from './api.js';
import { initializeDeviceViews } from './device-views.js';
import { createInventoryApi, InventoryApiError } from './inventory-api.js';

const labels={dvr:'DVR',nvr:'NVR',camera:'Cámara',computer:'Computadora',ip_phone:'Teléfono IP',router:'Router',printer:'Impresora',gateway:'Gateway',other:'Otro equipo'};
const isRecorder=device=>['dvr','nvr'].includes(device?.device_type);
export function observationText(channel) {
  const state={normal:'Normal',signal_present:'Con señal',no_video:'Sin video',unverified:'Sin verificar'}[channel.last_video_state];
  const date=channel.last_checked_at?new Date(channel.last_checked_at):null;
  return state&&date&&!Number.isNaN(date.getTime())?`Histórico: ${state} · ${formatRecordingDate(channel.last_checked_at)}`:'Sin comprobaciones registradas';
}
export function initializeInventory({document,storage,policy=getRuntimePolicy(),request=createInventoryApi({policy}),fetchBranches=getBranches,nativeAdmin=createNativeAdmin(),setTimer=setTimeout,clearTimer=clearTimeout,confirm=message=>document.defaultView.confirm(message)}={}) {
  if(policy.development===true){nativeAdmin={available:false};if(!document.getElementById('development-mode')){const note=document.createElement('p');note.id='development-mode';note.className='message';note.textContent='DESARROLLO · SOLO LECTURA · Perfil independiente; no se utiliza la autorización DPAPI de producción.';document.querySelector('.module-nav').before(note);}}
  const find=selector=>document.querySelector(selector);
  const sharedSignalReader=policy.authenticationLab?createSignalEvidenceReader():undefined;
  const view=find('#devices'),branchView=find('#branches'),status=find('#inventory-message');
  const filter=find('#device-branch-filter'),list=find('#device-list'),form=find('#device-form'),channelForm=find('#channel-form');
  let base='',token='',canWrite=false,canReadProtected=false,canReadDashboard=false,editingEnabled=false,selected=null,devices=[],branches=[],channels=[],cameras=[];
  let offset=0,total=0,generation=0,authEpoch=0,active,loading=false,writing=false,destroyed=false;
  let nativeAttempted='',nativeBusy=false,nativeSaved=false,nativeExpiresAt=null,nativePaused=false,nativeTimer,nativePending,nativeFailures=0,nativeIssue='';
  function stopNativeTimer(){if(nativeTimer!==undefined)clearTimer(nativeTimer);nativeTimer=undefined;}
  const originalRequest=request;request=async(server,path,options={})=>{try{return await originalRequest(server,path,options);}catch(e){
   if(e.status===401&&e.category!=='authentication'&&options.token?.startsWith('lpsession_')&&server===base&&nativeAdmin.available&&!nativePaused&&!destroyed){
    if(token===options.token&&!nativeBusy){expire();nativeIssue='Renovando la sesión corta mediante la autorización protegida del equipo.';controls();}
    if(nativeBusy)await nativePending;else if(!token)await nativeAuthorization('restore');
    // Retry only a read, once. A write is never replayed automatically.
    if((options.method||'GET')==='GET'&&canWrite&&token!==options.token&&!options.signal?.aborted)return originalRequest(server,path,{...options,token});
   }throw e;}};
  async function nativeAuthorization(action='restore'){
   if(!nativeAdmin.available||!base||destroyed||action==='restore'&&nativePaused)return false;if(nativeBusy)return nativePending;
   const server=base,epoch=++authEpoch;nativeBusy=true;nativeIssue='Recuperando la sesión mediante la autorización protegida del equipo.';controls();
   nativePending=(async()=>{try{const value=await nativeAdmin[action](server);if(destroyed||server!==base||epoch!==authEpoch)return false;
    if(!value?.available){nativeSaved=false;nativePaused=true;expire();nativeIssue=policy.authenticationLab?'Inicie sesión en Dispositivos → Administración para administrar.':'Este equipo no tiene una autorización administrativa guardada. Autorícelo en Dispositivos.';find('#inventory-native-status').textContent=nativeIssue;return false;}
    if(!/^lpsession_[A-Za-z0-9_-]{43}$/.test(value.session_token||''))throw Error('INVALID_SERVER_RESPONSE');
    const access=await originalRequest(server,'/inventory/access',{token:value.session_token});if(destroyed||server!==base||epoch!==authEpoch)return false;if(!access.authenticated||!access.write_enabled)throw Error('AUTHORIZATION_REJECTED');
    token=value.session_token;canWrite=true;editingEnabled=true;nativeSaved=true;nativePaused=false;nativeExpiresAt=value.authorization_expires_at;
    find('#inventory-native-status').textContent=policy.authenticationLab?'Sesión administrativa persistente validada por el servidor.':'Equipo autorizado hasta '+formatRecordingDate(nativeExpiresAt)+' · Paraguay. Sesion corta validada por el servidor.';
    nativeFailures=0;nativeIssue='';stopNativeTimer();const expires=Date.parse(value.expires_at);nativeTimer=setTimer(()=>{nativeTimer=undefined;void nativeAuthorization('restore');},Number.isFinite(expires)?Math.max(1000,Math.min(12*60*1000,expires-Date.now()-60000)):12*60*1000);nativeTimer?.unref?.();return true;
   }catch(error){if(!destroyed&&server===base&&epoch===authEpoch){expire();nativeIssue=nativeAdminMessage(error);find('#inventory-native-status').textContent=nativeIssue;
    const code=typeof error==='string'?error:error?.message;nativePaused=['AUTHORIZATION_REJECTED','CLIENT_NOT_ALLOWED','SERVER_BINDING_MISMATCH','DPAPI_USER_MISMATCH','INVALID_AUTHORIZATION_FILE','SERVER_NOT_PROVISIONED','ADMIN_KEY_NOT_FOUND','ADMIN_KEY_AMBIGUOUS','LOCAL_STORAGE_PERMISSIONS'].includes(code);
    if(!nativePaused){const wait=[10000,30000,60000,300000][Math.min(nativeFailures++,3)];nativeTimer=setTimer(()=>{nativeTimer=undefined;void nativeAuthorization('restore');},wait);nativeTimer?.unref?.();}
   }return false;}
   finally{nativeBusy=false;nativePending=null;if(!destroyed){controls();if(server!==base&&base&&!nativePaused)queueMicrotask(()=>void nativeAuthorization('restore'));}}})();return nativePending;
  }
  const deviceViews=initializeDeviceViews({document,policy,onSelect:id=>{void detail(id);}});
  const pageSize=100;
  const diagnostics=initializeDiagnostics({document,request,confirm,onResult:observed});
  const incidents=initializeIncidents({document,request,confirm,setTimer,clearTimer,signalReader:sharedSignalReader,presentationClarity:policy.authenticationLab===true,ensureAuthorization:()=>nativeAuthorization('restore'),onDevice:async incident=>{
    if(!(canWrite||canReadProtected)||!/^\d+$/.test(String(incident.device_id)))return;
    dashboard.hide();find('#incidents').hidden=true;branchView.hidden=true;view.hidden=false;
    for(const id of ['incidents-tab','branches-tab','technical-directory-tab'])find('#'+id)?.removeAttribute('aria-current');
    find('#technical-directory').hidden=true;find('#devices-tab').setAttribute('aria-current','page');
    await detail(String(incident.device_id));if(String(selected?.id)!==String(incident.device_id))return;
    deviceViews.select('diagnostics');const host=find('#alerts-diagnostic-context');host.hidden=false;
    find('#alerts-diagnostic-target').textContent='Sucursal '+String(incident.branch_number).padStart(2,'0')+' · '+incident.device_name+(incident.channel_number?' · Canal '+String(incident.channel_number).padStart(2,'0'):'')+' · Incidencia '+incident.id;
    host.dataset.deviceId=String(incident.device_id);host.dataset.channel=incident.channel_number??'';
    const section=find('#diagnostic-'+(['clock','timezone'].includes(incident.problem_type)?'clock':incident.problem_type==='hdd'?'storage':incident.problem_type==='recording'?'incidents':'communication')+'-section');if(section)section.open=true;
    for(const row of find('#diagnostic-stored-channels').children){const match=incident.channel_number&&row.firstElementChild?.textContent==='Canal '+String(incident.channel_number).padStart(2,'0');row.classList.toggle('alert-channel-target',!!match);if(match)row.setAttribute('aria-label','Canal afectado por la incidencia seleccionada');else row.removeAttribute('aria-label');}
    host.scrollIntoView?.({block:'start'});
  }});
  const alerts=initializeAlerts({document,request,setTimer,clearTimer,includeActiveList:true,evidencePresentation:policy.authenticationLab===true,signalReader:sharedSignalReader,onOpen:filters=>{dashboard.hide();incidents.open(filters||{});}});
  const dashboard=initializeDashboard({document,request,presentationClarity:policy.authenticationLab===true,onBranch:number=>{const select=find('#branch-cameras-branch');if(select.value!==String(number)){select.value=String(number);select.dispatchEvent(new document.defaultView.Event('change'));}},onRefresh:()=>void alerts.load(),onDevice:async(id,branchNumber)=>{dashboard.hide();find('#incidents').hidden=true;branchView.hidden=true;view.hidden=false;for(const tab of ['branches-tab','incidents-tab'])find('#'+tab).removeAttribute('aria-current');find('#devices-tab').setAttribute('aria-current','page');offset=0;filter.value=String(branchNumber);const expected=generation+1;await load();if(!destroyed&&generation===expected)await detail(id);},onIncidents:filters=>{dashboard.hide();incidents.open(filters);}});
  const branchCameras=initializeBranchCameras({document,request,setTimer,clearTimer,onDevice:async(id,branchNumber)=>{dashboard.hide();find('#incidents').hidden=true;branchView.hidden=true;view.hidden=false;for(const tab of ['branches-tab','incidents-tab'])find('#'+tab).removeAttribute('aria-current');find('#devices-tab').setAttribute('aria-current','page');offset=0;filter.value=String(branchNumber);const expected=generation+1;await load();if(!destroyed&&generation===expected)await detail(id);},onIncidents:filters=>{dashboard.hide();incidents.open(filters);}});
  const notifications=initializeNotifications({document,request,onIncident:id=>{dashboard.hide();incidents.open({incident_id:id});}});
  const monitoring=initializeMonitoring({document,request,confirm});
  const globalInterval=initializeGlobalInterval({document,request,confirm,setTimer,clearTimer});
  const recordings=initializeRecordings({document,request,confirm});
  const discovery=initializeDiscovery({document,request,confirm,onRegistered:async result=>{await load();await detail(result.device.id);if(result.onboarding)message(result.onboarding.status==='ready'?'DVR registrado y configurado para diagnostico periodico. El motor central conserva su estado.':'DVR registrado; alta periodica pendiente de completar las condiciones del servidor. Consulte Monitoreo.');else if(result.manual_isapi_enabled)message('DVR habilitado para Verificar ahora y Verificar grabaciones.');}});
  const dvrInventory=initializeDvrInventory({document,request,setTimer,clearTimer,
    onSnapshot:report=>{if(selected&&!find('#devices-diagnostics-pane').hidden){const device=report.branches.flatMap(b=>b.devices).find(d=>String(d.id)===String(selected.id));if(device)void diagnostics.refreshStored(device.observation.check_id);}},
    onDevice:async id=>{if(loading||writing)return;await detail(id);if(!destroyed&&String(selected?.id)===String(id))deviceViews.select('diagnostics');},
    onAdd:async number=>{if(loading||writing)return;filter.value=String(number);offset=0;clearDetail();const expected=generation+1;await load();if(!destroyed&&canWrite&&generation===expected){deviceViews.select('administration');discovery.openForBranch(number);}}});
  const listeners=[];
  listen(find('#alerts-return'),'click',()=>{find('#alerts-diagnostic-context').hidden=true;incidents.returnToAlerts();});
  function listen(element,event,handler){element.addEventListener(event,handler);listeners.push(()=>element.removeEventListener(event,handler));}
  function message(text,error=false){status.textContent=text;status.dataset.error=String(error);}
  function errorMessage(error){return error instanceof InventoryApiError?error.message:'No se pudo completar la operación de inventario.';}
  function controls(){
    if(destroyed)return;
    const alertContext=find('#alerts-diagnostic-context');if(alertContext.dataset.deviceId&&String(selected?.id)!==alertContext.dataset.deviceId)alertContext.hidden=true;
    const canRead=canWrite||canReadProtected;deviceViews.setContext({selected,devices,authorized:canWrite,canRead});
    let readerNote=find('#reader-authorization-status');if(policy.development===true){if(!readerNote){readerNote=document.createElement('p');readerNote.id='reader-authorization-status';readerNote.className='message';readerNote.setAttribute('role','status');find('#development-mode').after(readerNote);}readerNote.textContent=canReadProtected?'Lector autorizado por el servidor · solo datos almacenados; sin permisos administrativos.':'Falta autorización de lectura exclusiva de Desarrollo. Las vistas protegidas permanecen restringidas.';}
    find('#inventory-native').hidden=!nativeAdmin.available;for(const id of ['inventory-native-enroll','inventory-native-check'])find('#'+id).disabled=!nativeAdmin.available||!base||nativeBusy;find('#inventory-native-revoke').disabled=!nativeAdmin.available||!base||nativeBusy||!nativeSaved;
    dashboard.setContext({base,token,authorized:canWrite||canReadDashboard,canWrite,retainData:!nativePaused,authorizationMessage:nativeIssue});
    alerts.setContext({base,token,authorized:canRead,canWrite,retainData:!nativePaused,authorizationMessage:nativeIssue});
    incidents.setContext({base,token,authorized:canRead,canWrite,branches,retainData:!nativePaused,authorizationMessage:nativeIssue});
    notifications.setContext({base,token,authorized:canRead,canWrite,branches});
    branchCameras.setContext({base,token,authorized:canRead,branches,retainData:!nativePaused,authorizationMessage:nativeIssue});
    monitoring.setContext({device:selected,base,token,authorized:canWrite&&!loading&&!writing});
    globalInterval.setContext({base,token,authorized:canWrite});
    dvrInventory.setContext({base,token,authorized:canRead,canWrite,actionsEnabled:!loading&&!writing,branchNumber:filter.value,selectedId:selected?.id,retainData:!nativePaused});
    diagnostics.setContext({device:selected,base,token,authorized:canRead,canWrite,retainData:!nativePaused,authorizationMessage:nativeIssue,development:policy.development});
    recordings.setContext({device:selected,base,token,authorized:canRead,canWrite,retainData:!nativePaused,authorizationMessage:nativeIssue});
    document.querySelectorAll('[data-inventory-write]').forEach(button=>{button.disabled=!canWrite||writing||loading;});
    find('#inventory-auth-status').textContent=policy.development===true?'Desarrollo en modo de solo lectura':canWrite?'Edición administrativa autorizada':editingEnabled?'Consulta disponible · Edición solo para administradores':'Consulta disponible · Edición no habilitada en el servidor';
    if(policy.development===true){find('#inventory-token').disabled=true;find('#inventory-auth-form').querySelector('button[type=submit]').disabled=true;}
    find('#inventory-logout').disabled=!token;
    find('#inventory-refresh').disabled=loading||writing;
    find('#inventory-prev').disabled=loading||writing||offset===0;
    find('#inventory-next').disabled=loading||writing||offset+pageSize>=total;
    discovery.setContext({device:selected,base,token,authorized:canWrite&&!loading&&!writing,branches,branchNumber:filter.value});
    if(selected?.lifecycle_status==='replaced')document.querySelectorAll('#device-detail [data-inventory-write], #device-admin-selection [data-inventory-write]').forEach(button=>button.disabled=true);
    view.setAttribute('aria-busy',String(loading||writing));
  }
  async function observed(check,deviceId){
    if(destroyed||!selected||String(selected.id)!==String(deviceId)||!check.finished_at||check.details.category==='configuration_changed')return;
    selected.last_checked_at=check.finished_at;
    for(const channel of channels){
      const observation=check.details.channels.find(item=>item.number===channel.channel_number);
      channel.last_video_state=['normal','signal_present','no_video'].includes(observation?.state)?observation.state:'unverified';channel.last_checked_at=check.finished_at;
      const button=[...find('#channel-list').querySelectorAll('[data-channel-id]')].find(node=>node.dataset.channelId===String(channel.id));
      if(button)button.closest('tr').children[4].textContent=observationText(channel);
    }
    message('Inventario actualizado con la observación manual fechada. No hay monitoreo en vivo.');
    if(check.details.channel_inventory&&(check.details.channel_inventory.added>0||check.details.channel_inventory.capacity_before!==check.details.channel_inventory.capacity_after)){
      const at=generation,server=base,device=selected;
      try{
        const [data,detail]=await Promise.all([request(server,'/devices/'+encodeURIComponent(deviceId)+'/channels'),request(server,'/devices/'+encodeURIComponent(deviceId))]);
        if(destroyed||at!==generation||selected!==device||base!==server)return;
        channels=data.channels;selected.channel_capacity=detail.device.channel_capacity;renderChannels();
        for(const fact of find('#device-facts').children)if(fact.querySelector('dt')?.textContent==='Canales')fact.querySelector('dd').textContent=selected.channel_capacity;
        controls();
      }catch(error){if(!destroyed&&at===generation&&selected===device)message('Diagnóstico guardado. No se pudo actualizar el inventario visible; vuelva a abrir el detalle.',true);}
    }
  }
  function rowCell(row,value){const cell=document.createElement('td');cell.textContent=value;row.append(cell);return cell;}
  function option(select,value,label){const node=document.createElement('option');node.value=value;node.textContent=label;select.append(node);}
  function renderBranches(){
    const previous=filter.value;
    filter.replaceChildren();option(filter,'','Todas las sucursales');
    const select=find('#device-branch');select.replaceChildren();
    for(const branch of branches){const label=`${String(branch.number).padStart(2,'0')} · ${branch.name}`;option(filter,String(branch.number),label);option(select,String(branch.number),label);}
    filter.value=previous;
  }
  function renderList(){
    list.replaceChildren();
    for(const device of devices){
      const row=document.createElement('tr');
      rowCell(row,String(device.branch_number).padStart(2,'0'));
      const cell=rowCell(row,'');const button=document.createElement('button');button.type='button';button.className='text-button';button.textContent=device.name;button.dataset.deviceId=String(device.id);cell.append(button);
      rowCell(row,labels[device.device_type]||device.device_type);rowCell(row,device.ip_address);rowCell(row,device.lifecycle_status==='replaced'?'Reemplazado · historial conservado':'Sin verificar');list.append(row);
    }
    find('#inventory-table').hidden=devices.length===0;
    find('#inventory-page').textContent=total?`${offset+1}–${offset+devices.length} de ${total}`:'0 dispositivos';
  }
  function renderChannels(){
      const body=find('#channel-list');body.replaceChildren();
      for(const channel of channels){
        const row=document.createElement('tr');rowCell(row,String(channel.channel_number));rowCell(row,channel.name||`Canal ${channel.channel_number}`);
        rowCell(row,channel.camera_name||'Sin cámara asociada');rowCell(row,'Sin verificar');rowCell(row,observationText(channel));
        const cell=rowCell(row,'');const button=document.createElement('button');button.type='button';button.className='secondary';button.textContent='Editar';button.dataset.channelId=String(channel.id);button.setAttribute('data-inventory-write','');cell.append(button);body.append(row);
      }
      find('#recorder-channels').hidden=!isRecorder(selected);
      find('#channel-empty').hidden=channels.length>0;
      find('#channel-table').hidden=channels.length===0;
  }
  function clearDetail(){selected=null;channels=[];find('#device-detail').hidden=true;form.hidden=true;channelForm.hidden=true;}
  function expire(){canReadProtected=false;stopNativeTimer();authEpoch++;token='';canWrite=false;find('#inventory-token').value='';}
  function currentBase(){try{return readBackendUrl(storage,policy);}catch{return '';}}
  async function load(){
    if(destroyed)return;
    const current=++generation;active?.abort();active=new AbortController();
    const configured=currentBase();
    if(configured!==base){base=configured;canReadDashboard=false;expire();clearDetail();offset=0;}
    if(!base){loading=false;devices=[];total=0;renderList();message('Configurá el servidor central antes de consultar el inventario.');controls();return;}
    if(nativeAdmin.available&&nativeAttempted!==base&&!nativePaused){nativeAttempted=base;loading=true;await nativeAuthorization('restore');if(current!==generation)return;}
    loading=true;message('Cargando dispositivos…');controls();
    try{
      const query=new URLSearchParams({limit:String(pageSize),offset:String(offset)});if(filter.value)query.set('branch_number',filter.value);
      const [data,branchData,access]=await Promise.all([
        request(base,`/devices?${query}`,{signal:active.signal}),fetchBranches(base,{policy,signal:active.signal}),
        request(base,'/inventory/access',{token,signal:active.signal})
      ]);
      if(current!==generation)return;
      if(!Array.isArray(data.devices)||!Number.isInteger(data.total)||!Array.isArray(branchData))throw new Error('Contract');
      devices=data.devices;total=data.total;branches=branchData;editingEnabled=access.write_enabled===true;canWrite=policy.development!==true&&!!token&&access.authenticated===true&&access.write_enabled===true&&access.read_only!==true;canReadDashboard=access.dashboard_read_enabled===true;canReadProtected=access.authenticated===true&&access.read_only===true&&access.write_enabled===false;
      renderBranches();renderList();find('#inventory-table').dataset.stale='false';find('#device-detail').dataset.stale='false';message(devices.length?'Inventario registrado. Los estados actuales no se han comprobado.':'No hay dispositivos registrados para esta selección.');
    }catch(error){if(current!==generation)return;if([401,403].includes(error?.status)){canWrite=false;canReadProtected=false;canReadDashboard=false;}if([401,403].includes(error?.status)){devices=[];total=0;renderList();clearDetail();}else {find('#inventory-table').dataset.stale='true';find('#device-detail').dataset.stale='true';}message(errorMessage(error)+([401,403].includes(error?.status)?'':' Se conserva la última consulta disponible, desactualizada.'),true);}
    finally{if(current===generation){loading=false;controls();if(!view.hidden)void dvrInventory.ensureLoaded();}}
  }
  async function detail(deviceId){
    if(destroyed)return;
    const current=++generation;active?.abort();active=new AbortController();loading=true;if(String(selected?.id)!==String(deviceId))clearDetail();message('Cargando detalle…');controls();
    try{
      const result=await request(base,`/devices/${encodeURIComponent(deviceId)}`,{signal:active.signal});
      const device=result.device;if(!device||!labels[device.device_type])throw new Error('Contract');
      let channelData={channels:[]},cameraData={devices:[]};
      if(isRecorder(device))[channelData,cameraData]=await Promise.all([
        request(base,`/devices/${encodeURIComponent(deviceId)}/channels`,{signal:active.signal}),
        request(base,`/devices?branch_number=${device.branch_number}&device_type=camera&limit=1000`,{signal:active.signal})
      ]);
      if(current!==generation)return;
      selected=device;channels=channelData.channels;cameras=cameraData.devices;find('#device-detail').dataset.stale='false';
      find('#device-detail').hidden=false;find('#device-detail-title').textContent=device.name;
      const info=find('#device-facts');info.replaceChildren();
      for(const [label,value] of [['Sucursal',device.branch_number],['Tipo',labels[device.device_type]],['Marca',device.manufacturer],['Modelo',device.model],['Firmware',device.firmware_version],['IP',device.ip_address],['Puerto',device.port],['Protocolo',device.protocol],['Canales',device.channel_capacity],['Inventario',device.lifecycle_status==='replaced'?'Reemplazado / inactivo':'Activo'],['Equipo anterior',device.previous_device_id],['Reemplazado por',device.replaced_by_device_id],['Último estado registrado',device.last_checked_at?(device.last_recorded_status==='online'?'Disponible':device.last_recorded_status==='offline'?'Sin conexión':'Sin verificar')+' · '+formatRecordingDate(device.last_checked_at):'Sin verificar'],['Monitoreo',device.enabled?'Habilitado en inventario':'Deshabilitado']]){
        const item=document.createElement('div');const term=document.createElement('dt');term.textContent=label;const description=document.createElement('dd');description.textContent=value??'No informado';item.append(term,description);info.append(item);
      }
      renderChannels();
      message('Detalle del inventario. Las comprobaciones requieren la acción Verificar ahora.');
    }catch(error){if(current===generation){if([401,403].includes(error?.status)){clearDetail();canReadProtected=false;canWrite=false;}else find('#device-detail').dataset.stale='true';message(errorMessage(error),true);}}
    finally{if(current===generation){loading=false;controls();if(String(selected?.id)===String(deviceId)&&(canWrite||canReadProtected))await diagnostics.openStored();}}
  }
  function deviceEditor(device=null){
    if(!canWrite||device?.lifecycle_status==='replaced')return;
    const editorHost=find(device?'#admin-device-editor-host':'#admin-registration-editor-host');if(editorHost&&form.parentElement!==editorHost)editorHost.append(form);
    form.reset();form.hidden=false;channelForm.hidden=true;
    find('#device-editor-title').textContent=device?'Editar dispositivo':'Registrar dispositivo';
    find('#device-id').value=device?.id||'';
    const fields={name:'device-name',branch_number:'device-branch',device_type:'device-type',manufacturer:'device-manufacturer',model:'device-model',ip_address:'device-ip',port:'device-port',protocol:'device-protocol',channel_capacity:'device-capacity'};
    for(const [key,field] of Object.entries(fields))if(device?.[key]!=null)find('#'+field).value=String(device[key]);
    if(!device&&filter.value)find('#device-branch').value=filter.value;
    capacityControl();find('#device-name').focus();
  }
  function capacityControl(){const enabled=['dvr','nvr'].includes(find('#device-type').value);find('#device-capacity').disabled=!enabled;if(!enabled)find('#device-capacity').value='';}
  function channelEditor(channel=null){
    if(!canWrite||!isRecorder(selected)||selected.lifecycle_status==='replaced')return;
    channelForm.reset();channelForm.hidden=false;form.hidden=true;find('#channel-id').value=channel?.id||'';
    find('#channel-number').value=channel?.channel_number||'';find('#channel-name').value=channel?.name||'';
    const select=find('#channel-camera');select.replaceChildren();option(select,'','Sin cámara asociada');
    for(const camera of cameras)option(select,String(camera.id),`${camera.name} · ${camera.ip_address}`);
    select.value=channel?.camera_device_id||'';find('#channel-number').focus();
  }
  async function write(action){
    if(policy.development===true||destroyed||!canWrite||writing)return;const current=generation;writing=true;controls();
    try{await action();}
    catch(error){if(current===generation){if(error instanceof InventoryApiError&&[401,403,503].includes(error.status)&&!(error.status===401&&nativeAdmin.available))expire();message(errorMessage(error),true);}}
    finally{writing=false;controls();}
  }
  listen(find('#devices-tab'),'click',event=>{event.preventDefault();find('#incidents').hidden=true;find('#incidents-tab').removeAttribute('aria-current');branchView.hidden=true;view.hidden=false;find('#devices-tab').setAttribute('aria-current','page');find('#branches-tab').removeAttribute('aria-current');void load();});
  listen(find('#branches-tab'),'click',event=>{event.preventDefault();find('#incidents').hidden=true;find('#incidents-tab').removeAttribute('aria-current');view.hidden=true;branchView.hidden=false;find('#branches-tab').setAttribute('aria-current','page');find('#devices-tab').removeAttribute('aria-current');});
  listen(find('#inventory-refresh'),'click',()=>{void load();dvrInventory.refresh();});
  listen(filter,'change',()=>{offset=0;if(selected&&filter.value&&String(selected.branch_number)!==filter.value)clearDetail();void load();});
  listen(find('#inventory-prev'),'click',()=>{offset=Math.max(0,offset-pageSize);clearDetail();void load();});
  listen(find('#inventory-next'),'click',()=>{offset+=pageSize;clearDetail();void load();});
  listen(list,'click',event=>{const target=event.target.closest('[data-device-id]');if(target){deviceViews.select('diagnostics');void detail(target.dataset.deviceId);}});
  listen(find('#channel-list'),'click',event=>{const target=event.target.closest('[data-channel-id]');if(target)channelEditor(channels.find(channel=>String(channel.id)===target.dataset.channelId));});
  listen(find('#inventory-native-enroll'),'click',()=>{if(confirm('¿Autorizar este equipo Windows durante 30 dias? La autorizacion se cifra para su usuario y puede revocarse en el servidor.'))void nativeAuthorization('enroll');});
  listen(find('#inventory-native-check'),'click',()=>{nativePaused=false;void nativeAuthorization('restore');});
  listen(find('#inventory-native-revoke'),'click',()=>{if(!nativeSaved||nativeBusy||!confirm('¿Revocar la autorizacion guardada de este equipo? La edicion dejara de estar disponible hasta una nueva autorizacion.'))return;const server=base,at=generation;nativeBusy=true;controls();void nativeAdmin.revoke(server).then(()=>{if(at!==generation||server!==base)return;nativeSaved=false;nativePaused=true;expire();find('#inventory-native-status').textContent='Autorizacion del equipo revocada en el servidor y eliminada localmente.';}).catch(error=>{if(at===generation)find('#inventory-native-status').textContent=nativeAdminMessage(error);}).finally(()=>{nativeBusy=false;controls();});});
  listen(find('#inventory-auth-form'),'submit',event=>{event.preventDefault();if(policy.development===true){find('#inventory-token').value='';message('Desarrollo en modo de solo lectura. No se aceptan credenciales administrativas.',true);return;}const candidate=find('#inventory-token').value.trim();find('#inventory-token').value='';
    if(!base){message('Configurá primero el servidor.',true);return;}
    const current=generation,authRequest=++authEpoch;
    void request(base,'/inventory/access',{token:candidate}).then(access=>{if(current!==generation||authRequest!==authEpoch)return;if(!candidate||!access.authenticated||!access.write_enabled)throw new InventoryApiError(401,'La autorización no es válida o la edición no está habilitada.');token=candidate;canWrite=true;editingEnabled=true;message('Edición autorizada para esta sesión.');controls();}).catch(error=>{if(current===generation&&authRequest===authEpoch){expire();message(errorMessage(error),true);controls();}});
  });
  listen(find('#inventory-logout'),'click',()=>{nativePaused=true;expire();form.hidden=true;channelForm.hidden=true;message('Autorización eliminada de esta sesión.');controls();});
  listen(find('#device-new'),'click',()=>deviceEditor());
  listen(find('#device-edit'),'click',()=>deviceEditor(selected));
  listen(find('#device-type'),'change',capacityControl);
  listen(find('#device-cancel'),'click',()=>{form.hidden=true;});
  listen(find('#channel-new'),'click',()=>channelEditor());
  listen(find('#channel-cancel'),'click',()=>{channelForm.hidden=true;});
  listen(form,'submit',event=>{event.preventDefault();void write(async()=>{
    const at=generation;
    const field=id=>find('#'+id).value.trim(),number=id=>field(id)?Number(field(id)):null;
    const body={branch_number:Number(field('device-branch')),name:field('device-name'),device_type:field('device-type'),manufacturer:field('device-manufacturer')||null,model:field('device-model')||null,ip_address:field('device-ip'),port:number('device-port'),protocol:field('device-protocol')||null,channel_capacity:number('device-capacity')};
    const deviceId=field('device-id');
    const result=await request(base,'/devices'+(deviceId?'/'+encodeURIComponent(deviceId):''),{method:deviceId?'PATCH':'POST',body,token});if(at!==generation)return;form.hidden=true;
    const refresh=generation+1;await load();if(!destroyed&&generation===refresh)await detail(result.device.id);
  });});
  listen(channelForm,'submit',event=>{event.preventDefault();void write(async()=>{
    const at=generation;
    const channelId=find('#channel-id').value,deviceId=selected.id;
    const body={channel_number:Number(find('#channel-number').value),name:find('#channel-name').value.trim()||null,camera_device_id:find('#channel-camera').value||null};
    await request(base,`/devices/${encodeURIComponent(deviceId)}/channels${channelId?'/'+encodeURIComponent(channelId):''}`,{method:channelId?'PATCH':'POST',body,token});if(at!==generation)return;channelForm.hidden=true;await detail(deviceId);
  });});
  const registerBranches=find('#inventory-register-branches');
  if(registerBranches)listen(registerBranches,'click',()=>{
    if(!canWrite||!confirm('¿Registrar las sucursales faltantes del 01 al 65? Se conservarán las existentes. No se crearán dispositivos ni se habilitará monitoreo.'))return;
    void write(async()=>{const at=generation;await request(base,'/inventory/branches',{method:'POST',token,body:{confirm:'REGISTER_BRANCHES_01_65'}});if(at!==generation)return;clearDetail();await load();message('Sucursales disponibles. Registre cada DVR con su IP real; el monitoreo permanece bajo control administrativo.');});
  });
  listen(find('#inventory-pilots'),'click',()=>{if(!canWrite||!confirm('¿Registrar los DVR de las sucursales 35 y 65 y sus cuatro posiciones de canal? No se crearán cámaras ni se contactarán equipos.'))return;void write(async()=>{const at=generation;await request(base,'/inventory/pilots',{method:'POST',token,body:{confirm:'REGISTER_PILOTS'}});if(at!==generation)return;clearDetail();await load();});});
  listen(document,'backend-config-changed',()=>{generation++;active?.abort();base='';nativeAttempted='';nativeSaved=false;nativePaused=false;canReadDashboard=false;expire();clearDetail();devices=[];total=0;offset=0;loading=false;renderList();controls();if(!view.hidden)void load();});
  if(policy.authenticationLab)listen(document,'persistent-auth-changed',async()=>{nativePaused=false;nativeAttempted='';expire();await nativeAuthorization('restore');await load();});
  controls();
  return {load,detail,destroy(){deviceViews.destroy();dvrInventory.destroy();globalInterval.destroy();branchCameras.destroy();alerts.destroy();notifications.destroy();dashboard.destroy();incidents.destroy();monitoring.destroy();discovery.destroy();recordings.destroy();diagnostics.destroy();destroyed=true;generation++;active?.abort();expire();listeners.forEach(remove=>remove());}};
}

import {channelMetadataText} from './channel-metadata.js';
import {observationLabels,componentSummary} from './observation-presentation.js';
import { InventoryApiError } from './inventory-api.js';
import {formatRecordingDate} from './recordings-presentation.js';
import {storedClock} from './clock-presentation.js';
import {storedDiagnosticSummary} from './diagnostic-presentation.js';
const states={normal:'Normal',no_video:'Sin video',no_connection:'Sin conexión',error:'Error',unverified:'No disponible / Sin verificar'};
const channelStates={normal:'Con señal',signal_present:'Con señal',no_video:'Sin señal',unverified:'Sin verificar',no_connection:'Sin conexión'};
export function summarizeSignals(channels=[]){
  const summary={total:channels.length,signal_present:0,no_video:0,unverified:0};
  for(const channel of channels){if(['signal_present','normal'].includes(channel.state))summary.signal_present++;else if(channel.state==='no_video')summary.no_video++;else summary.unverified++;}
  return summary;
}
const categories={authentication:'Autenticación rechazada por el DVR.',unsupported:'El dispositivo no admite esta consulta.',timeout:'Tiempo de espera agotado.',no_connection:'No se pudo establecer conexión con el DVR.',invalid_response:'El equipo devolvió una respuesta no válida.',device_error:'El dispositivo informó un error.',tls:'No se pudo validar el certificado del DVR.',configuration_changed:'La configuración cambió durante la verificación.',interrupted:'Verificación interrumpida sin resultado definitivo.'};
export function resultAge(value,now=Date.now()){
  const time=new Date(value).getTime();if(!value||!Number.isFinite(time))return 'Sin verificación registrada';
  const seconds=Math.floor((now-time)/1000);if(seconds<0)return 'Fecha posterior al reloj local';
  return seconds<60?'Hace '+seconds+' s':seconds<3600?'Hace '+Math.floor(seconds/60)+' min':seconds<86400?'Hace '+Math.floor(seconds/3600)+' h':'Hace '+Math.floor(seconds/86400)+' días';
}
export function initializeDiagnostics({document,request,onResult=()=>{},confirm=message=>document.defaultView.confirm(message)}={}) {
  const find=id=>document.getElementById(id),panel=find('diagnostic-panel');
  let context={},identity='',generation=0,controller,busy=false,destroyed=false,offset=0,total=0,stored=null,historyLoaded=false;
  function summary(stale=false){const value=storedDiagnosticSummary(stored,stored&&context.authorized?storedClock(document,context.device?.id):null);const root=find('diagnostic-summary');root.dataset.stale=String(stale||!value.fresh);root.dataset.checkId=String(stored?.diagnostic?.observation?.id||'');text('diagnostic-assessment',value.label);find('diagnostic-assessment').dataset.state=value.state;
    for(const key of ['communication','cameras','hdd','clock']){text('diagnostic-summary-'+key,value[key]);text('diagnostic-summary-'+key+'-note',key==='clock'?(value.clockAt?'Comprobada: '+formatRecordingDate(value.clockAt)+(value.clockPending?' · Pendiente de confirmación':''):'Sin comprobación horaria disponible'):(value.at?'Observada: '+formatRecordingDate(value.at):'Sin observación válida disponible'));}
    text('diagnostic-clock-details',value.clockDetail);text('diagnostic-last','Última comprobación: '+formatRecordingDate(value.at)+' · '+resultAge(value.at)+(stale?' · Datos desactualizados':!value.fresh?' · Sin evidencia vigente':' · Resultado guardado, no en vivo'));
  }
  function text(id,value){find(id).textContent=value;}
  function message(value,error=false){text('diagnostic-message',value);find('diagnostic-message').dataset.error=String(error);}
  function controls(){if(destroyed)return;find('diagnostic-credentials-save').disabled=context.canWrite===false||!context.authorized||busy||context.device?.lifecycle_status!=='active';find('diagnostic-overview').disabled=!context.authorized||busy;find('diagnostic-run').disabled=context.canWrite===false||!context.authorized||busy||context.device?.lifecycle_status==='replaced';find('diagnostic-history').disabled=!context.authorized||busy;find('diagnostic-older').disabled=!context.authorized||busy||offset+20>=total;find('diagnostic-older').hidden=!historyLoaded||offset+20>=total;text('diagnostic-action-note',context.canWrite===false?'DESARROLLO · SOLO LECTURA. Puede consultar resultados e historial. La ejecución de diagnósticos manuales está bloqueada.':'Las verificaciones manuales requieren autorización administrativa vigente. Consultar el estado guardado no contacta al DVR.');panel.setAttribute('aria-busy',String(busy));}
  function state(node,value){node.textContent=states[value]||states.unverified;node.dataset.state=value||'unverified';}
  function errorText(error){return error instanceof InventoryApiError?error.message:'No se pudo completar la consulta de diagnóstico.';}
  function clear(){stored=null;historyLoaded=false;find('diagnostic-password').value='';find('diagnostic-username').value='';find('diagnostic-overview-result').hidden=true;find('diagnostic-overview-message').textContent='';find('diagnostic-result').hidden=true;find('diagnostic-history-list').replaceChildren();find('diagnostic-channel-list').replaceChildren();offset=0;total=0;summary();}
  function render(check,historical=false){
    find('diagnostic-history-section').open=true;
    find('diagnostic-result').hidden=false;
    const finished=check.finished_at,details=check.details||{};
    const date=finished?new Date(finished):null,valid=date&&!Number.isNaN(date.getTime());
    text('diagnostic-date',(historical?'Histórico · '+(details.source==='automatic'?'Automática · ':'Manual · '):details.source==='automatic'?'Resultado de verificación automática · ':'Resultado de verificación manual · ')+(valid?formatRecordingDate(finished):'Sin finalizar')+' · '+resultAge(finished));
    text('diagnostic-duration',Number.isInteger(check.latency_ms)?'Duración: '+check.latency_ms+' ms':'Sin duración final registrada');
    state(find('diagnostic-device-state'),finished?details.device?.state:'unverified');state(find('diagnostic-hdd-state'),finished?details.storage?.state:'unverified');
    const notes=[];
    if(!finished)notes.push(check.interrupted?categories.interrupted:'La verificación aún no tiene un resultado definitivo.');
    if(check.configuration_matches===false)notes.push('Resultado de una configuración anterior del equipo.');
    if(categories[details.category])notes.push(categories[details.category]);
    if(details.kind==='connectivity'){notes.push('Solo conectividad TCP/ICMP: no se comprobaron autenticacion, HDD, camaras ni grabaciones.');text('diagnostic-device-state',details.device?.state==='normal'?'Disponible (solo conectividad)':'Sin verificar diagnostico ISAPI');find('diagnostic-device-state').dataset.state='unverified';}
    if(details.kind!=='connectivity'&&details.device?.state==='normal'&&!details.device.authenticated)notes.push('El endpoint respondió sin exigir autenticación; la autenticación no quedó comprobada.');
    if(categories[details.channels_category])notes.push('Canales: '+categories[details.channels_category]);
    if(categories[details.storage?.category])notes.push('HDD: '+categories[details.storage.category]);
    const hddEvents=details.storage?.hdd_events;
    if(hddEvents?.state==='verified'&&hddEvents.complete){const failures=(hddEvents.events||[]).filter(e=>e.state==='failure');if(failures.length)notes.push('Error HDD confirmado por evento ISAPI: '+failures.map(e=>({read_write_error:'Error de lectura/escritura',disk_error:'Falla de disco',storage_error:'Error de almacenamiento'}[e.code]||'Falla de disco')+' · '+formatRecordingDate(e.event_at)).join('; ')+'. El estado puntual «Normal» no cierra esta incidencia.');else notes.push('Registro de eventos HDD consultado sin errores de disco en el intervalo informado.');}
    else if(hddEvents)notes.push('Eventos HDD: No verificable'+(hddEvents.reason?(' · '+(categories[hddEvents.reason]||'Consulta no compatible o incompleta')):'.'));
    if(details.channels_method==='video_inputs')notes.push('Se utilizó un método ISAPI compatible con este modelo de DVR. Los formatos confirmados indican señal de entrada; esta consulta no informa grabación.');
    text('diagnostic-notes',notes.join(' '));
    const disks=details.storage?.disks||[];
    const eventFailure=(hddEvents?.events||[]).some(e=>e.state==='failure');
    const hddState=find('diagnostic-hdd-state');if(eventFailure){hddState.textContent='Error confirmado';hddState.dataset.state='error';}else if(details.storage?.state==='normal'&&(!hddEvents||hddEvents.state!=='verified'||!hddEvents.complete)){hddState.textContent='Normal · eventos HDD no verificables';hddState.dataset.state='unverified';}
    text('diagnostic-disks',disks.map(d=>'HDD '+d.id+': '+(states[d.state]||states.unverified)+(d.capacity!==null&&d.capacity!==undefined?' · Capacidad informada: '+d.capacity:'')+(d.free_space!==null&&d.free_space!==undefined?' · Espacio libre informado: '+d.free_space:'')).join(' | '));
    const summary=summarizeSignals(details.channels||[]);
    text('diagnostic-signal-summary','Resumen observado ('+summary.total+' canales informados): Con señal: '+summary.signal_present+' · Sin señal: '+summary.no_video+' · Sin verificar: '+summary.unverified+'.');
    const body=find('diagnostic-channel-list');body.replaceChildren();
    for(const channel of details.channels||[]){const row=document.createElement('tr');for(const value of ['Canal '+String(channel.number).padStart(2,'0'),channelStates[channel.state]||channelStates.unverified,channel.record===1?'Sí':channel.record===0?'No':'No informado']){const cell=document.createElement('td');cell.textContent=value;row.append(cell);}if(channel.legacy_metadata){const extra=document.createElement('small');extra.textContent=channelMetadataText(channel);row.children[1].append(extra);}body.append(row);}
    find('diagnostic-channel-empty').hidden=body.children.length>0;
  }
  async function overview(){
    if(!context.authorized||busy||destroyed)return;const current=++generation;controller?.abort();controller=new AbortController();busy=true;controls();text('diagnostic-overview-message','Leyendo exclusivamente datos guardados; no se contacta al DVR.');
    try{const data=await request(context.base,'/devices/'+context.device.id+'/diagnostic-overview',{token:context.token,signal:controller.signal});if(current!==generation)return;if(data.read_only!==true||data.network_requests!==0||!data.readiness||!data.identity)throw Error('Contract');
      stored=data;summary();renderStoredChannels(data);const reasons={secure_channel_missing:'Falta HTTPS o una VPN aprobada por el servidor.',https_target_not_authorized:'El destino ISAPI no esta autorizado en el servidor.',credentials_missing:'No hay credenciales configuradas.',credentials_not_validated:'Las credenciales no pudieron validarse para este destino.',device_inactive:'El equipo esta retirado o reemplazado.'};
      text('diagnostic-readiness',data.readiness.status==='blocked'?'Diagnostico ISAPI bloqueado. '+data.readiness.reasons.map(r=>reasons[r]||'Requiere revision administrativa.').join(' '):'Preparacion local completa; transporte '+(data.readiness.transport_protection==='approved_vpn'?'VPN aprobada por el responsable':'HTTPS')+'. Falta validar autenticacion mediante una consulta manual autorizada.');
      const info=find('diagnostic-identity');info.replaceChildren();const append=(label,value)=>{const div=document.createElement('div'),dt=document.createElement('dt'),dd=document.createElement('dd');dt.textContent=label;dd.textContent=value??'Sin verificar';div.append(dt,dd);info.append(div);};
      if(data.assessment){append('Estado observado',observationLabels[data.assessment.state]||'Sin verificar');append('Componentes',componentSummary(data.assessment.components));}
      const identity=data.identity.values;append('Origen',data.identity.source==='stored_isapi'?'Observacion ISAPI historica':'Inventario; no validado contra el DVR');for(const [label,key] of [['Marca','manufacturer'],['Modelo','model'],['Serie','serial_number'],['Firmware','firmware_version']])append(label,identity[key]);append('Fecha de observacion',formatRecordingDate(data.identity.observation?.observed_at));append('Tiempo de funcionamiento','Sin verificar');append('Hora del DVR',data.identity.dvr_clock?formatRecordingDate(data.identity.dvr_clock.time_utc)+' · Paraguay; zona informada '+(data.identity.dvr_clock.time_zone||'no informada')+' · observado '+formatRecordingDate(data.identity.dvr_clock.observed_at):'Sin verificar');
      const storage=data.diagnostic.storage;append('Conectividad',data.connectivity?data.connectivity.method+' · '+(states[data.connectivity.state]||states.unverified)+' · '+data.connectivity.latency_ms+' ms · '+formatRecordingDate(data.connectivity.observation?.observed_at)+' · Solo conectividad, sin HDD/video/grabacion':'Sin verificar');
      const eventMonitor=storage.hdd_event_monitoring||{state:'unverified'};const eventText=eventMonitor.state==='error_confirmed'?'Error HDD confirmado · '+formatRecordingDate(eventMonitor.active_event?.event_at)+'; estado normal del disco no cierra la incidencia.':eventMonitor.state==='normal'?'Eventos HDD consultados; sin fallas en la ventana verificada.':'Eventos HDD: No verificable'+(eventMonitor.reason?' · '+(categories[eventMonitor.reason]||'consulta incompatible'):'');
      text('diagnostic-overview-storage','HDD: '+(states[storage.state]||states.unverified)+' · '+eventText+' · '+(storage.disks||[]).map(d=>'Disco '+d.id+': '+(states[d.state]||states.unverified)+' · capacidad '+(d.capacity??'no informada')+' · libre '+(d.free_space??'no informado')).join(' | ')+' · Unidades y salud requieren evidencia del firmware; espacio cero no prueba daño físico.');
      text('diagnostic-overview-recordings',data.recordings.observation?'Grabaciones: observacion historica '+formatRecordingDate(data.recordings.observation.observed_at)+' · periodo '+(data.recordings.period||'no informado')+'. Consulte el historial para resultados por canal. No se infieren interrupciones sin cobertura completa ni politica de grabacion continua.':'Grabaciones: Sin verificar. La ausencia por deteccion de movimiento no confirma una falla.');
      text('diagnostic-overview-events','Eventos y tiempo de funcionamiento: Sin verificar; no se consultaron en esta vista. Un evento inactive no confirma video normal.');
      const incidents=find('diagnostic-overview-incidents');incidents.replaceChildren();for(const i of data.incidents){const li=document.createElement('li');li.textContent=i.title+' · '+({open:'Abierta',in_progress:'En seguimiento',resolved:'Resuelta'}[i.status]||i.status)+' · apertura '+formatRecordingDate(i.opened_at)+' · recuperacion '+formatRecordingDate(i.resolved_at);incidents.append(li);}find('diagnostic-overview-result').hidden=false;find('diagnostic-overview-result').dataset.stale='false';text('diagnostic-overview-message','Datos consultados: '+formatRecordingDate(data.generated_at)+' · Paraguay. Observaciones historicas; esta accion no ejecuta ISAPI.');
    }catch(error){if(current===generation){if([401,403].includes(error.status)){stored=null;find('diagnostic-overview-result').hidden=true;}summary(true);find('diagnostic-overview-result').dataset.stale='true';text('diagnostic-overview-message',errorText(error)+' Los datos anteriores, si están disponibles, pueden estar desactualizados.');}}finally{if(current===generation){busy=false;controls();}}
  }
  async function history(nextOffset=offset){
    if(!context.authorized||busy||destroyed)return;const current=++generation;controller?.abort();controller=new AbortController();busy=true;message('Consultando historial del servidor…');controls();
    try{
      const data=await request(context.base,'/devices/'+context.device.id+'/checks?limit=20&offset='+nextOffset,{token:context.token,signal:controller.signal});if(current!==generation)return;
      if(!Array.isArray(data.checks)||!Number.isInteger(data.total))throw new Error('Contract');total=data.total;offset=nextOffset;historyLoaded=true;find('diagnostic-history-section').open=true;
      const list=find('diagnostic-history-list');list.replaceChildren();
      for(const check of data.checks){const item=document.createElement('li'),button=document.createElement('button');button.type='button';button.className='text-button';button.textContent=formatRecordingDate(check.started_at)+' · '+(check.details?.source==='automatic'?'Automática':'Manual')+' · '+(check.interrupted?'Interrumpida':check.finished_at?'Finalizada':'Sin finalizar');button.addEventListener('click',()=>render(check,true));item.append(button);list.append(item);}
      if(data.checks[0])render(data.checks[0],true);
      message(data.checks.length?'Historial de verificaciones manuales y automáticas. Ningún resultado es monitoreo en vivo.':'No hay verificaciones registradas.');
    }catch(error){if(current===generation)message(errorText(error),true);}finally{if(current===generation){busy=false;controls();}}
  }
  async function run(){
    if(context.canWrite===false||!context.authorized||busy||destroyed||!confirm('¿Ejecutar ahora consultas ISAPI de solo lectura a este DVR? No se activará monitoreo periódico.'))return;
    const current=++generation;controller?.abort();controller=new AbortController();busy=true;clear();message('Verificación en curso: conexión, autenticación, canales y HDD…');controls();
    try{
      const data=await request(context.base,'/devices/'+context.device.id+'/diagnostics',{method:'POST',body:{confirm:'RUN_MANUAL_ISAPI'},token:context.token,signal:controller.signal,timeoutMs:30000});if(current!==generation)return;
      if(!data.check||!data.check.details)throw new Error('Contract');render(data.check);onResult(data.check,context.device.id);text('diagnostic-last','Última verificación: '+formatRecordingDate(data.check.finished_at)+' · '+resultAge(data.check.finished_at));message('Verificación finalizada. El resultado corresponde a la fecha indicada; no hay monitoreo en vivo.');
    }catch(error){if(current===generation)message(errorText(error)+' El servidor puede seguir terminando una operación ya iniciada; consulte el historial antes de reintentar.',true);}finally{if(current===generation){busy=false;controls();}}
  }
  async function saveCredentials(event){
    event.preventDefault();if(context.canWrite===false||!context.authorized||busy||destroyed||context.device?.lifecycle_status!=='active')return;
    if(!context.base?.startsWith('https://')){message('Las credenciales requieren HTTPS hacia el servidor.',true);return;}
    if(!confirm('¿Guardar las credenciales cifradas exclusivamente en el servidor para este DVR?'))return;
    const body={username:find('diagnostic-username').value,password:find('diagnostic-password').value};
    find('diagnostic-password').value='';find('diagnostic-username').value='';
    const current=++generation;controller?.abort();controller=new AbortController();busy=true;controls();message('Guardando credenciales de forma segura…');
    try{const result=await request(context.base,'/devices/'+context.device.id+'/credentials',{method:'POST',body,token:context.token,signal:controller.signal});if(current!==generation)return;if(result.configured!==true)throw Error('Contract');message('Credenciales guardadas cifradas en el servidor. Todavia no se comprobo la autenticacion: ejecute Verificar ahora.');}
    catch(error){if(current===generation)message(errorText(error),true);}finally{body.password='';body.username='';if(current===generation){busy=false;controls();}}
  }
  find('diagnostic-credentials-form').addEventListener('submit',saveCredentials);
  function renderStoredChannels(data){text('diagnostic-stored-communication',storedDiagnosticSummary(data,storedClock(document,context.device?.id)).communication+' · '+formatRecordingDate(data.diagnostic?.observation?.observed_at));const list=find('diagnostic-stored-channels');list.replaceChildren();for(const channel of data.diagnostic?.channels||[]){const row=document.createElement('tr');for(const value of ['Canal '+String(channel.number).padStart(2,'0'),channel.enabled===false?'Deshabilitado (observado)':channelStates[channel.state]||'Sin verificar',channel.record_reported===1?'Sí (informada)':channel.record_reported===0?'No (informada)':'No informado',channelMetadataText(channel)]){const td=document.createElement('td');td.textContent=value;row.append(td);}list.append(row);}if(!list.children.length){const tr=document.createElement('tr'),td=document.createElement('td');td.colSpan=4;td.textContent='No verificable · sin canales informados';tr.append(td);list.append(tr);}}
  const clockChanged=()=>{if(!destroyed)summary(find('diagnostic-overview-result').dataset.stale==='true');};document.addEventListener('stored-clock-updated',clockChanged);
  const onRun=()=>void run(),onHistory=()=>{void history(0);},onOlder=()=>{void history(offset+20);};
  const onOverview=()=>void overview();find('diagnostic-overview').addEventListener('click',onOverview);
  find('diagnostic-run').addEventListener('click',onRun);find('diagnostic-history').addEventListener('click',onHistory);find('diagnostic-older').addEventListener('click',onOlder);
  return {
    openStored(){if(!stored&&!busy&&context.authorized&&context.device&&['dvr','nvr'].includes(context.device.device_type))return overview();},
    refreshStored(checkId){if(stored&&checkId&&String(stored.diagnostic?.observation?.id)!==String(checkId)&&!busy&&context.authorized)return overview();},
    setContext(next){
      if(destroyed)return;const key=(next.base||'')+'|'+(next.device?.id||'')+'|'+String(next.authorized)+'|'+(next.device?.ip_address||'')+'|'+(next.device?.port||'')+'|'+(next.device?.protocol||'');
      context=next;panel.hidden=!next.device||!['dvr','nvr'].includes(next.device.device_type);
      if(key!==identity){identity=key;generation++;controller?.abort();busy=false;clear();text('diagnostic-last','Última comprobación del equipo: '+(next.device?.last_checked_at?formatRecordingDate(next.device.last_checked_at)+' · '+resultAge(next.device.last_checked_at):'Sin verificar'));message(next.authorized?'':'Información restringida. Se requiere autorización del servidor para consultar los datos guardados.');}
      controls();
    },
    destroy(){document.removeEventListener('stored-clock-updated',clockChanged);find('diagnostic-credentials-form').removeEventListener('submit',saveCredentials);destroyed=true;generation++;controller?.abort();context={};find('diagnostic-overview').removeEventListener('click',onOverview);find('diagnostic-run').removeEventListener('click',onRun);find('diagnostic-history').removeEventListener('click',onHistory);find('diagnostic-older').removeEventListener('click',onOlder);}
  };
}

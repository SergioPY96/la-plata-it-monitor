import {updateClockViews,markClockStale,setClockStatus} from './clock-presentation.js';
import {InventoryApiError} from './inventory-api.js';
import {formatRecordingDate} from './recordings-presentation.js';
import {incidentProblemLabel} from './incidents-app.js';
import {readActiveIncidents} from './incident-cards.js';
import {createSignalEvidenceReader} from './signal-evidence.js';
import {initializeSummaryEvidence,summarizeSignalEvidence} from './summary-evidence.js';
const labels={incomplete:'Comprobación en curso o sin finalizar',verified:'Comprobación completa',partial:'Comprobación parcial',unverified:'Sin evidencia verificable',stale:'Datos antiguos',never_checked:'Sin comprobaciones automáticas',configuration_changed:'Configuración modificada; falta verificar',disabled:'Comprobación automática deshabilitada'};
export function initializeAlerts({document,request,onOpen=()=>{},setTimer=setTimeout,clearTimer=clearTimeout,refreshMs=30000,includeActiveList=false,evidencePresentation=false,signalReader}={}){
 const find=id=>document.getElementById(id),listeners=[];let context={},key='',contextBase='',epoch=0,timer,controller,busy=false,destroyed=false,failures=0;
 const visible=()=>document.visibilityState!=='hidden';
 const evidenceReader=evidencePresentation?(signalReader||createSignalEvidenceReader()):null;
 const summaryEvidence=evidencePresentation?initializeSummaryEvidence(document):null;
 function stop(){if(timer!==undefined)clearTimer(timer);timer=undefined;}
 function schedule(){stop();if(!destroyed&&context.authorized&&visible()){timer=setTimer(()=>{timer=undefined;void load();},Math.min(120000,refreshMs*2**failures));timer?.unref?.();}}
 function clear(){updateClockViews(document,[]);
  summaryEvidence?.clear();evidenceReader?.clear();
  for(const id of ['active','branches','offline','signal','hdd','recording'])find('alerts-count-'+id).textContent='—';
  find('alerts-nav-count').textContent='—';find('alerts-summary').dataset.stale='true';find('alerts-verifications').replaceChildren();find('alerts-pending').replaceChildren();
  clearTable();find('alerts-updated').textContent='Sin actualización';find('alerts-status').textContent='La consulta de alertas requiere una autorización vigente de Soporte IT.';
 }
 function clearTable(){const list=find('home-incidents-list');if(!list)return;list.replaceChildren();const row=document.createElement('tr'),cell=document.createElement('td');cell.colSpan=4;cell.className='home-empty';cell.textContent='Consulta las incidencias al conectar el servidor.';row.append(cell);list.append(row);find('home-incidents-page').textContent='';}
 function renderActive(data,activeCount,evidence){
  if(!Array.isArray(data.incidents)||!Number.isSafeInteger(data.total))throw Error('Contract');
  const list=find('home-incidents-list');if(!list)return;const rows=data.incidents.filter(i=>i.lifecycle_status!=='replaced'&&i.status!=='resolved').slice(0,6);if(rows.some(i=>!/^[1-9]\d*$/.test(String(i.id))))throw Error('Contract');list.replaceChildren();
  const labels={connection:'Sin conexión',hdd:'Error de disco',signal:'Sin señal',recording:'Interrupción de grabación',clock:'Fecha y hora del reloj',timezone:'Zona horaria incorrecta',manual:'Incidencia manual'};
  const states={new:'Nueva',persistent:'Persistente',acknowledged:'Reconocida',open:'Abierta'};
  for(const i of rows){
   if(!/^[1-9]\d*$/.test(String(i.id)))throw Error('Contract');
   const row=document.createElement('tr');row.dataset.homeIncident=String(i.id);const signal=evidence?.byId.get(String(i.id));
   const cell=text=>{const td=document.createElement('td');td.textContent=text;row.append(td);return td;};
   const branch=document.createElement('span');branch.className='home-branch';branch.textContent=String(i.branch_number).padStart(2,'0');cell('').append(branch);
   const device=cell(i.device_name),ip=document.createElement('small');ip.textContent=i.ip_address||'IP sin registrar';device.append(ip);
   const problem=cell(''),button=document.createElement('button');button.type='button';button.className='text-button home-incident-link';button.dataset.homeIncidentId=String(i.id);button.textContent=(i.problem_type==='connection'?incidentProblemLabel(i):labels[i.problem_type]||i.title)+(i.channel_number?' · Cámara '+String(i.channel_number).padStart(2,'0'):'');problem.append(button);if(i.problem_type==='connection'&&i.origin==='automatic'&&['dvr','nvr'].includes(i.device_type)){const note=document.createElement('small');note.textContent='No se pudo establecer comunicación. Verifique la alimentación eléctrica y la conexión de red. Causa sin determinar.';problem.append(note);}
   if(signal){button.textContent=(signal.group==='confirmed'?'Pérdida de señal confirmada':'Cámara · verificación pendiente')+(i.channel_number?' · Cámara '+String(i.channel_number).padStart(2,'0'):'');button.title=signal.reason;row.dataset.signalEvidence=signal.group;}
   const state=document.createElement('span');state.className='home-state';state.dataset.state=i.tracking_state||i.status;state.textContent=signal?(signal.group==='confirmed'?'Confirmada':'Pendiente de verificar'):states[i.tracking_state]||states[i.status]||'Pendiente';if(signal)state.dataset.evidence=signal.group;state.title='Última detección: '+formatRecordingDate(i.last_detected_at);cell('').append(state);list.append(row);
  }
  if(!rows.length){const row=document.createElement('tr'),td=document.createElement('td');td.colSpan=4;td.className='home-empty';td.textContent=activeCount?'Consulta el historial para completar la revisión.':'Sin incidencias activas confirmadas.';row.append(td);list.append(row);}
  find('home-incidents-page').textContent=activeCount>rows.length?'Mostrando '+rows.length+' de '+activeCount:'';
 }
 function render(data,evidence){if(Array.isArray(data.clock_verifications))updateClockViews(document,data.clock_verifications,{received:true});else markClockStale(document,{kind:'invalid_response',message:'La respuesta no contiene una lista válida de comprobaciones horarias.'});
  const s=data.summary;if(!s||!Array.isArray(data.recording_verifications)||!Array.isArray(data.pending_confirmations))throw Error('Contract');
  for(const field of ['active_incidents','branches_affected','dvrs_offline','cameras_no_signal','hdd_errors','recording_problems'])if(!Number.isSafeInteger(s[field])||s[field]<0)throw Error('Contract');
  for(const [id,value]of Object.entries({active:s.active_incidents,branches:s.branches_affected,offline:s.dvrs_offline,signal:s.cameras_no_signal,hdd:s.hdd_errors,recording:s.recording_problems})){const node=find('alerts-count-'+id);node.textContent=String(value);const card=node.closest('.overview-metric');if(card)card.dataset.alert=String(value>0);}
  if(evidence){find('alerts-count-signal').textContent=String(evidence.confirmed);find('alerts-count-signal').closest('.overview-metric').dataset.alert=String(evidence.confirmed>0);summaryEvidence.render(evidence);}
  find('alerts-nav-count').textContent=String(s.active_incidents);find('alerts-summary').dataset.stale='false';
  const list=find('alerts-verifications');list.replaceChildren();
  for(const r of data.recording_verifications){
   const li=document.createElement('li');li.dataset.verificationState=r.state;
   const uncertain=r.channels.filter(c=>c.state==='unverified'||!c.search_complete).map(c=>String(c.number).padStart(2,'0'));
   const policy={continuous:'continua',motion:'por movimiento',unknown:'sin política continua confirmada'}[r.mode]||'sin verificar';
   li.textContent='Sucursal '+String(r.branch_number).padStart(2,'0')+' · '+r.device_name+' · '+r.ip_address+' · '+(labels[r.state]||'Sin verificar')+' · Política '+policy+
    (uncertain.length?' · Canales parciales/no verificables: '+uncertain.slice(0,32).join(', ')+(uncertain.length>32?' y '+(uncertain.length-32)+' más':''):'')+' · '+formatRecordingDate(r.observed_at);
   list.append(li);
  }
  if(!list.children.length){const li=document.createElement('li');li.textContent='Sin DVR registrados para consultar grabaciones.';list.append(li);}
  if(data.recording_verifications_has_more){const li=document.createElement('li');li.textContent='Vista limitada a 200 DVR. Consulte cada dispositivo para completar la revisión.';list.append(li);}
  const pending=find('alerts-pending');pending.replaceChildren();
  for(const p of data.pending_confirmations){
   const li=document.createElement('li');li.textContent='Primera evidencia pendiente de confirmación · Sucursal '+String(p.branch_number).padStart(2,'0')+' · '+p.device_name+' · '+p.ip_address+(p.channel_number?' · Canal '+String(p.channel_number).padStart(2,'0'):'')+' · '+({connection:'Sin comunicación — pendiente de confirmación',hdd:'Disco con error',signal:'Cámara sin señal',recording:'Grabación'}[p.problem_type]||'Sin verificar')+' · '+formatRecordingDate(p.observed_at);pending.append(li);
  }
  if(data.pending_confirmations_has_more){const li=document.createElement('li');li.textContent='Hay más primeras evidencias pendientes; consulte los dispositivos.';pending.append(li);}
  find('alerts-status').textContent=evidencePresentation?(s.active_incidents?'Incidencias abiertas; la evidencia actual puede estar pendiente. Detalle e historial en Alertas.':'Sin incidencias automáticas abiertas en esta consulta.'):(s.active_incidents?'Confirmadas y ordenadas por prioridad.':'Sin incidencias automáticas activas confirmadas.');
  find('alerts-updated').textContent='Actualizado '+formatRecordingDate(data.generated_at)+' · cada 30 s';
 }
 async function load(){
  if(!context.authorized||busy||destroyed||!visible())return;stop();busy=true;setClockStatus(document,{kind:'loading'});const e=epoch,{base,token}=context;controller=new AbortController();
  try{
   const options={token,signal:controller.signal},current=()=>e===epoch&&!destroyed,call=route=>request(base,route,options);
   const activeRequest=!(includeActiveList||evidencePresentation)?Promise.resolve(null):evidencePresentation?readActiveIncidents(call,current).then(rows=>rows&&({incidents:rows,total:rows.length})):call('/incidents?status=active&origin=automatic&limit=100&offset=0');
   const [data,active]=await Promise.all([call('/incidents/overview'),activeRequest]);if(!current())return;
   if(!data.summary||['active_incidents','branches_affected','dvrs_offline','cameras_no_signal','hdd_errors','recording_problems'].some(k=>!Number.isSafeInteger(data.summary[k])||data.summary[k]<0))throw Error('Contract');
   let evidence;
   if(evidenceReader&&active){const entries=await evidenceReader.read(call,active.incidents,current);if(!entries||!current())return;evidence=summarizeSignalEvidence(active.incidents,entries);}
   if(active)renderActive(active,data.summary.active_incidents,evidence);render(data,evidence);failures=0;
  }
  catch(error){if(e===epoch&&!destroyed){markClockStale(document,{kind:[401,403].includes(error.status)?'unauthorized':'error',message:error instanceof InventoryApiError?error.message:'No se pudo actualizar el resumen.'});failures=Math.min(2,failures+1);find('alerts-summary').dataset.stale='true';find('alerts-nav-count').textContent='—';find('alerts-status').textContent=(error instanceof InventoryApiError?error.message:'No se pudo actualizar el resumen.')+' Los contadores conservados pueden estar desactualizados.';}}
  finally{if(e===epoch){busy=false;schedule();}}
 }
 function listen(el,event,fn){el.addEventListener(event,fn);listeners.push(()=>el.removeEventListener(event,fn));}
 if(find('home-incidents-list'))listen(find('home-incidents-list'),'click',event=>{const node=event.target.closest('[data-home-incident-id]');if(node&&context.authorized)onOpen({incident_id:node.dataset.homeIncidentId});});
 listen(find('alerts-open'),'click',()=>onOpen());listen(find('alerts-refresh'),'click',()=>void load());
 listen(document,'visibilitychange',()=>{if(!visible()){epoch++;controller?.abort();busy=false;stop();}else void load();});
 clear();
 return {load,setContext(next){if(destroyed)return;const identity=JSON.stringify([next.base,next.token,next.authorized,next.retainData===false]);context=next;
  find('alerts-open').disabled=!next.authorized;find('alerts-refresh').disabled=!next.authorized;
  if(key!==identity){const reset=contextBase!==next.base||next.retainData===false;contextBase=next.base;key=identity;epoch++;controller?.abort();stop();busy=false;failures=0;if(reset)clear();else{find('alerts-summary').dataset.stale='true';find('alerts-status').textContent=next.authorized?'Actualizando datos guardados…':next.authorizationMessage||'Sesión administrativa pendiente. Últimos datos conservados, sin confirmar su vigencia.';}if(next.authorized)void load();}else if(!next.authorized&&next.authorizationMessage){find('alerts-summary').dataset.stale='true';find('alerts-status').textContent=next.authorizationMessage;}
 if(!next.authorized)markClockStale(document,{kind:'unauthorized',message:next.authorizationMessage||'Se requiere una autorización de lectura o administrativa vigente.'});
 },destroy(){destroyed=true;epoch++;controller?.abort();stop();context={};listeners.forEach(f=>f());clear();}};
}

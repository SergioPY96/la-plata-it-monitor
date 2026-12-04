import {InventoryApiError} from './inventory-api.js';
import {formatRecordingDate} from './recordings-presentation.js';
const labels={incomplete:'Comprobación en curso o sin finalizar',verified:'Comprobación completa',partial:'Comprobación parcial',unverified:'Sin evidencia verificable',stale:'Datos antiguos',never_checked:'Sin comprobaciones automáticas',configuration_changed:'Configuración modificada; falta verificar',disabled:'Comprobación automática deshabilitada'};
export function initializeAlerts({document,request,onOpen=()=>{},setTimer=setTimeout,clearTimer=clearTimeout,refreshMs=30000}={}){
 const find=id=>document.getElementById(id),listeners=[];let context={},key='',epoch=0,timer,controller,busy=false,destroyed=false,failures=0;
 const visible=()=>document.visibilityState!=='hidden';
 function stop(){if(timer!==undefined)clearTimer(timer);timer=undefined;}
 function schedule(){stop();if(!destroyed&&context.authorized&&visible()){timer=setTimer(()=>{timer=undefined;void load();},Math.min(120000,refreshMs*2**failures));timer?.unref?.();}}
 function clear(){
  for(const id of ['active','branches','offline','signal','hdd','recording'])find('alerts-count-'+id).textContent='—';
  find('alerts-nav-count').textContent='—';find('alerts-summary').dataset.stale='true';find('alerts-verifications').replaceChildren();find('alerts-pending').replaceChildren();
  find('alerts-updated').textContent='Sin actualización';find('alerts-status').textContent='La consulta de alertas requiere una autorización vigente de Soporte IT.';
 }
 function render(data){
  const s=data.summary;if(!s||!Array.isArray(data.recording_verifications)||!Array.isArray(data.pending_confirmations))throw Error('Contract');
  for(const field of ['active_incidents','branches_affected','dvrs_offline','cameras_no_signal','hdd_errors','recording_problems'])if(!Number.isSafeInteger(s[field])||s[field]<0)throw Error('Contract');
  for(const [id,value]of Object.entries({active:s.active_incidents,branches:s.branches_affected,offline:s.dvrs_offline,signal:s.cameras_no_signal,hdd:s.hdd_errors,recording:s.recording_problems}))find('alerts-count-'+id).textContent=String(value);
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
   const li=document.createElement('li');li.textContent='Primera evidencia pendiente de confirmación · Sucursal '+String(p.branch_number).padStart(2,'0')+' · '+p.device_name+' · '+p.ip_address+(p.channel_number?' · Canal '+String(p.channel_number).padStart(2,'0'):'')+' · '+({connection:'Sin conexión',hdd:'Disco con error',signal:'Cámara sin señal',recording:'Grabación'}[p.problem_type]||'Sin verificar')+' · '+formatRecordingDate(p.observed_at);pending.append(li);
  }
  if(data.pending_confirmations_has_more){const li=document.createElement('li');li.textContent='Hay más primeras evidencias pendientes; consulte los dispositivos.';pending.append(li);}
  find('alerts-status').textContent=s.active_incidents?'Hay incidencias automáticas activas. Abra Alertas para revisar prioridad, fechas e historial.':'No hay incidencias automáticas activas confirmadas. Esto no certifica equipos sin comprobar.';
  find('alerts-updated').textContent='Datos guardados consultados: '+formatRecordingDate(data.generated_at)+' · Paraguay · Actualización cada 30 segundos.';
 }
 async function load(){
  if(!context.authorized||busy||destroyed||!visible())return;stop();busy=true;const e=epoch,{base,token}=context;controller=new AbortController();
  try{const data=await request(base,'/incidents/overview',{token,signal:controller.signal});if(e!==epoch||destroyed)return;render(data);failures=0;}
  catch(error){if(e===epoch&&!destroyed){failures=Math.min(2,failures+1);find('alerts-summary').dataset.stale='true';find('alerts-nav-count').textContent='?';find('alerts-status').textContent=(error instanceof InventoryApiError?error.message:'No se pudo actualizar el resumen.')+' Los contadores conservados pueden estar desactualizados.';}}
  finally{if(e===epoch){busy=false;schedule();}}
 }
 function listen(el,event,fn){el.addEventListener(event,fn);listeners.push(()=>el.removeEventListener(event,fn));}
 listen(find('alerts-open'),'click',()=>onOpen());listen(find('alerts-refresh'),'click',()=>void load());
 listen(document,'visibilitychange',()=>{if(!visible()){epoch++;controller?.abort();busy=false;stop();}else void load();});
 clear();
 return {load,setContext(next){if(destroyed)return;const identity=JSON.stringify([next.base,next.token,next.authorized]);context=next;
  find('alerts-open').disabled=!next.authorized;find('alerts-refresh').disabled=!next.authorized;
  if(key!==identity){key=identity;epoch++;controller?.abort();stop();busy=false;failures=0;clear();if(next.authorized)void load();}
 },destroy(){destroyed=true;epoch++;controller?.abort();stop();context={};listeners.forEach(f=>f());clear();}};
}

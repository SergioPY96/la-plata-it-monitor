import {runtimeLabel,monitoringEnabled,monitoringReasons} from './monitoring-presentation.js';
import { InventoryApiError } from './inventory-api.js';
import { formatRecordingDate } from './recordings-presentation.js';
export function monitoringText(data) {
  const m=data.monitoring,r=data.runtime;
  const state=r.error||['disabled','starting','stopped','blocked'].includes(r.status)?runtimeLabel(r):m.lifecycle_status==='replaced'?'Equipo reemplazado':!r.active?'Programador pausado':!m.branch_enabled?'Sucursal deshabilitada':!m.device_enabled?'Dispositivo deshabilitado':'Monitoreo habilitado';
  const workers=Number.isInteger(r.in_flight_count)&&Number.isInteger(r.concurrency_limit)?' · Diagnósticos en esta instancia: '+r.in_flight_count+' / '+r.concurrency_limit:'';
  return state+' · Equipo: '+(m.device_enabled?'habilitado para monitoreo':'monitoreo desactivado')+workers+' · Intervalo: '+m.interval_seconds/60+' min · Última verificación automática: '+(m.last_checked_at?formatRecordingDate(m.last_checked_at):'Sin verificar')+
    ' · Metodo: '+(m.check_method==='tcp_connect'?'Conectividad TCP (sin HDD/video/grabacion)':m.check_method==='icmp_echo'?'Respuesta ICMP (sin servicios/HDD/video/grabacion)':'ISAPI autenticado')+(m.last_error_category?' · '+(monitoringReasons[m.last_error_category]||'No se pudo completar el último intento.') : m.last_outcome==='error'?' · No se pudo completar el último intento; revise permisos y configuración.':m.last_outcome==='busy'?' · Último intento pospuesto por otra operación.':'');
}
export function initializeMonitoring({document,request,confirm=message=>document.defaultView.confirm(message)}={}) {
  const find=id=>document.getElementById(id),panel=find('monitoring-panel');
  let context={},key='',generation=0,busy=false,data=null,destroyed=false,controller;
  const listeners=[];
  function message(value,error=false){find('monitoring-message').textContent=value;find('monitoring-message').dataset.error=String(error);}
  function controls(){
    const authorized=context.authorized&&!busy&&!destroyed,active=context.device?.lifecycle_status!=='replaced';
    find('monitoring-refresh').disabled=!authorized;find('monitoring-history').disabled=!authorized;
    for(const id of ['monitoring-method','monitoring-runtime','monitoring-branch','monitoring-save','monitoring-enabled','monitoring-interval'])find(id).disabled=!authorized||!data||!active;
    if(data?.runtime.enabled===null)find('monitoring-runtime').disabled=true;
    panel.setAttribute('aria-busy',String(busy));
  }
  function render(){
    find('monitoring-status').textContent=monitoringText(data);
    find('monitoring-runtime').textContent=monitoringEnabled(data.runtime)?'Pausar programador':'Activar programador';
    find('monitoring-branch').textContent=data.monitoring.branch_enabled?'Deshabilitar sucursal':'Habilitar sucursal';
    find('monitoring-enabled').checked=data.monitoring.device_enabled;
    find('monitoring-interval').value=String(data.monitoring.interval_seconds/60);find('monitoring-method').value=data.monitoring.check_method||'isapi';
    find('monitoring-next').textContent='Próximo vencimiento guardado: '+(data.monitoring.next_due_at?formatRecordingDate(data.monitoring.next_due_at):'Sin programar')+' · Último intento: '+(data.monitoring.last_attempt_at?formatRecordingDate(data.monitoring.last_attempt_at):'No informado');
  }
  async function action(work){
    if(!context.authorized||busy||destroyed)return;const current=generation;controller=new AbortController();const requestController=controller;busy=true;controls();message('Consultando configuración del servidor…');
    const currentContext={...context};
    const call=(route,options={})=>request(currentContext.base,route,{...options,token:currentContext.token,signal:requestController.signal});
    try{
      await work(call,currentContext);
      if(current!==generation)return;
      const result=await call('/monitoring/devices/'+currentContext.device.id);
      if(current!==generation)return;
      if(!result.runtime||!result.monitoring||!Number.isInteger(result.monitoring.interval_seconds))throw new Error('Contract');
      data=result;render();message('Estado consultado. Las observaciones son fechadas; no representan video en vivo.');
    }catch(error){if(current===generation){data=null;find('monitoring-status').textContent='Estado del monitoreo sin verificar';message(error instanceof InventoryApiError?error.message:'No se pudo consultar o guardar el monitoreo. Actualice antes de reintentar.',true);}}
    finally{if(current===generation){busy=false;controls();}}
  }
  function listen(id,event,fn){find(id).addEventListener(event,fn);listeners.push(()=>find(id).removeEventListener(event,fn));}
  listen('monitoring-history','click',()=>{if(!context.authorized||busy||destroyed)return;void action(async call=>{const history=await call('/devices/'+context.device.id+'/checks?limit=20&offset=0');const list=find('monitoring-history-list');list.replaceChildren();for(const row of history.checks.filter(c=>c.details.source==='automatic')){const p=document.createElement('p');const tcp=row.details.kind==='connectivity';p.textContent=formatRecordingDate(row.finished_at)+' · '+(tcp?(row.details.check_method==='icmp_echo'?'ICMP':'TCP'):'ISAPI')+' · '+(tcp?(row.details.device.state==='normal'?(row.details.check_method==='icmp_echo'?'Respuesta ICMP recibida':'Servicio disponible'):row.details.device.state==='no_connection'?(row.details.check_method==='icmp_echo'?'Sin respuesta ICMP':'Sin conexión al servicio'):'Sin verificar'):row.status)+(Number.isFinite(row.latency_ms)?' · Tiempo de comprobación: '+row.latency_ms+' ms':'')+(row.details.connectivity?.category==='probe_permission'?' · Permiso ICMP no disponible':row.details.connectivity?.category==='probe_unavailable'?' · Herramienta ICMP no disponible':row.details.connectivity?.category==='probe_deadline'?' · Consulta incompleta por límite de tiempo':'')+' · Observación histórica'+(tcp?' (sin HDD/video/grabación)':'');list.append(p);}find('monitoring-history-message').textContent='Últimas 20 verificaciones guardadas. El historial completo se conserva en el servidor.';});});
  listen('monitoring-refresh','click',()=>void action(async()=>{}));
  listen('monitoring-runtime','click',()=>{
    if(!data||!context.authorized||busy)return;const enabled=!monitoringEnabled(data.runtime);
    if(!confirm(enabled?'¿Activar el monitoreo central persistente? Se conservará en PostgreSQL y se recuperará tras reiniciar el backend, solo para equipos y sucursales habilitados y autorizados, aunque cierre Windows.':'¿Pausar el monitoreo central en todas las instancias? La pausa se conservará tras reinicios. Las consultas automáticas en curso se interrumpirán al comprobar la autorización.'))return;
    void action(call=>call('/monitoring/runtime',{method:'POST',body:{enabled,confirm:enabled?'ACTIVATE_AUTOMATIC_MONITORING':'PAUSE_AUTOMATIC_MONITORING'}}));
  });
  listen('monitoring-branch','click',()=>{
    if(!data||!context.authorized||busy)return;const enabled=!data.monitoring.branch_enabled;
    if(!confirm((enabled?'¿Habilitar':'¿Deshabilitar')+' monitoreo de esta sucursal? Solo se consultarán sus equipos habilitados cuando el programador esté activo.'))return;
    void action((call,c)=>call('/monitoring/branches/'+c.device.branch_number,{method:'PATCH',body:{enabled,confirm:'CONFIGURE_MONITORING'}}));
  });
  listen('monitoring-form','submit',event=>{
    event.preventDefault();if(!data||!context.authorized||busy||context.device?.lifecycle_status==='replaced')return;
    const enabled=find('monitoring-enabled').checked,interval=Number(find('monitoring-interval').value)*60;
    if(!Number.isInteger(interval)||interval<60||interval>86400){message('El intervalo debe estar entre 1 y 1440 minutos.',true);return;}
    if(!confirm('¿Guardar el monitoreo de este equipo? '+(enabled?'Se verificará periódicamente si la sucursal y el programador están habilitados.':'Quedará deshabilitado.')))return;
    void action((call,c)=>call('/monitoring/devices/'+c.device.id,{method:'PATCH',body:{enabled,interval_seconds:interval,check_method:find('monitoring-method').value,confirm:'CONFIGURE_MONITORING'}}));
  });
  return {
    setContext(next){
      if(destroyed)return;const identity=JSON.stringify([next.base,next.device?.id,next.device?.lifecycle_status,next.authorized,next.token]);context=next;
      panel.hidden=!next.device;
      if(identity!==key){key=identity;generation++;controller?.abort();busy=false;data=null;find('monitoring-status').textContent='Estado del monitoreo sin consultar';find('monitoring-next').textContent='';message(next.authorized?'Consulte el estado antes de configurar el monitoreo.':'Autorice la sesión administrativa para consultar o configurar el monitoreo.');}
      controls();
    },
    destroy(){destroyed=true;generation++;controller?.abort();context={};listeners.forEach(remove=>remove());}
  };
}

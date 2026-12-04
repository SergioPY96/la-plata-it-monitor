import {renderClockWarning} from './clock-presentation.js';
import {initializeRecordingMonitoring} from './recording-monitoring-app.js';
import { formatRecordingDate,recordingPresentation } from './recordings-presentation.js';
import { recordingTechnicalReport,technicalReasonText } from './recordings-report.js';
import { InventoryApiError } from './inventory-api.js';
import { resultAge } from './diagnostics-app.js';
const reasons={unsupported:'Consulta o track no compatible.',invalid_response:'Respuesta de búsqueda no interpretable.',invalid_time:'No se pudo interpretar la hora o zona horaria del DVR.',pagination_stalled:'El DVR repitió una página; búsqueda parcial.',page_limit:'Se alcanzó el límite de páginas; búsqueda parcial.',authentication:'El DVR rechazó la autenticación.',no_connection:'No se pudo conectar con el DVR.',timeout:'Tiempo de espera agotado.',tls:'Certificado del DVR no válido.',device_error:'El DVR informó un error.',query_limit:'Se alcanzó el límite de consultas.',inventory_empty:'No hay canales registrados. Revise el inventario antes de verificar.',configuration_changed:'La configuración o el inventario cambiaron durante la consulta.'};
export function initializeRecordings({document,request,confirm=message=>document.defaultView.confirm(message)}={}){
  let automaticTimer;const stopAutomatic=()=>{clearInterval(automaticTimer);automaticTimer=null;};const automatic=initializeRecordingMonitoring({document,request,confirm,onStatus:r=>{stopAutomatic();if(r.enabled){void operate(true);automaticTimer=setInterval(()=>{if(!busy&&!document.hidden&&offset===0)void operate(true);},30000);}}});
  const find=id=>document.getElementById(id);let context={},identity='',generation=0,busy=false,destroyed=false,controller,offset=0,total=0;
  function controls(){find('recordings-run').disabled=context.canWrite===false||!context.authorized||busy||context.device?.lifecycle_status==='replaced';find('recordings-period').disabled=busy;find('recordings-history').disabled=!context.authorized||busy;find('recordings-older').disabled=!context.authorized||busy||offset+20>=total;find('recordings-panel').setAttribute('aria-busy',String(busy));}
  function message(text,error=false){find('recordings-message').textContent=text;find('recordings-message').dataset.error=String(error);}
  function clear(){find('recordings-technical').hidden=true;find('recordings-report').value='';find('recordings-coverage').hidden=true;find('recordings-result').hidden=true;find('recordings-channel-list').replaceChildren();find('recordings-history-list').replaceChildren();offset=0;total=0;}
  function render(check,historical=false){
    const details=check.details||{},window=details.window;find('recordings-result').hidden=false;
    find('recordings-date').textContent=(historical?'Histórico · ':details.source==='automatic'?'Verificación automática · ':'Verificación manual · ')+(check.finished_at?formatRecordingDate(check.finished_at):'Sin finalizar')+' · '+resultAge(check.finished_at)+' · Horario de Paraguay (America/Asuncion)';
    const periodLabel=window?.period_label||{'15m':'15 minutos','24h':'24 horas','7d':'7 días'}[details.period||window?.period]||'15 minutos';
    find('recordings-window').textContent='Período consultado: '+periodLabel+(window?' · Del '+formatRecordingDate(window.start??window.local_start)+' al '+formatRecordingDate(window.end??window.local_end)+'.':' · Intervalo sin verificar; no se pudo determinar una hora y zona válidas.');
    const notes=[window?.timestamp_basis==='dvr_local'?'Perfil horario validado: horas locales ISAPI normalizadas a UTC.':'Horas interpretadas según el protocolo ISAPI; verificar el perfil del DVR antes de inferir interrupciones.','Los segmentos confirman registros, no la calidad de imagen de la cámara.','La ausencia de grabaciones puede depender del movimiento; no indica por sí sola una falla.',reasons[details.category]||'',check.configuration_matches===false?'Resultado de una configuración anterior.':'',!check.finished_at?'Operación sin resultado definitivo. Consulte nuevamente el historial.':'',window&&Math.abs(window.clock_difference_seconds)>120?'El reloj del DVR difiere más de dos minutos del servidor; el intervalo sigue el reloj del DVR.':''];
    find('recordings-notes').textContent=notes.filter(Boolean).join(' ');
    find('recordings-technical').hidden=false;find('recordings-report').value=JSON.stringify(recordingTechnicalReport(check),null,2);
    const body=find('recordings-channel-list');body.replaceChildren();let found=0,missing=0,unknown=0,confirmed=0,partial=0;
    for(const channel of details.channels||[]){
      const parsed=recordingPresentation(channel,check.finished_at),pendingClock=!!details.recording_policy&&!details.recording_policy.time_basis_reference&&parsed.confirmed;const view=pendingClock?{...parsed,confirmed:false,unverified:false,partialHistory:false,label:'Grabación encontrada; horario por validar',tone:'neutral'}:parsed;
      if(view.found)found++;if(view.missing)missing++;if(view.unverified)unknown++;if(view.confirmed)confirmed++;if(view.partialHistory)partial++;
      const row=document.createElement('tr'),cell=value=>{const td=document.createElement('td');td.textContent=value;row.append(td);return td;};
      cell('Canal '+String(channel.number).padStart(2,'0'));cell(channel.track_id??'No informado');
      const state=cell(''),badge=document.createElement('span');badge.className='recording-state';badge.dataset.tone=view.tone;badge.textContent=view.label;state.append(badge);
      const date=cell(check.finished_at?formatRecordingDate(channel.last_recording_end_at||channel.last_recording_at||channel.segment_start):'No informado');
      if(view.found&&!view.confirmed){const note=document.createElement('small');note.className='recording-evidence';note.textContent='Segmento encontrado; última no confirmada.';date.append(note);}
      const detail=cell('');if(!channel.last_recording_at&&channel.last_known_recording){const old=document.createElement('small');old.className='recording-evidence';old.textContent='Ultima evidencia anterior: '+formatRecordingDate(channel.last_known_recording.ended_at)+' · Comprobada el '+formatRecordingDate(channel.last_known_recording.observed_at)+' · No pertenece necesariamente al periodo actual.';detail.append(old);}
      if(channel.signal_observation){const info=document.createElement('small');info.className='recording-evidence';info.textContent='Señal: '+({signal_present:'Con señal',normal:'Con señal',no_video:'Sin señal',unverified:'Sin verificar'}[channel.signal_observation.state]||'Sin verificar')+' · '+formatRecordingDate(channel.signal_observation.observed_at);detail.append(info);}
      if(channel.recording_health){const h=channel.recording_health,info=document.createElement('small');info.className='recording-evidence';info.textContent=({recording_confirmed:'Grabacion comprobada en el periodo',recording_found:'Grabacion encontrada; sin expectativa continua',no_recording_found:'Sin segmentos en el período consultado; en modo movimiento no confirma una falla',gap_confirmed:'Sin segmentos posteriores dentro del intervalo verificado',unverified:'Grabacion sin verificar'})[h.state]||'Sin verificar';if(h.gap_started_at)info.textContent+=' · Desde '+formatRecordingDate(h.gap_started_at);if(channel.last_recording_end_at)info.textContent+=' · Fin del ultimo segmento encontrado: '+formatRecordingDate(channel.last_recording_end_at);detail.append(info);}

      if(view.partialHistory){const coverage=document.createElement('span');coverage.className='recording-coverage';coverage.textContent='Revisión parcial';coverage.setAttribute('aria-describedby','recordings-coverage');detail.append(coverage);}
      else if(view.unverified||view.found&&!view.confirmed){
        const explanation=(channel.technical?.reason!=='ok'&&technicalReasonText(channel.technical))||reasons[channel.category]||(check.finished_at?'No hay evidencia suficiente para confirmar la última grabación.':'La verificación no ha finalizado.');
        const details=document.createElement('details'),summary=document.createElement('summary'),text=document.createElement('p');summary.textContent='Ver motivo';text.className='help';text.textContent=explanation;details.append(summary,text);detail.append(details);
      }
      body.append(row);
    }
    find('recordings-summary').textContent='Última grabación confirmada: '+confirmed+' · Sin grabaciones encontradas: '+missing+' · Sin verificar: '+unknown+(found>confirmed?' · Grabación encontrada sin última confirmada: '+(found-confirmed):'')+'.';
    const coverage=find('recordings-coverage');coverage.hidden=partial===0;coverage.textContent=partial?'Historial parcialmente revisado: '+partial+' '+(partial===1?'canal':'canales')+' con última grabación confirmada. Quedaron intervalos antiguos sin consultar; esto no indica una falla.':'';
  }
  async function operate(history=false){
    if(destroyed||!context.authorized||busy||(!history&&context.canWrite===false))return;
    const period=find('recordings-period').value,periodLabel={'15m':'15 minutos','24h':'24 horas','7d':'7 días'}[period];
    if(!history&&(!periodLabel||!confirm('¿Buscar grabaciones del flujo principal en los últimos '+periodLabel+' según el reloj del DVR? Solo se consultarán metadatos; no se descargarán videos.')))return;
    const current=++generation;controller?.abort();controller=new AbortController();busy=true;
    if(!history)clear();message(history?'Consultando historial de grabaciones…':'Verificando grabaciones: consultando hora del DVR y tracks por canal…');controls();
    try{
      const prefix='/devices/'+context.device.id;
      const data=await request(context.base,prefix+(history?'/recording-checks?limit=20&offset='+offset:'/recordings'),{...(history?{}:{method:'POST',body:{confirm:'RUN_MANUAL_RECORDINGS',period},timeoutMs:period==='15m'?75000:135000}),token:context.token,signal:controller.signal});if(current!==generation||destroyed)return;
      if(history){
        if(!Array.isArray(data.checks)||!Number.isInteger(data.total))throw new Error('Contract');total=data.total;const list=find('recordings-history-list');list.replaceChildren();
        for(const check of data.checks){const item=document.createElement('li'),button=document.createElement('button');button.type='button';button.className='text-button';button.textContent=(check.details?.source==='automatic'?'Automatica · ':'Manual · ')+formatRecordingDate(check.started_at)+' · '+(check.finished_at?'Finalizada':'Sin finalizar');button.addEventListener('click',()=>render(check,true));item.append(button);list.append(item);}
        if(data.checks[0])render(data.checks[0],true);else{find('recordings-result').hidden=true;find('recordings-technical').hidden=true;find('recordings-report').value='';}
        message(data.checks.length?'Historial fechado de búsquedas manuales y automáticas.':'No hay verificaciones de grabaciones registradas.');
      }else{if(data.check?.details?.kind!=='recordings')throw new Error('Contract');render(data.check);message('Búsqueda finalizada. Los resultados corresponden al intervalo indicado; no son monitoreo en vivo.');}
    }catch(error){if(current===generation&&!destroyed)message((error instanceof InventoryApiError?error.message:'No se pudo completar la consulta de grabaciones.')+' Consulte el historial antes de reintentar una operación ya iniciada.',true);}
    finally{if(current===generation&&!destroyed){busy=false;controls();}}
  }
  const selectReport=()=>{find('recordings-report').focus();find('recordings-report').select();};
  find('recordings-report-select').addEventListener('click',selectReport);
  const run=()=>void operate(),history=()=>{offset=0;void operate(true);},older=()=>{offset+=20;void operate(true);};
  find('recordings-run').addEventListener('click',run);find('recordings-history').addEventListener('click',history);find('recordings-older').addEventListener('click',older);
  return {
    setContext(next){if(destroyed)return;const sameTarget=context.base===next.base&&String(context.device?.id)===String(next.device?.id)&&context.device?.ip_address===next.device?.ip_address&&context.device?.port===next.device?.port&&context.device?.protocol===next.device?.protocol;automatic.setContext({...next,authorized:next.authorized&&next.canWrite!==false});const key=JSON.stringify([next.base,next.device?.id,next.device?.ip_address,next.device?.port,next.device?.protocol,next.authorized,next.token]);context=next;const clockNotice=find('recordings-clock-warning');if(clockNotice){clockNotice.dataset.deviceId=next.authorized?next.device?.id||'':'';renderClockWarning(document);}
      find('recordings-panel').hidden=!next.device||!['dvr','nvr'].includes(next.device.device_type);
      if(key!==identity||next.retainData===false&&!next.authorized){identity=key;stopAutomatic();generation++;controller?.abort();busy=false;if(sameTarget&&next.retainData===true){find('recordings-panel').dataset.stale=String(!next.authorized);message(next.authorized?'Resultados guardados conservados tras renovar la sesión.':next.authorizationMessage||'Autorización temporalmente no disponible. Datos anteriores desactualizados.');}else{clear();message(next.authorized?'Acción independiente del diagnóstico de señal y HDD.':'Autorice la sesión administrativa para consultar grabaciones e historial.');}}controls();
    },
    destroy(){stopAutomatic();automatic.destroy();find('recordings-report-select').removeEventListener('click',selectReport);destroyed=true;generation++;controller?.abort();context={};find('recordings-run').removeEventListener('click',run);find('recordings-history').removeEventListener('click',history);find('recordings-older').removeEventListener('click',older);}
  };
}

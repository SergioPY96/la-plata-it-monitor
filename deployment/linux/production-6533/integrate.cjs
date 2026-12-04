const fs=require('fs'),path=require('path');const root='C:/Proyectos/la-plata-it-monitor';
const edit=(f,fn)=>{const p=path.join(root,f);fs.writeFileSync(p,fn(fs.readFileSync(p,'utf8')));};
function swap(s,a,b){if(!s.includes(a))throw Error('Source changed: '+a.slice(0,65));return s.replace(a,b);}
edit('frontend/index.html',s=>{
 s=swap(s,'id="incidents-tab"','id="incidents-tab"');s=s.replace(/(id="incidents-tab"[^>]*>)[^<]*(<\/a>)/,'$1Alertas <span id="alerts-nav-count" class="alerts-counter">—</span>$2');
 const block=`<section id="alerts-summary" class="alerts-summary" data-stale="true" aria-labelledby="alerts-title">
 <div class="server-heading"><h2 id="alerts-title">Alertas automáticas por sucursal</h2><div class="actions"><button id="alerts-open" type="button" disabled>Ver incidencias activas</button><button id="alerts-refresh" type="button" class="secondary" disabled>Actualizar resumen</button></div></div>
 <div class="alerts-metrics"><article><p>Sucursales con problemas</p><strong id="alerts-count-branches">—</strong></article><article><p>Incidencias activas</p><strong id="alerts-count-active">—</strong></article><article><p>DVR sin conexión</p><strong id="alerts-count-offline">—</strong></article><article><p>Cámaras sin señal</p><strong id="alerts-count-signal">—</strong></article><article><p>DVR con HDD en error</p><strong id="alerts-count-hdd">—</strong></article><article><p>Cámaras con interrupción de grabación confirmada</p><strong id="alerts-count-recording">—</strong></article></div>
 <p id="alerts-status" role="status" aria-live="polite" class="help"></p><p id="alerts-updated" class="help">Sin actualización</p>
 <p class="help">Los contadores corresponden a incidencias automáticas confirmadas y aún abiertas; no equivalen a una comprobación en vivo. Las fechas de cada incidencia indican su última evidencia. Reconocer o leer un aviso no confirma recuperación.</p>
 <details><summary>Grabaciones parciales, políticas y primeras evidencias</summary><p class="help">Movimiento o política desconocida: no encontrar segmentos no confirma una interrupción. Solo una ausencia bajo política continua validada puede abrir una alerta tras dos comprobaciones. Las consultas parciales se muestran sin afirmar cobertura completa.</p><ul id="alerts-verifications" class="alerts-verifications"></ul><ul id="alerts-pending" class="alerts-verifications"></ul></details>
 </section>\n`;
 s=swap(s,'    <section id="dashboard"',block+'    <section id="dashboard"');
 s=swap(s,'<h2 id="incidents-title">Incidencias</h2>','<h2 id="incidents-title">Alertas e historial de incidencias</h2>');
 s=swap(s,'<option value="">Todos</option><option value="open">Abierta</option>','<option value="">Todo el historial</option><option value="active">Activas</option><option value="open">Abierta</option>');
 s=swap(s,'<th>Sucursal</th><th>DVR</th><th>Canal</th><th>Problema</th><th>Origen</th><th>Estado</th><th>Última detección</th><th>Apertura</th><th>Resolución</th>',
 '<th>Prioridad</th><th>Sucursal</th><th>Dispositivo / IP actual</th><th>Canal o cámara</th><th>Falla</th><th>Origen</th><th>Estado</th><th>Última detección</th><th>Comienzo detectado</th><th>Recuperación / cierre</th><th>Duración</th>');
 s=s.replace('Grabaci?n','Grabación');return s;
});
edit('frontend/js/inventory-app.js',s=>{
 s="import {initializeAlerts} from './alerts-app.js';\n"+s;
 s=swap(s,"  const incidents=initializeIncidents({document,request,confirm});","  const incidents=initializeIncidents({document,request,confirm});\n  const alerts=initializeAlerts({document,request,onOpen:()=>{dashboard.hide();incidents.open();}});");
 s=swap(s,"    incidents.setContext({base,token,authorized:canWrite,branches});","    alerts.setContext({base,token,authorized:canWrite});\n    incidents.setContext({base,token,authorized:canWrite,branches});");
 s=swap(s,"destroy(){notifications.destroy();dashboard.destroy();incidents.destroy();","destroy(){alerts.destroy();notifications.destroy();dashboard.destroy();incidents.destroy();");
 return s;
});
edit('frontend/js/incidents-app.js',s=>{
 s=swap(s,"const eventLabels=",`export function incidentDuration(value){const seconds=Number(value);if(!Number.isFinite(seconds)||seconds<0)return 'Sin calcular';const minutes=Math.floor(seconds/60),days=Math.floor(minutes/1440),hours=Math.floor(minutes%1440/60);return (days?days+' d ':'')+(hours?hours+' h ':'')+(minutes%60)+' min';}
const trackingLabels={new:'Nueva',persistent:'Persistente',acknowledged:'Reconocida',recovered:'Recuperada confirmada',administratively_resolved:'Cerrada por administración'};
const eventLabels=`);
 s=swap(s,"confirm=message=>document.defaultView.confirm(message)}={}","confirm=message=>document.defaultView.confirm(message),setTimer=setTimeout,clearTimer=clearTimeout,refreshMs=30000}={}");
 s=swap(s,"deviceFilter=null;","deviceFilter=null,timer;\n  function stopTimer(){if(timer!==undefined)clearTimer(timer);timer=undefined;}\n  function schedule(){stopTimer();if(!destroyed&&context.authorized&&!view.hidden&&document.visibilityState!=='hidden'){timer=setTimer(()=>{timer=undefined;void load(true);},refreshMs);timer?.unref?.();}}");
 s=swap(s,"const current=++generation;controller=","stopTimer();const current=++generation;controller=");
 s=swap(s,"busy=false;controls();}}","busy=false;controls();schedule();}}");
 s=swap(s,"  function load(){return action(","  function load(preserveDetail=false){return action(");
 s=swap(s,"total=data.total;clear();const list=","total=data.total;if(!preserveDetail)clear();const list=");
 s=swap(s,"const row=document.createElement('tr');cell(row,String(incident.branch_number)","const row=document.createElement('tr');row.dataset.priority=String(incident.priority||0);row.dataset.tracking=incident.tracking_state||incident.status;cell(row,incident.priority>=90?'Crítica':incident.priority>=70?'Alta':incident.severity||'Sin clasificar');cell(row,String(incident.branch_number)");
 s=swap(s,"incident.device_name+(incident.lifecycle_status","incident.device_name+(incident.ip_address?' · '+incident.ip_address:'')+(incident.lifecycle_status");
 s=swap(s,"cell(row,incidentStatuses[incident.status]);","cell(row,incidentStatuses[incident.status]+(trackingLabels[incident.tracking_state]?' · '+trackingLabels[incident.tracking_state]:''));");
 s=swap(s,"formatRecordingDate(incident.opened_at));cell(row,formatRecordingDate(incident.resolved_at));list.append(row);","formatRecordingDate(incident.first_detected_at||incident.opened_at));cell(row,formatRecordingDate(incident.resolved_at));cell(row,incidentDuration(incident.duration_seconds));list.append(row);");
 s=swap(s,"cell(row,'').append(button);","const problem=cell(row,'');problem.append(button);const description=document.createElement('small');description.textContent=incident.description||incident.title;problem.append(description);");
 s=swap(s,"    find('incidents-table').hidden=!data.incidents.length;","    if(preserveDetail&&selected){const details=await call('/incidents/'+encodeURIComponent(selected.id)+'/events?limit=50&offset='+eventOffset);if(!current())return;renderDetail(details,true);}\n    find('incidents-table').hidden=!data.incidents.length;");
 s=swap(s,"  function renderDetail(data){","  function renderDetail(data,preserveNote=false){");
 s=swap(s,"['DVR',selected.device_name]","['DVR',selected.device_name],['IP actual',selected.ip_address||'Sin registrar'],['Descripción',selected.description||selected.title],['Seguimiento',trackingLabels[selected.tracking_state]||incidentStatuses[selected.status]],['Duración',incidentDuration(selected.duration_seconds)]");
 s=swap(s,"find('incident-state').value=selected.status;find('incident-note').value='';","if(!preserveNote){find('incident-state').value=selected.status;find('incident-note').value='';}");
 s=swap(s,"for(const id of ['incidents-type','incidents-status','incidents-origin'])find(id).value='';","find('incidents-type').value='';find('incidents-status').value='active';find('incidents-origin').value='automatic';");
 s=swap(s,"  return {open,","  document.addEventListener('visibilitychange',visibility);listeners.push(()=>document.removeEventListener('visibilitychange',visibility));\n  function visibility(){if(document.visibilityState==='hidden'){generation++;controller?.abort();busy=false;stopTimer();controls();}else if(!view.hidden&&context.authorized)void load(true);}\n  return {open,");
 s=swap(s,"generation++;controller?.abort();busy=false;offset=0;total=0;clear();","generation++;controller?.abort();stopTimer();busy=false;offset=0;total=0;clear();");
 s=swap(s,"destroy(){destroyed=true;generation++;controller?.abort();context={};","destroy(){destroyed=true;generation++;controller?.abort();stopTimer();context={};");
 return s;
});
edit('frontend/css/styles.css',s=>s+`\n/* Automatic alerts: summary remains visible across the support views. */
.alerts-summary{margin:1rem 0;padding:1rem;border:1px solid #d6dee8;border-radius:12px;background:#fff}
.alerts-metrics{display:grid;grid-template-columns:repeat(auto-fit,minmax(145px,1fr));gap:.7rem}
.alerts-metrics article{border-left:4px solid #b42318;background:#fff5f4;padding:.7rem}
.alerts-metrics p{margin:0 0 .35rem;font-size:.85rem}.alerts-metrics strong{font-size:1.8rem}
.alerts-summary[data-stale="true"]{border-color:#b7791f}.alerts-summary[data-stale="true"] .alerts-metrics{opacity:.65}
.alerts-counter{display:inline-block;min-width:1.5rem;padding:.05rem .35rem;border-radius:1rem;background:#b42318;color:#fff;text-align:center}
.alerts-verifications{padding-left:1.2rem;font-size:.85rem}.alerts-verifications li{margin:.4rem 0;overflow-wrap:anywhere}
#incidents-list tr[data-tracking="new"]{background:#fff3e0}#incidents-list tr[data-tracking="recovered"]{background:#edf9f0}
#incidents-list td small{display:block;font-size:.78rem;max-width:25rem}
@media(max-width:640px){.alerts-summary .server-heading{display:block}.alerts-metrics{grid-template-columns:repeat(2,minmax(0,1fr))}.alerts-metrics strong{font-size:1.5rem}}
`);

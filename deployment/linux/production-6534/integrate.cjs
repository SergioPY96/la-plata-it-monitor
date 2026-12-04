const fs=require('fs'),path=require('path'),root='C:/Proyectos/la-plata-it-monitor';
function edit(f,fn){const p=path.join(root,f);fs.writeFileSync(p,fn(fs.readFileSync(p,'utf8')));}
function swap(s,a,b){if(!s.includes(a))throw Error('Source changed: '+a.slice(0,65));return s.replace(a,b);}
edit('frontend/js/dashboard-app.js',s=>{
 s=swap(s,'clearTimer=clearTimeout}={})','clearTimer=clearTimeout,onRefresh=()=>{}}={})');
 s=swap(s,"find('dashboard-count-'+id).textContent='—';","{const node=find('dashboard-count-'+id);if(node)node.textContent='—';}");
 s=swap(s,"find('dashboard-count-'+id).textContent=String(data.summary[key]);","const node=find('dashboard-count-'+id);if(node)node.textContent=String(data.summary[key]);");
 s=swap(s,"runtimeLabel(data.runtime)+' · el panel solo consulta datos guardados'","runtimeLabel(data.runtime).replace('Programador','Monitoreo')");
 s=swap(s,"listen(find('dashboard-refresh'),'click',()=>void load());","listen(find('dashboard-refresh'),'click',()=>{void load();onRefresh();});");
 s=swap(s,"view.setAttribute('aria-busy',String(busy));","find('dashboard-authorize').hidden=context.canWrite===true;view.setAttribute('aria-busy',String(busy));");
 return s;
});
edit('frontend/js/inventory-app.js',s=>{
 s=swap(s,"initializeAlerts({document,request,onOpen:()=>{dashboard.hide();incidents.open();}})","initializeAlerts({document,request,includeActiveList:true,onOpen:filters=>{dashboard.hide();incidents.open(filters||{});}})");
 s=swap(s,"initializeDashboard({document,request,onDevice:","initializeDashboard({document,request,onRefresh:()=>void alerts.load(),onDevice:");
 s=swap(s,"dashboard.setContext({base,token,authorized:canWrite||canReadDashboard})","dashboard.setContext({base,token,authorized:canWrite||canReadDashboard,canWrite})");
 return s;
});
edit('frontend/js/alerts-app.js',s=>{
 s=swap(s,'refreshMs=30000}={})','refreshMs=30000,includeActiveList=false}={})');
 s=swap(s,"find('alerts-updated').textContent='Sin actualización';","clearTable();find('alerts-updated').textContent='Sin actualización';");
 const functions=` function clearTable(){const list=find('home-incidents-list');if(!list)return;list.replaceChildren();const row=document.createElement('tr'),cell=document.createElement('td');cell.colSpan=4;cell.className='home-empty';cell.textContent='Consulta las incidencias al conectar el servidor.';row.append(cell);list.append(row);find('home-incidents-page').textContent='';}
 function renderActive(data,activeCount){
  if(!Array.isArray(data.incidents)||!Number.isSafeInteger(data.total))throw Error('Contract');
  const list=find('home-incidents-list');if(!list)return;const rows=data.incidents.filter(i=>i.lifecycle_status!=='replaced'&&i.status!=='resolved').slice(0,6);list.replaceChildren();
  const labels={connection:'Sin conexión',hdd:'Error de disco',signal:'Sin señal',recording:'Interrupción de grabación',manual:'Incidencia manual'};
  const states={new:'Nueva',persistent:'Persistente',acknowledged:'Reconocida',open:'Abierta'};
  for(const i of rows){
   if(!/^[1-9]\\d*$/.test(String(i.id)))throw Error('Contract');
   const row=document.createElement('tr');row.dataset.homeIncident=String(i.id);
   const cell=text=>{const td=document.createElement('td');td.textContent=text;row.append(td);return td;};
   const branch=document.createElement('span');branch.className='home-branch';branch.textContent=String(i.branch_number).padStart(2,'0');cell('').append(branch);
   const device=cell(i.device_name),ip=document.createElement('small');ip.textContent=i.ip_address||'IP sin registrar';device.append(ip);
   const problem=cell(''),button=document.createElement('button');button.type='button';button.className='text-button home-incident-link';button.dataset.homeIncidentId=String(i.id);button.textContent=(labels[i.problem_type]||i.title)+(i.channel_number?' · Cámara '+String(i.channel_number).padStart(2,'0'):'');problem.append(button);
   const state=document.createElement('span');state.className='home-state';state.dataset.state=i.tracking_state||i.status;state.textContent=states[i.tracking_state]||states[i.status]||'Pendiente';state.title='Última detección: '+formatRecordingDate(i.last_detected_at);cell('').append(state);list.append(row);
  }
  if(!rows.length){const row=document.createElement('tr'),td=document.createElement('td');td.colSpan=4;td.className='home-empty';td.textContent=activeCount?'Consulta el historial para completar la revisión.':'Sin incidencias activas confirmadas.';row.append(td);list.append(row);}
  find('home-incidents-page').textContent=activeCount>rows.length?'Mostrando '+rows.length+' de '+activeCount:'';
 }
`;
 s=swap(s,' function render(data){',functions+' function render(data){');
 s=swap(s,"find('alerts-count-'+id).textContent=String(value);","{const node=find('alerts-count-'+id);node.textContent=String(value);const card=node.closest('.overview-metric');if(card)card.dataset.alert=String(value>0);}");
 s=swap(s,"s.active_incidents?'Hay incidencias automáticas activas. Abra Alertas para revisar prioridad, fechas e historial.':'No hay incidencias automáticas activas confirmadas. Esto no certifica equipos sin comprobar.'","s.active_incidents?'Confirmadas y ordenadas por prioridad.':'Sin incidencias automáticas activas confirmadas.'");
 s=swap(s,"'Datos guardados consultados: '+formatRecordingDate(data.generated_at)+' · Paraguay · Actualización cada 30 segundos.'","'Actualizado '+formatRecordingDate(data.generated_at)+' · cada 30 s'");
 s=swap(s,"const data=await request(base,'/incidents/overview',{token,signal:controller.signal});if(e!==epoch||destroyed)return;render(data);failures=0;",
 `const options={token,signal:controller.signal};const [data,active]=await Promise.all([request(base,'/incidents/overview',options),includeActiveList?request(base,'/incidents?status=active&origin=automatic&limit=100&offset=0',options):Promise.resolve(null)]);if(e!==epoch||destroyed)return;if(active)renderActive(active,data.summary?.active_incidents);render(data);failures=0;`);
 s=swap(s,"listen(find('alerts-open'),'click',()=>onOpen());","if(find('home-incidents-list'))listen(find('home-incidents-list'),'click',event=>{const node=event.target.closest('[data-home-incident-id]');if(node&&context.authorized)onOpen({incident_id:node.dataset.homeIncidentId});});\n listen(find('alerts-open'),'click',()=>onOpen());");
 return s;
});
const {JSDOM}=require(path.join(root,'desktop/node_modules/jsdom')),p=path.join(root,'frontend/index.html'),dom=new JSDOM(fs.readFileSync(p,'utf8')),d=dom.window.document;
const note=d.getElementById('dashboard-message'),main=d.getElementById('alerts-summary');d.getElementById('dashboard').insertBefore(note,main);fs.writeFileSync(p,dom.serialize());

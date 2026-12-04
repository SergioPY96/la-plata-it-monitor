import {InventoryApiError} from './inventory-api.js';
import {formatRecordingDate} from './recordings-presentation.js';
const types={connection:'Conexión',hdd:'HDD',signal:'Señal de cámara',recording:'Grabación',clock:'Fecha y hora',timezone:'Zona horaria incorrecta'};
const states={open:'Abierta',acknowledged:'En seguimiento',resolved:'Resuelta'};
// Límites de días civiles de Paraguay; no depende de la zona horaria de Windows.
export function notificationDateBoundary(day,next=false){
 if(!/^\d{4}-\d{2}-\d{2}$/.test(day)||!Number.isFinite(Date.parse(day+'T00:00:00Z'))||new Date(day+'T00:00:00Z').toISOString().slice(0,10)!==day)throw Error('Date');
 const desired=Date.parse(day+'T00:00:00Z')+(next?86400000:0);
 const formatter=new Intl.DateTimeFormat('en-CA',{timeZone:'America/Asuncion',year:'numeric',month:'2-digit',day:'2-digit',hour:'2-digit',minute:'2-digit',second:'2-digit',hourCycle:'h23'});
 let guess=desired;
 for(let n=0;n<3;n++){const parts=Object.fromEntries(formatter.formatToParts(new Date(guess)).map(p=>[p.type,p.value]));const local=Date.UTC(+parts.year,+parts.month-1,+parts.day,+parts.hour,+parts.minute,+parts.second);guess+=desired-local;}
 return new Date(guess).toISOString();
}
export function initializeNotifications({document,request,onIncident=()=>{},setTimer=setTimeout,clearTimer=clearTimeout,refreshMs=30000}={}){
 const find=id=>document.getElementById(id),view=find('notifications'),listeners=[];
 let context={},identity='',generation=0,controller,busy=false,destroyed=false,timer,offset=0,total=0,unread=null,failures=0;
 const visible=()=>document.visibilityState!=='hidden';
 function message(text,error=false){find('notifications-message').textContent=text;find('notifications-message').dataset.error=String(error);}
 function stopTimer(){if(timer!==undefined)clearTimer(timer);timer=undefined;}
 function schedule(){stopTimer();if(context.authorized&&!destroyed&&visible()){timer=setTimer(()=>{timer=undefined;void load();},Math.min(120000,refreshMs*2**failures));timer?.unref?.();}}
 function controls(){
  const allowed=context.authorized&&!destroyed;find('notifications-bell').disabled=!allowed;
  for(const id of ['notifications-refresh','notifications-branch','notifications-type','notifications-read','notifications-from','notifications-to'])find(id).disabled=!allowed||busy;
  find('notifications-read-all').disabled=context.canWrite===false||!allowed||busy||!unread;
  find('notifications-prev').disabled=!allowed||busy||offset===0;find('notifications-next').disabled=!allowed||busy||offset+20>=total;
  view.setAttribute('aria-busy',String(busy));
  view.querySelectorAll('[data-notification-read],[data-notification-incident]').forEach(b=>b.disabled=!allowed||busy||(b.hasAttribute('data-notification-read')&&context.canWrite===false));
 }
 function clear(){unread=null;total=0;find('notifications-count').textContent='—';find('notifications-bell').setAttribute('aria-label','Notificaciones sin consultar');find('notifications-list').replaceChildren();find('notifications-table').hidden=true;find('notifications-page').textContent='0 notificaciones';find('notifications-updated').textContent='Sin actualización · Consulta periódica cada 30 segundos; no ejecuta diagnósticos.';}
 function cell(row,text){const td=document.createElement('td');td.textContent=text;row.append(td);return td;}
 function button(cell,text,key,id){const b=document.createElement('button');b.type='button';b.className='text-button';b.textContent=text;b.dataset[key]=String(id);cell.append(b);}
 function render(data){
  if(!Array.isArray(data.notifications)||!Number.isInteger(data.total)||!Number.isInteger(data.unread_count)||data.total<0||data.unread_count<0)throw Error('Contract');
  total=data.total;unread=data.unread_count;find('notifications-count').textContent=String(unread);find('notifications-bell').setAttribute('aria-label','Notificaciones: '+unread+' no leídas');
  const list=find('notifications-list');list.replaceChildren();
  for(const item of data.notifications){
   if(!types[item.problem_type]||!states[item.status]||!/^\d+$/.test(String(item.id))||!/^\d+$/.test(String(item.incident_id)))throw Error('Contract');
   const row=document.createElement('tr');row.dataset.notificationId=String(item.id);row.dataset.type=item.problem_type;row.dataset.recovery=String(item.status==='resolved');row.dataset.unread=String(!item.read_at);
   cell(row,String(item.branch_number).padStart(2,'0')+' · '+item.branch_name+' / '+item.device_name);
   cell(row,types[item.problem_type]+(item.channel_number?' · Canal '+String(item.channel_number).padStart(2,'0'):''));
   cell(row,item.event_type==='recovered'?'Recuperación confirmada · Resuelta':item.status==='resolved'?'Resolución administrativa · Resuelta':states[item.status]);
   cell(row,formatRecordingDate(item.created_at));cell(row,item.read_at?'Leída · '+formatRecordingDate(item.read_at):'No leída');
   const actions=cell(row,'');button(actions,'Ver incidencia','notificationIncident',item.incident_id);if(!item.read_at)button(actions,'Marcar leída','notificationRead',item.id);list.append(row);
  }
  find('notifications-table').hidden=!data.notifications.length;find('notifications-page').textContent=total?(offset+1)+'–'+(offset+data.notifications.length)+' de '+total:'0 notificaciones';
  find('notifications-updated').textContent='Consultado: '+formatRecordingDate(new Date().toISOString())+' · Paraguay · Actualización cada 30 segundos';
 }
 async function load(write){
  if(!context.authorized||busy||destroyed)return;stopTimer();const at=generation;controller=new AbortController();const signal=controller.signal,{base,token}=context;busy=true;controls();message(write?'Guardando lectura…':'Consultando notificaciones…');
  const call=(route,options={})=>request(base,route,{...options,token,signal});
  try{
   if(write&&context.canWrite===false)return;if(write)await write(call);if(at!==generation)return;
   const query=new URLSearchParams({limit:'20',offset:String(offset)});
   for(const [key,id]of [['branch_number','notifications-branch'],['type','notifications-type'],['read','notifications-read']])if(find(id).value)query.set(key,find(id).value);
   for(const name of ['from','to'])if(find('notifications-'+name).value)query.set(name,notificationDateBoundary(find('notifications-'+name).value,name==='to'));
   const data=await call('/notifications?'+query);if(at!==generation)return;
   // Reubicar la última página si la lectura de todas elimina los resultados filtrados.
   if(!data.notifications?.length&&offset>0&&Number.isInteger(data.total)){offset=Math.max(0,Math.floor((data.total-1)/20)*20);query.set('offset',String(offset));const adjusted=await call('/notifications?'+query);if(at!==generation)return;render(adjusted);}else render(data);
   failures=0;message(total?'Avisos registrados. La lectura se comparte en Soporte IT.':'No hay notificaciones para estos filtros.');
  }catch(error){if(at===generation){failures=Math.min(2,failures+1);clear();message(error instanceof InventoryApiError?error.message:'No se pudo actualizar o guardar la lectura. Revise las fechas y la conexión; actualice antes de reintentar.',true);}}
  finally{if(at===generation){busy=false;controls();schedule();}}
 }
 function listen(element,event,fn){element.addEventListener(event,fn);listeners.push(()=>element.removeEventListener(event,fn));}
 function close(){view.hidden=true;find('notifications-bell').setAttribute('aria-expanded','false');}
 listen(find('notifications-bell'),'click',()=>{view.hidden=!view.hidden;find('notifications-bell').setAttribute('aria-expanded',String(!view.hidden));if(!view.hidden)void load();});
 listen(find('notifications-close'),'click',close);
 listen(find('notifications-refresh'),'click',()=>void load());
 listen(find('notifications-read-all'),'click',()=>void load(call=>call('/notifications/read-all',{method:'PATCH',body:{confirm:'READ_ALL_NOTIFICATIONS'}})));
 for(const id of ['notifications-branch','notifications-type','notifications-read','notifications-from','notifications-to'])listen(find(id),'change',()=>{offset=0;void load();});
 listen(find('notifications-prev'),'click',()=>{offset=Math.max(0,offset-20);void load();});listen(find('notifications-next'),'click',()=>{offset+=20;void load();});
 listen(find('notifications-list'),'click',event=>{const node=event.target.closest('button');if(!node||busy||!context.authorized)return;if(node.dataset.notificationRead)void load(call=>call('/notifications/'+node.dataset.notificationRead+'/read',{method:'PATCH',body:{confirm:'READ_NOTIFICATION'}}));else if(node.dataset.notificationIncident){close();onIncident(node.dataset.notificationIncident);}});
 listen(document,'visibilitychange',()=>{if(!visible()){generation++;controller?.abort();busy=false;stopTimer();controls();}else if(context.authorized)void load();});
 return {load,setContext(next){
  if(destroyed)return;const key=JSON.stringify([next.base,next.token,next.authorized]);context=next;
  const branch=find('notifications-branch'),selected=branch.value;branch.replaceChildren();const all=document.createElement('option');all.value='';all.textContent='Todas';branch.append(all);
  for(const item of next.branches||[]){const option=document.createElement('option');option.value=String(item.number);option.textContent=String(item.number).padStart(2,'0')+' · '+item.name;branch.append(option);}branch.value=selected;
  if(key!==identity){identity=key;generation++;controller?.abort();stopTimer();busy=false;offset=0;clear();close();for(const id of ['notifications-type','notifications-read','notifications-from','notifications-to'])find(id).value='';branch.value='';message('Autorice la sesión administrativa para consultar notificaciones.');if(next.authorized&&visible())void load();}
  controls();
 },destroy(){destroyed=true;generation++;controller?.abort();stopTimer();context={};clear();close();controls();listeners.forEach(remove=>remove());}};
}
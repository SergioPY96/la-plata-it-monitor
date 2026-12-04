import test from 'node:test';
import assert from 'node:assert/strict';
import {readFile} from 'node:fs/promises';
import {JSDOM} from 'jsdom';
import {initializeNotifications,notificationDateBoundary} from '../../frontend/js/notifications-app.js';
import {InventoryApiError} from '../../frontend/js/inventory-api.js';
const html=await readFile(new URL('../../frontend/index.html',import.meta.url),'utf8');
const fixture=()=>[1,2,3].map((id,i)=>({id:String(id),incident_id:'100'+id,event_id:'200'+id,branch_number:26,branch_name:'Sucursal ficticia',device_name:'<script>PRIVATE</script>',problem_type:['signal','hdd','connection'][i],channel_number:i===0?8:null,status:i===2?'resolved':i===1?'acknowledged':'open',event_type:i===2?'recovered':i===1?'status_changed':'opened',created_at:'2026-10-30T12:12:37Z',read_at:null}));
async function until(fn){for(let n=0;n<100;n++){if(fn())return;await new Promise(r=>setTimeout(r,5));}assert.fail('Notifications UI timeout');}
function setup({fail=false,defer=false,empty=false}={}){
 const dom=new JSDOM(html,{url:'https://client.example',pretendToBeVisual:true}),calls=[],timers=[],opened=[],records=empty?[]:fixture();let resolve;
 const request=async(base,route,options={})=>{
  calls.push({base,route,...options});if(fail)throw new InventoryApiError(503,'Notificaciones no disponibles.');if(defer)return new Promise(r=>resolve=r);
  if(options.method==='PATCH'){for(const record of records)if(route.includes('read-all')||route.includes('/'+record.id+'/read'))record.read_at='2026-10-30T12:15:00Z';return {marked_count:1};}
  const query=new URL(route,'https://backend.example').searchParams;let list=records;if(query.get('read'))list=list.filter(r=>query.get('read')==='read'?r.read_at:!r.read_at);if(query.get('type'))list=list.filter(r=>r.problem_type===query.get('type'));
  return {notifications:structuredClone(list),unread_count:records.filter(r=>!r.read_at).length,total:list.length};
 };
 const app=initializeNotifications({document:dom.window.document,request,onIncident:id=>opened.push(id),setTimer:(fn,ms)=>{const t={fn,ms};timers.push(t);return t;},clearTimer:t=>t.canceled=true}),context={base:'https://backend.example',token:'only-memory',authorized:true,branches:[{number:26,name:'Ficticia'}]},find=id=>dom.window.document.getElementById(id);
 return {dom,calls,timers,opened,records,app,context,find,resolve:()=>resolve,close(){app.destroy();dom.window.close();}};
}
test('fechas civiles en Paraguay se convierten a límites UTC sin depender de Windows',()=>{
 assert.equal(notificationDateBoundary('2026-10-30'),'2026-10-30T03:00:00.000Z');assert.equal(notificationDateBoundary('2026-10-30',true),'2026-10-31T03:00:00.000Z');assert.equal(notificationDateBoundary('2026-12-31',true),'2027-01-01T03:00:00.000Z');for(const day of ['2026-02-30','secret','2026-13-01',''])assert.throws(()=>notificationDateBoundary(day));
});
test('campana exige autorización; contador, tipos, recuperación y fechas; texto seguro',async()=>{
 const ui=setup();try{ui.app.setContext({...ui.context,authorized:false});assert.equal(ui.calls.length,0);assert.equal(ui.find('notifications-bell').disabled,true);ui.app.setContext(ui.context);await until(()=>ui.find('notifications-count').textContent==='3');
  ui.find('notifications-bell').click();await until(()=>ui.find('notifications').getAttribute('aria-busy')==='false');assert.equal(ui.find('notifications').hidden,false);assert.equal(ui.find('notifications-list').children.length,3);assert.match(ui.find('notifications-list').textContent,/Canal 08/);assert.match(ui.find('notifications-list').textContent,/30.10.2026 09:12:37/);assert.match(ui.find('notifications-list').textContent,/Recuperación confirmada/);assert.equal(ui.find('notifications-list').querySelector('script'),null);assert.equal(ui.find('notifications-list').querySelector('[data-type="hdd"]').dataset.unread,'true');assert.ok(ui.calls.every(c=>!c.method));
 }finally{ui.close();}
});
test('lectura individual y conjunta explícitas; acceso exacto a incidencia sin escritura implícita',async()=>{
 const ui=setup();try{ui.app.setContext(ui.context);await until(()=>ui.find('notifications-count').textContent==='3');ui.find('notifications-list').querySelector('[data-notification-incident]').click();assert.deepEqual(ui.opened,['1001']);assert.equal(ui.calls.filter(c=>c.method).length,0);
  ui.find('notifications-list').querySelector('[data-notification-read]').click();await until(()=>ui.find('notifications-count').textContent==='2');const write=ui.calls.find(c=>c.method);assert.deepEqual(write.body,{confirm:'READ_NOTIFICATION'});assert.equal(write.route,'/notifications/1/read');
  ui.find('notifications-read-all').click();await until(()=>ui.find('notifications-count').textContent==='0');assert.deepEqual(ui.calls.filter(c=>c.method).at(-1).body,{confirm:'READ_ALL_NOTIFICATIONS'});assert.equal(ui.find('notifications-read-all').disabled,true);assert.equal(ui.dom.window.localStorage.length,0);assert.equal(ui.dom.window.sessionStorage.length,0);
 }finally{ui.close();}
});
test('filtros de fechas Paraguay, tipo, lectura y sucursal conservan contador global',async()=>{
 const ui=setup();try{ui.app.setContext(ui.context);await until(()=>ui.find('notifications-count').textContent==='3');
  for(const [id,value]of [['notifications-branch','26'],['notifications-type','signal'],['notifications-read','unread'],['notifications-from','2026-10-30'],['notifications-to','2026-10-30']]){ui.find(id).value=value;ui.find(id).dispatchEvent(new ui.dom.window.Event('change'));await until(()=>ui.find('notifications').getAttribute('aria-busy')==='false');}
  const url=new URL(ui.calls.at(-1).route,'https://backend.example');assert.equal(url.searchParams.get('from'),'2026-10-30T03:00:00.000Z');assert.equal(url.searchParams.get('to'),'2026-10-31T03:00:00.000Z');assert.equal(url.searchParams.get('type'),'signal');assert.equal(url.searchParams.get('read'),'unread');assert.equal(ui.find('notifications-count').textContent,'3');assert.equal(ui.find('notifications-list').children.length,1);
 }finally{ui.close();}
});
test('consulta periódica solo GET; no solapa, se detiene al ocultar/cerrar sesión y reanuda visible',async()=>{
 const ui=setup();try{ui.app.setContext(ui.context);await until(()=>ui.timers.length>0);assert.equal(ui.timers.at(-1).ms,30000);const n=ui.calls.length;ui.timers.at(-1).fn();await until(()=>ui.calls.length>n&&ui.find('notifications').getAttribute('aria-busy')==='false');assert.ok(ui.calls.every(c=>!c.method));
  Object.defineProperty(ui.dom.window.document,'visibilityState',{configurable:true,value:'hidden'});ui.dom.window.document.dispatchEvent(new ui.dom.window.Event('visibilitychange'));assert.equal(ui.timers.at(-1).canceled,true);
  Object.defineProperty(ui.dom.window.document,'visibilityState',{configurable:true,value:'visible'});ui.dom.window.document.dispatchEvent(new ui.dom.window.Event('visibilitychange'));await until(()=>ui.find('notifications').getAttribute('aria-busy')==='false');ui.app.setContext({...ui.context,authorized:false,token:''});assert.equal(ui.find('notifications-count').textContent,'—');assert.equal(ui.find('notifications-bell').disabled,true);
 }finally{ui.close();}
});
test('error/vacío y respuesta tardía no conservan datos ni restauran otra sesión',async()=>{
 for(const options of [{fail:true},{empty:true}]){const ui=setup(options);try{ui.app.setContext(ui.context);await until(()=>ui.find('notifications').getAttribute('aria-busy')==='false');assert.equal(ui.find('notifications-table').hidden,true);if(options.fail){assert.equal(ui.find('notifications-message').dataset.error,'true');assert.equal(ui.find('notifications-count').textContent,'—');assert.equal(ui.timers.at(-1).ms,60000);}else assert.match(ui.find('notifications-message').textContent,/No hay notificaciones/);}finally{ui.close();}}
 const ui=setup({defer:true});try{ui.app.setContext(ui.context);await until(()=>ui.calls.length===1);void ui.app.load();assert.equal(ui.calls.length,1);ui.app.setContext({...ui.context,authorized:false,token:''});assert.equal(ui.calls[0].signal.aborted,true);ui.resolve()({notifications:fixture(),total:3,unread_count:3});await new Promise(r=>setTimeout(r,5));assert.equal(ui.find('notifications-count').textContent,'—');assert.equal(ui.find('notifications-list').children.length,0);}finally{ui.close();}
});
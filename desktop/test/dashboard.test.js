import test from 'node:test';
import assert from 'node:assert/strict';
import {readFile} from 'node:fs/promises';
import {JSDOM} from 'jsdom';
import {initializeDashboard} from '../../frontend/js/dashboard-app.js';
import {InventoryApiError} from '../../frontend/js/inventory-api.js';
const html=await readFile(new URL('../../frontend/index.html',import.meta.url),'utf8');
const report=()=>({generated_at:'2026-10-28T12:00:00Z',runtime:{active:false},summary:{registered_branches:2,active_dvrs:2,monitored_dvrs:0,active_incidents:1,cameras_no_signal:1,hdd_failures:0},branch_options:[{number:35,name:'Ficticia 35'},{number:65,name:'Ficticia 65'}],branches:[{number:35,name:'Ficticia 35',dvr_count:1,monitored_dvrs:0,state:'disabled',active_incidents:1,last_checked_at:'2026-10-28T11:55:00Z'}],total:1});
const device={id:'3',name:'DVR 35',branch_number:35,model:'F1',state:'disabled',observed_state:'issues',source:'manual',monitoring_enabled:false,interval_seconds:900,active_incidents:1,last_checked_at:'2026-10-28T11:55:00Z',observation_reason:'confirmed_problem'};
async function until(fn){for(let n=0;n<100;n++){if(fn())return;await new Promise(r=>setTimeout(r,5));}assert.fail('UI timeout');}
function setup({fail=false,defer=false,empty=false}={}){
 const dom=new JSDOM(html,{url:'https://client.example'}),find=id=>dom.window.document.getElementById(id),calls=[],timers=new Map(),links=[];let timerId=0,resolve;
 find('dashboard').hidden=true;
 const request=async(base,route,options)=>{calls.push({base,route,...options});if(fail)throw new InventoryApiError(503,'Panel no disponible.');if(defer)return new Promise(r=>resolve=r);if(route.includes('/devices?'))return {branch:{number:35,name:'Ficticia 35'},devices:[device],total:1};const data=report();if(empty){data.branches=[];data.total=0;}return data;};
 const app=initializeDashboard({document:dom.window.document,request,setTimer:(fn,ms)=>{const id=++timerId;timers.set(id,{fn:()=>{timers.delete(id);fn();},ms});return id;},clearTimer:id=>timers.delete(id),onDevice:(...args)=>links.push(['device',...args]),onIncidents:filters=>links.push(['incidents',filters])});
 const context={base:'https://backend.example',token:'admin-memory',authorized:true};app.setContext(context);
 return {dom,find,app,calls,timers,links,context,resolve:()=>resolve,close(){app.destroy();dom.window.close();}};
}
test('panel inicial sin autorización, solo lecturas y ningún temporizador oculto',()=>{
 const ui=setup();try{assert.equal(ui.calls.length,0);assert.equal(ui.timers.size,0);ui.app.setContext({...ui.context,authorized:false,token:''});ui.find('dashboard-tab').click();assert.equal(ui.calls.length,0);assert.equal(ui.find('dashboard-refresh').disabled,true);assert.match(ui.find('dashboard-message').textContent,/Autorice/);}finally{ui.close();}
});
test('indicadores, estados deshabilitados, fechas Paraguay y navegación exacta a DVR/incidencias',async()=>{
 const ui=setup();try{
  ui.find('dashboard-tab').click();await until(()=>!ui.find('dashboard-refresh').disabled);assert.equal(ui.find('dashboard-count-branches').textContent,'2');assert.match(ui.find('dashboard-runtime').textContent,/pausado/);assert.match(ui.find('dashboard-list').textContent,/Monitoreo deshabilitado/);assert.match(ui.find('dashboard-updated').textContent,/28\/10\/2026 09:00:00/);
  ui.find('dashboard-list').querySelector('[data-dashboard-branch]').click();await until(()=>!ui.find('dashboard-refresh').disabled);assert.match(ui.find('dashboard-device-list').textContent,/Falla observada.*Manual/);
  ui.find('dashboard-device-list').querySelector('[data-dashboard-device]').click();assert.deepEqual(ui.links[0],['device','3',35]);ui.find('dashboard-device-list').querySelector('[data-dashboard-device-incidents]').click();assert.equal(ui.links[1][1].device_id,'3');
  assert.ok(ui.calls.every(c=>!c.method&&c.route.startsWith('/dashboard')));assert.equal(ui.dom.window.localStorage.length,0);assert.equal(ui.dom.window.sessionStorage.length,0);
 }finally{ui.close();}
});
test('filtros, actualización manual y periódica solo solicitan PostgreSQL; se detienen al salir',async()=>{
 const ui=setup();try{
  ui.find('dashboard-tab').click();await until(()=>!ui.find('dashboard-refresh').disabled);assert.equal(ui.timers.size,1);assert.equal([...ui.timers.values()][0].ms,30000);
  const n=ui.calls.length;[...ui.timers.values()][0].fn();await until(()=>!ui.find('dashboard-refresh').disabled);assert.equal(ui.calls.length,n+1);
  ui.find('dashboard-state').value='unverified';ui.find('dashboard-state').dispatchEvent(new ui.dom.window.Event('change'));await until(()=>!ui.find('dashboard-refresh').disabled);assert.match(ui.calls.at(-1).route,/state=unverified/);
  ui.find('dashboard-auto').checked=false;ui.find('dashboard-auto').dispatchEvent(new ui.dom.window.Event('change'));assert.equal(ui.timers.size,0);ui.find('dashboard-refresh').click();await until(()=>!ui.find('dashboard-refresh').disabled);assert.equal(ui.timers.size,0);
  ui.find('dashboard-auto').checked=true;ui.find('dashboard-auto').dispatchEvent(new ui.dom.window.Event('change'));assert.equal(ui.timers.size,1);ui.find('branches-tab').click();assert.equal(ui.timers.size,0);assert.equal(ui.find('dashboard').hidden,true);assert.ok(ui.calls.every(c=>!c.method));
 }finally{ui.close();}
});
test('error limpia resultados, vacío explícito y respuesta tardía tras logout no restaura datos',async()=>{
 for(const options of [{fail:true},{empty:true}]){const ui=setup(options);try{ui.find('dashboard-tab').click();await until(()=>!ui.find('dashboard-refresh').disabled);if(options.fail){assert.equal(ui.find('dashboard-message').dataset.error,'true');assert.equal(ui.find('dashboard-count-branches').textContent,'—');}else assert.match(ui.find('dashboard-message').textContent,/No hay sucursales/);assert.equal(ui.find('dashboard-table').hidden,true);}finally{ui.close();}}
 const ui=setup({defer:true});try{ui.find('dashboard-tab').click();ui.app.setContext({...ui.context,authorized:false,token:''});assert.equal(ui.calls[0].signal.aborted,true);ui.resolve()(report());await new Promise(r=>setTimeout(r,10));assert.equal(ui.find('dashboard-table').hidden,true);assert.equal(ui.timers.size,0);assert.equal(ui.find('dashboard-count-branches').textContent,'—');}finally{ui.close();}
});
import test from 'node:test';import assert from 'node:assert/strict';import {readFile} from 'node:fs/promises';import {JSDOM} from 'jsdom';
import {initializeDvrInventory,dvrObservationText} from '../../frontend/js/dvr-inventory.js';
const html=await readFile(new URL('../../frontend/index.html',import.meta.url),'utf8');
const report=()=>({read_only:true,network_requests:0,generated_at:'2026-11-13T12:00:00Z',runtime:{status:'active'},summary:{registered_dvrs:2,enabled_dvrs:1,pending_branches:64,replaced_dvrs:1,branches_with_dvr:1,total_branches:65},limit:10,offset:0,total:65,
 branches:[{number:1,name:'Sucursal 01',registered:true,has_dvr:true,devices:[{id:'1',name:'DVR <img onerror=alert(1)>',ip_address:'192.0.2.1',model:'SIMULADO',lifecycle_status:'active',monitoring:{interval_seconds:900,enabled:true,effective:true},observation:{check_id:'1',checked_at:'2026-11-13T11:59:00Z',fresh:true,configuration_matches:true,issue:'authentication',communication:{state:'error'}}}]},
 {number:46,name:'Sucursal 46',registered:true,has_dvr:false,devices:[]},
 {number:65,name:'Sucursal 65',registered:true,has_dvr:false,devices:[{id:'2',name:'Anterior',ip_address:'192.0.2.65',lifecycle_status:'replaced',monitoring:{interval_seconds:900,enabled:false},observation:{issue:'unverified',communication:{state:'unverified'}}}]}]});
const until=async f=>{for(let i=0;i<150;i++){if(f())return;await new Promise(r=>setTimeout(r,5));}throw Error('UI deadline');};
test('production inventory can resume initial loading after authorization/navigation without duplicate reads',async()=>{
 const dom=new JSDOM(html),document=dom.window.document;let calls=0,complete;
 document.getElementById('devices').hidden=true;
 const app=initializeDvrInventory({document,request:()=>{calls++;return new Promise(resolve=>{complete=resolve;});},setTimer:()=>0,clearTimer:()=>{}});
 try{app.setContext({base:'https://server.example',authorized:true,token:'fictitious'});app.ensureLoaded();assert.equal(calls,0);document.getElementById('devices').hidden=false;app.ensureLoaded();app.ensureLoaded();assert.equal(calls,1);complete(report());await until(()=>document.getElementById('dvr-inventory-registered').textContent==='2');app.ensureLoaded();assert.equal(calls,1);}finally{app.destroy();dom.window.close();}
});
function setup(){const dom=new JSDOM(html),document=dom.window.document;document.getElementById('devices').hidden=false;const calls=[],timers=[],added=[],details=[];let failure=null;
 const app=initializeDvrInventory({document,request:async(_base,path,options)=>{calls.push({path,...options});if(failure)throw failure;return report();},setTimer:(fn,ms)=>{const entry={fn,ms,active:true};timers.push(entry);return entry;},clearTimer:t=>{t.active=false;},onAdd:n=>added.push(n),onDevice:(id,branch)=>details.push({id,branch})});
 return {dom,document,app,calls,timers,added,details,fail:x=>failure=x};}
test('DVR administration renders counts, pending branches, interval/history and uses GET only',async()=>{const s=setup(),f=id=>s.document.getElementById(id);
 try{s.app.setContext({base:'https://server.example',token:'memory-only',authorized:true});await until(()=>f('dvr-inventory-registered').textContent==='2');
  assert.equal(f('dvr-inventory-enabled').textContent,'1');assert.equal(f('dvr-inventory-pending').textContent,'64');const first=f('dvr-inventory-list').querySelector('tr');assert.equal(first.children.length,6);assert.match(first.children[2].textContent,/Error de autenticación/);assert.match(first.children[3].textContent,/15 min/);
  assert.match(f('dvr-inventory-list').textContent,/Sin DVR vigente; historial conservado/);assert.equal(s.document.querySelectorAll('#dvr-inventory-list img').length,0);
  s.document.querySelector('[data-dvr-add="46"]').click();assert.deepEqual(s.added,[46]);s.document.querySelector('[data-dvr-detail="1"]').click();assert.deepEqual(s.details,[{id:'1',branch:1}]);
  assert.ok(s.calls.every(c=>c.path.startsWith('/inventory/dvr-overview?')&&(!c.method||c.method==='GET')));assert.equal(s.timers.at(-1).ms,30000);
 }finally{s.app.destroy();s.dom.window.close();}});
test('temporary errors retain data as stale, retry with bounds and do not invent zero counts',async()=>{const s=setup(),f=id=>s.document.getElementById(id);
 try{s.app.setContext({base:'https://server.example',token:'t',authorized:true});await until(()=>f('dvr-inventory-registered').textContent==='2');s.fail({status:0});await s.app.refresh();
  await until(()=>f('dvr-inventory-message').textContent.includes('Sin conexión'));assert.equal(f('dvr-inventory-registered').textContent,'2');assert.equal(f('dvr-inventory').dataset.stale,'true');assert.equal(s.timers.at(-1).ms,10000);
  for(let i=0;i<4;i++){s.timers.at(-1).fn();await until(()=>f('dvr-inventory').getAttribute('aria-busy')==='false');}assert.equal(s.timers.at(-1).ms,300000);
  s.fail(null);s.app.refresh();await until(()=>f('dvr-inventory').dataset.stale==='false');assert.equal(s.timers.at(-1).ms,30000);
 }finally{s.app.destroy();s.dom.window.close();}});
test('authorization loss blocks actions; backend version error and server switch do not show false empty inventory',async()=>{const s=setup(),f=id=>s.document.getElementById(id);
 try{s.fail({status:404});s.app.setContext({base:'https://server.example',token:'t',authorized:true});await until(()=>f('dvr-inventory-message').textContent.includes('requiere la actualización'));assert.equal(f('dvr-inventory-registered').textContent,'—');
  s.fail(null);s.app.refresh();await until(()=>f('dvr-inventory-registered').textContent==='2');s.app.setContext({base:'https://server.example',token:'',authorized:false,retainData:true});assert.equal(s.document.querySelector('[data-dvr-add="46"]').disabled,true);assert.equal(f('dvr-inventory-registered').textContent,'2');
  const count=s.calls.length;s.app.refresh();assert.equal(s.calls.length,count);s.app.setContext({base:'https://different.example',authorized:false});assert.equal(f('dvr-inventory-registered').textContent,'—');
 }finally{s.app.destroy();s.dom.window.close();}});
test('DVR communication presentation keeps authentication, confirmed offline and unknown separate',()=>{
 assert.equal(dvrObservationText({issue:'authentication',communication:{state:'error'}}).communication,'Error de autenticación');
 assert.equal(dvrObservationText({issue:'connection',communication:{state:'pending'}}).communication,'Sin comunicación; pendiente de confirmación');
 assert.equal(dvrObservationText({communication:{state:'offline'}}).communication,'Fuera de línea confirmado');
 assert.equal(dvrObservationText({}).communication,'Sin verificar');assert.match(dvrObservationText({checked_at:'2026-01-01Z'}).history,/antigua/);
});

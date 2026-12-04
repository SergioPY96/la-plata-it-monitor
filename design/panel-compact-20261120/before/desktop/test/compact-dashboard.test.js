import test from 'node:test';
import assert from 'node:assert/strict';
import {readFile} from 'node:fs/promises';
import {JSDOM} from 'jsdom';
import {initializeAlerts} from '../../frontend/js/alerts-app.js';
const html=await readFile(new URL('../../frontend/index.html',import.meta.url),'utf8');
const fixture=()=>({generated_at:'2026-11-09T17:00:00Z',summary:{active_incidents:1,branches_affected:1,dvrs_offline:0,cameras_no_signal:1,hdd_errors:0,recording_problems:0},recording_verifications:[],pending_confirmations:[]});
const incident={id:'6',branch_number:8,device_name:'DVR 08',ip_address:'203.0.113.8',lifecycle_status:'active',problem_type:'signal',channel_number:4,status:'open',tracking_state:'persistent'};
async function until(fn){for(let n=0;n<100;n++){if(fn())return;await new Promise(r=>setTimeout(r,2));}assert.fail('UI deadline');}
function setup(){
 const dom=new JSDOM(html,{url:'https://client.example',pretendToBeVisual:true}),calls=[],timers=new Map(),opened=[];let next=0,summary=fixture(),rows=[incident],failList=false;
 const app=initializeAlerts({document:dom.window.document,includeActiveList:true,setTimer:(fn,ms)=>{timers.set(++next,{fn,ms});return next;},clearTimer:id=>timers.delete(id),onOpen:f=>opened.push(f),request:async(base,route,options)=>{calls.push({route,...options});if(route.includes('/incidents?')){if(failList)throw Error('offline');return {incidents:rows,total:rows.length};}return summary;}});
 const find=id=>dom.window.document.getElementById(id);
 return {dom,app,calls,timers,opened,find,context:{base:'https://backend.example',token:'in-memory-only',authorized:true},setSummary:x=>summary=x,setRows:x=>rows=x,fail:()=>failList=true,close(){app.destroy();dom.window.close();}};
}
test('one six-metric summary, one compact four-column table, secondary controls retained',()=>{
 const u=setup();try{
 assert.equal(u.dom.window.document.querySelectorAll('.overview-metric').length,6);
 assert.deepEqual([...u.dom.window.document.querySelectorAll('.metric-label span')].map(n=>n.textContent),['Sucursales','DVR monitoreados','Incidencias activas','Sucursales con problemas','Cámaras sin señal','HDD con fallas']);
 assert.deepEqual([...u.find('home-incidents-table').querySelectorAll('th')].map(n=>n.textContent),['Sucursal','Equipo','Falla','Estado']);
 assert.equal(u.find('dashboard-branch-browser').open,true);assert.ok(u.find('branches').contains(u.find('dashboard-branch-browser')));assert.equal(u.find('alerts-verification-panel').open,false);assert.ok(u.find('server-form'));assert.ok(u.find('dashboard-device-list'));
 }finally{u.close();}
});
test('current incidents load as text and navigate to their existing detail without writes',async()=>{
 const u=setup();try{u.setRows([{...incident,device_name:'<img src=x onerror=alert(1)>'}]);u.app.setContext(u.context);await until(()=>u.timers.size);
 assert.match(u.find('home-incidents-list').textContent,/08.*203.0.113.8.*Cámara 04.*Persistente/);assert.equal(u.find('home-incidents-list').querySelector('img'),null);
 u.find('home-incidents-list').querySelector('button').click();assert.deepEqual(u.opened,[{incident_id:'6'}]);assert.ok(u.calls.every(r=>!r.method&&r.route.startsWith('/incidents')));
 }finally{u.close();}
});
test('periodic recovery clears confirmed counts and rows without duplicate entries',async()=>{
 const u=setup();try{u.app.setContext(u.context);await until(()=>u.timers.size);await u.app.load();assert.equal(u.find('home-incidents-list').querySelectorAll('[data-home-incident]').length,1);
 const s=fixture();s.summary.active_incidents=0;s.summary.branches_affected=0;s.summary.cameras_no_signal=0;u.setSummary(s);u.setRows([]);const task=[...u.timers.values()][0];assert.equal(task.ms,30000);task.fn();await until(()=>u.find('alerts-count-active').textContent==='0');assert.match(u.find('home-incidents-list').textContent,/Sin incidencias activas confirmadas/);
 }finally{u.close();}
});
test('a failed table request retains the preceding snapshot and marks it stale',async()=>{
 const u=setup();try{u.app.setContext(u.context);await until(()=>u.timers.size);u.fail();await u.app.load();assert.equal(u.find('alerts-summary').dataset.stale,'true');assert.equal(u.find('alerts-count-active').textContent,'1');assert.equal(u.find('home-incidents-list').querySelectorAll('[data-home-incident]').length,1);assert.equal(u.find('alerts-nav-count').textContent,'?');
 }finally{u.close();}
});
test('compact preview is bounded and omits replaced/resolved entries',async()=>{
 const u=setup();try{u.setRows([{...incident,id:'2',lifecycle_status:'replaced'},{...incident,id:'3',status:'resolved'},...Array.from({length:8},(_,i)=>({...incident,id:String(20+i)}))]);u.app.setContext(u.context);await until(()=>u.timers.size);assert.equal(u.find('home-incidents-list').querySelectorAll('[data-home-incident]').length,6);assert.equal(u.find('home-incidents-list').querySelector('[data-home-incident="2"]'),null);
 }finally{u.close();}
});

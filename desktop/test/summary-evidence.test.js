import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import {JSDOM} from 'jsdom';
import {initializeAlerts} from '../../frontend/js/alerts-app.js';
import {initializeSignalWorkspace} from '../../frontend/js/signal-workspace.js';
import {summarizeSignalEvidence,initializeSummaryEvidence} from '../../frontend/js/summary-evidence.js';
import {initializeDashboard} from '../../frontend/js/dashboard-app.js';
const html=fs.readFileSync(new URL('../../frontend/index.html',import.meta.url),'utf8'),at='2026-12-03T12:00:00Z';
const row=id=>({id,device_id:1,channel_id:id,channel_number:id,branch_number:1,device_type:'dvr',device_name:'Simulado',problem_type:'signal',status:'open',origin:'automatic',lifecycle_status:'active',last_detected_at:at});
const camera=(id,state='no_video',reason='signal_evidence')=>({id,number:id,signal:{state,reason,source:'automatic',observed_at:at}});
test('configured monitoring, effective runtime, query time and saved observation time remain separate',async()=>{
 const dom=new JSDOM(html,{pretendToBeVisual:true}),document=dom.window.document;initializeSummaryEvidence(document);
 const app=initializeDashboard({document,presentationClarity:true,setTimer:()=>1,clearTimer(){},request:async()=>({generated_at:at,total:1,branches:[{number:1,name:'Simulada',state:'disabled',dvr_count:1,monitored_dvrs:1,active_incidents:0,last_checked_at:'2026-12-02T12:00:00Z'}],branch_options:[],runtime:{active:false,status:'disabled'},summary:{registered_branches:0,active_dvrs:1,monitored_dvrs:1,monitored_devices:1,active_incidents:0,cameras_no_signal:0,hdd_failures:0,effective_dvrs:0}})});
 try{app.setContext({base:'https://fixture.invalid',authorized:true});for(let i=0;i<100&&document.getElementById('dashboard').getAttribute('aria-busy')!=='false';i++)await new Promise(r=>setTimeout(r,5));assert.match(document.getElementById('home-effective-monitoring').textContent,/: 0/);assert.match(document.getElementById('dashboard-count-monitored').parentElement.textContent,/1 DVR con monitoreo configurado/);assert.match(document.getElementById('home-last-observation').textContent,/02\/12\/2026/);assert.match(document.getElementById('panel-updated').textContent,/03\/12\/2026/);assert.match(document.getElementById('dashboard-runtime').textContent,/deshabilitado/);}finally{app.destroy();dom.window.close();}
});
function fixture(n=3){
 const dom=new JSDOM(html,{pretendToBeVisual:true}),document=dom.window.document,calls=[];let rows=Array.from({length:n},(_,i)=>row(i+1)),active=false,fail=false;
 const timers=new Map();let timerId=0;
 const app=initializeAlerts({document,evidencePresentation:true,request:async(_base,p,options)=>{
  calls.push({p,method:options.method||'GET'});if(fail)throw Error('fixture unavailable');
  if(p==='/incidents/overview')return {generated_at:at,summary:{active_incidents:rows.length,branches_affected:rows.length?1:0,cameras_no_signal:rows.length,dvrs_offline:0,hdd_errors:0,recording_problems:0},clock_verifications:[],recording_verifications:[],pending_confirmations:[]};
  if(p.startsWith('/incidents?')){const offset=Number(new URLSearchParams(p.split('?')[1]).get('offset'));return {incidents:rows.slice(offset,offset+100),total:rows.length};}
  if(p.startsWith('/inventory/'))return {read_only:true,network_requests:0,total:1,branches:[{number:1,devices:[{id:1,lifecycle_status:'active',monitoring:{effective:active},observation:{check_id:1,source:'automatic',checked_at:at}}]}]};
  if(p==='/devices/1/diagnostic-overview')return {read_only:true,network_requests:0,device:{id:1},generated_at:at,camera_monitoring:{signal_interval_seconds:300},cameras:rows.map(i=>camera(i.id))};
  throw Error('Unexpected route '+p);
 },setTimer:fn=>{timers.set(++timerId,fn);return timerId;},clearTimer:id=>timers.delete(id)});
 return {dom,document,app,calls,find:id=>document.getElementById(id),timers,active:v=>active=v,fail:v=>fail=v,rows:v=>rows=v,async load(){app.setContext({base:'https://fixture.invalid',authorized:true,token:'fictitious'});for(let i=0;i<100&&!timers.size;i++)await new Promise(r=>setTimeout(r,5));assert.ok(timers.size);},close(){app.destroy();dom.window.close();}};
}
test('Panel distinguishes three open signal incidents from zero currently confirmed losses and uses only saved GETs',async()=>{
 const f=fixture();try{await f.load();assert.equal(f.find('alerts-count-active').textContent,'3');assert.equal(f.find('alerts-count-signal').textContent,'0');assert.equal(f.find('home-signal-evidence').textContent,'3 pendientes de verificación · 3 abiertas');assert.equal(f.document.querySelectorAll('[data-home-incident]').length,3);assert.equal(f.document.querySelectorAll('[data-signal-evidence=pending]').length,3);assert.doesNotMatch(f.find('home-incidents-list').textContent,/Pérdida de señal confirmada/);assert.ok(f.calls.every(c=>c.method==='GET'));}finally{f.close();}
});
test('evidence failure retains last valid counters as stale; later resolved input leaves the open summary without closing records',async()=>{
 const f=fixture();try{await f.load();f.fail(true);await f.app.load();assert.equal(f.find('alerts-count-active').textContent,'3');assert.equal(f.find('home-signal-evidence').textContent,'3 pendientes de verificación · 3 abiertas');assert.equal(f.find('alerts-summary').dataset.stale,'true');assert.match(f.find('alerts-status').textContent,/desactualizados/);f.fail(false);f.rows([row(1),row(2)]);await f.app.load();assert.equal(f.find('alerts-count-active').textContent,'2');assert.match(f.find('home-signal-evidence').textContent,/2 pendientes/);}finally{f.close();}
});
test('failed initial consultation never renders false zero or normal state',async()=>{
 const f=fixture();try{f.fail(true);await f.load();assert.equal(f.find('alerts-count-signal').textContent,'—');assert.match(f.find('home-signal-evidence').textContent,/—/);assert.equal(f.find('alerts-summary').dataset.stale,'true');assert.doesNotMatch(f.find('home-incidents-list').textContent,/Sin incidencias activas confirmadas/);}finally{f.close();}
});
test('summary covers all pages while keeping only six preview rows and deduplicating device evidence requests',async()=>{
 const f=fixture(105);try{await f.load();assert.match(f.find('home-signal-evidence').textContent,/105 pendientes/);assert.equal(f.document.querySelectorAll('[data-home-incident]').length,6);assert.equal(f.calls.filter(c=>c.p.startsWith('/incidents?')).length,2);assert.equal(f.calls.filter(c=>c.p==='/devices/1/diagnostic-overview').length,1);}finally{f.close();}
});
test('Panel and Alerts share classification: fresh loss, unknown channel and recovery pending stay independent from incident status',()=>{
 const dom=new JSDOM(html),document=dom.window.document,rows=[1,2,3].map(id=>Object.freeze(row(id))),entries=new Map([['1',{active:true,receivedAt:0,data:{device:{id:1},generated_at:at,camera_monitoring:{signal_interval_seconds:300},cameras:[camera(1),camera(2,'unverified','unsupported'),camera(3,'signal_present')]}}]]);
 const summary=summarizeSignalEvidence([...rows,rows[0]],entries,{now:()=>0});const workspace=initializeSignalWorkspace({document,presentationClarity:true,now:()=>0});
 try{workspace.setContext({authorized:true,branches:[{number:1,name:'Simulada'}]});workspace.render(rows,{known:true,stale:false,entries});assert.equal(summary.confirmed,1);assert.equal(summary.pending,2);assert.equal(document.getElementById('signal-confirmed-count').textContent,'1');assert.equal(document.getElementById('signal-pending-count').textContent,'2');assert.equal(document.getElementById('alerts-filter-evidence').value,'');assert.equal(document.querySelectorAll('[data-alert-incident]').length,3);
  const filter=document.getElementById('alerts-filter-evidence');filter.value='confirmed';filter.dispatchEvent(new dom.window.Event('change'));workspace.render(rows,{known:true,stale:false,entries});assert.equal(filter.value,'confirmed');assert.equal(document.querySelectorAll('[data-alert-incident]').length,1);assert.match(document.getElementById('alerts-filter-context').textContent,/Filtros activos/);document.getElementById('alerts-reset-filters').click();assert.equal(filter.value,'');assert.equal(document.getElementById('alerts-filter-state').value,'active');assert.equal(document.querySelectorAll('[data-alert-incident]').length,3);assert.ok(rows.every(i=>i.status==='open'));
 }finally{workspace.destroy();dom.window.close();}
});

import test from 'node:test';
import assert from 'node:assert/strict';
import {readFile} from 'node:fs/promises';
import {JSDOM} from 'jsdom';
import {updateClockViews,storedClock,markClockStale,clockAttentionKind} from '../../frontend/js/clock-presentation.js';
import {initializeAlerts} from '../../frontend/js/alerts-app.js';
import {initializeIncidents} from '../../frontend/js/incidents-app.js';
const html=await readFile(new URL('../../frontend/index.html',import.meta.url),'utf8');
const normal=(id,branch=1)=>({device_id:String(id),branch_number:branch,device_name:'DVR '+id,ip_address:'203.0.113.'+id,state:'verified',observed_level:'normal',confirmed_level:'normal',label:'Dentro del umbral',difference_seconds:0,checked_at:'2026-12-01T12:00:00Z',clock_wall_time:'2026-12-01T09:00:00',reference_wall_time:'2026-12-01T09:00:00',zone:{state:'verified',informational:true,configured:'UTC-03:00',expected:'UTC-03:00',label:'Zona coincidente (informativa)',confirmed_level:'normal'}});
const failed=id=>({...normal(id),observed_level:'critical',confirmed_level:'critical',label:'Alerta confirmada',alert_reason:'incorrect_time',difference_seconds:3600});
const make=()=>{const dom=new JSDOM(html,{url:'https://client.example',pretendToBeVisual:true});return {dom,doc:dom.window.document,find:id=>dom.window.document.getElementById(id)};};
const attention=doc=>[...doc.querySelectorAll('[data-clock-attention-device]')];
async function until(fn){for(let n=0;n<100;n++){if(fn())return;await new Promise(r=>setTimeout(r,5));}assert.fail('UI deadline');}

test('history contains only incident controls; Diagnostics retains every normal clock without counting it as an incident',()=>{
 const {dom,doc,find}=make();try{
  assert.equal(find('incidents-history-browser').contains(find('clock-monitor')),false);
  assert.equal(find('diagnostic-clock-section').contains(find('clock-monitor')),true);
  assert.equal(find('incidents').contains(find('clock-attention')),true);
  for(const id of ['incidents-branch','incidents-type','incidents-status','incidents-origin','incidents-list'])assert(find('incidents-history-browser').contains(find(id)));
  assert(find('incident-detail').contains(find('incident-events'))); // Existing separate detail panel is retained.
  const rows=Array.from({length:63},(_,i)=>normal(i+1,i+1));updateClockViews(doc,rows);
  assert.equal(attention(doc).length,0);assert.equal(find('clock-monitor-list').children.length,63);
  assert.equal(storedClock(doc,63),rows[62]);assert.match(find('clock-attention-list').textContent,/Sin observaciones horarias/);
  assert.equal(find('diagnostic-clock-all').open,false);
 }finally{dom.window.close();}
});

test('confirmed faults, first observations, pending recoveries and unknowns are distinct; timezone metadata alone is excluded',()=>{
 const {dom,doc,find}=make();try{
  const rows=[normal(1),failed(2),{...failed(3),confirmed_level:'normal'}, {...failed(4),observed_level:'normal',label:'Recuperación pendiente (1/2)'},{...normal(5),state:'unverifiable',reason:'timeout'}, {...normal(6),zone:{informational:true,mismatch:true,configured:'UTC+08:00'}}, {...failed(7),state:'unverifiable',reason:'authentication_cooldown'}];
  updateClockViews(doc,rows);assert.deepEqual(attention(doc).map(tr=>[tr.dataset.clockAttentionDevice,tr.dataset.clockAttentionKind]),[['2','confirmed'],['3','pending'],['4','pending'],['5','unverifiable'],['7','unverifiable']]);
  assert.match(find('clock-attention-status').textContent,/5 mostrados de 5.*1 fallas horarias confirmadas.*2 pendientes.*2 no verificables/);
  assert.match(attention(doc)[2].textContent,/Recuperación pendiente/);assert.equal(clockAttentionKind({...normal(8),observed_level:undefined}),'unverifiable');
  assert.equal(storedClock(doc,6),rows[5]);
 }finally{dom.window.close();}
});

test('attention filters apply only to observations and survive refreshes; the full diagnostic set stays intact',()=>{
 const {dom,doc,find}=make();try{
  const rows=[{...failed(1),branch_number:1},{...normal(2,3),state:'unverifiable'},normal(3,3)];
  updateClockViews(doc,rows);find('clock-attention-branch').value='3';find('clock-attention-branch').dispatchEvent(new dom.window.Event('change'));
  find('clock-attention-state').value='unverifiable';find('clock-attention-state').dispatchEvent(new dom.window.Event('change'));
  find('incidents-type').value='hdd';find('incidents-status').value='resolved';updateClockViews(doc,rows);updateClockViews(doc,rows);
  assert.equal(attention(doc).length,1);assert.equal(attention(doc)[0].dataset.clockAttentionDevice,'2');
  assert.equal(find('clock-monitor-list').children.length,3);assert.equal(find('clock-attention-branch').value,'3');assert.equal(find('clock-attention-state').value,'unverifiable');
  assert.equal(find('incidents-type').value,'hdd');assert.equal(find('incidents-status').value,'resolved');assert.match(find('clock-attention-status').textContent,/1 mostrados de 2/);
 }finally{dom.window.close();}
});

test('connection failure preserves the last attention distribution instead of inventing new failures on normal DVRs',()=>{
 const {dom,doc,find}=make();try{
  const rows=[normal(1),failed(2)];updateClockViews(doc,rows);markClockStale(doc);markClockStale(doc);
  assert.equal(attention(doc).length,1);assert.equal(attention(doc)[0].dataset.clockAttentionDevice,'2');
  assert.equal(find('clock-attention').dataset.stale,'true');assert.match(find('clock-attention-status').textContent,/Datos desactualizados.*1 mostrados de 1/);
  assert.match(attention(doc)[0].textContent,/No verificable/);assert.equal(storedClock(doc,1).state,'unverifiable');
  updateClockViews(doc,rows);assert.equal(find('clock-attention').dataset.stale,'false');assert.equal(storedClock(doc,1).state,'verified');
 }finally{dom.window.close();}
});

test('first good reading retains attention; confirmed recovery leaves attention but remains available in Diagnostics',()=>{
 const {dom,doc,find}=make();try{
  updateClockViews(doc,[failed(1)]);updateClockViews(doc,[{...failed(1),observed_level:'normal',label:'Recuperación pendiente (1/2)'}]);assert.equal(attention(doc).length,1);
  updateClockViews(doc,[normal(1)]);assert.equal(attention(doc).length,0);assert.equal(storedClock(doc,1).confirmed_level,'normal');assert.match(find('clock-monitor-list').textContent,/Dentro del umbral/);
 }finally{dom.window.close();}
});

test('no clock data is not presented as zero problems or a normal result',()=>{
 const {dom,doc,find}=make();try{
  updateClockViews(doc,[]);assert.match(find('clock-attention-status').textContent,/aún no consultadas.*No se confirma/);assert.doesNotMatch(find('clock-attention-status').textContent,/0.*confirmadas/);assert.match(find('clock-monitor-list').textContent,/No verificable/);
 }finally{dom.window.close();}
});

test('repeated alert refresh and observation filters only issue existing GETs; counters do not acquire clock observations',async()=>{
 const {dom,doc,find}=make(),calls=[];
 const data={generated_at:'2026-12-01T12:00:00Z',summary:{active_incidents:0,branches_affected:0,dvrs_offline:0,cameras_no_signal:0,hdd_errors:0,recording_problems:0},clock_verifications:[failed(1),{...normal(2),state:'unverifiable'}],recording_verifications:[],pending_confirmations:[]};
 const app=initializeAlerts({document:doc,request:async(base,route,options)=>{calls.push({route,method:options.method||'GET'});assert.equal(route,'/incidents/overview');return data;},setTimer:()=>1,clearTimer:()=>{}});
 try{
  app.setContext({base:'https://backend.example',token:'fake-read-session',authorized:true});await until(()=>find('alerts-summary').dataset.stale==='false');
  const before=calls.length;find('clock-attention-state').value='unverifiable';find('clock-attention-state').dispatchEvent(new dom.window.Event('change'));assert.equal(calls.length,before);
  await app.load();assert.equal(attention(doc).length,1);assert.equal(find('alerts-count-active').textContent,'0');assert(calls.every(c=>c.method==='GET'));assert.equal(calls.length,2);
 }finally{app.destroy();dom.window.close();}
});

test('resolved clock incidents retain recovery events and history filters do not filter clock observations',async()=>{
 const {dom,doc,find}=make(),calls=[];
 const resolved={id:'202',device_id:'5',branch_number:1,device_name:'DVR 01',device_type:'dvr',lifecycle_status:'active',problem_type:'clock',origin:'automatic',severity:'critical',status:'resolved',tracking_state:'recovered',title:'Hora incorrecta del DVR',description:'Recuperación confirmada',first_detected_at:'2026-12-01T10:00:00Z',last_detected_at:'2026-12-01T10:05:00Z',opened_at:'2026-12-01T10:05:00Z',resolved_at:'2026-12-01T10:15:00Z'};
 const request=async(base,route,options)=>{
  calls.push({route,method:options.method||'GET'});const url=new URL(route,'https://backend.example');
  if(url.pathname==='/incidents/202/events')return {incident:resolved,total:2,events:[{event_type:'recovered',actor:'automatic',previous_status:'open',status:'resolved',created_at:resolved.resolved_at},{event_type:'opened',actor:'automatic',status:'open',created_at:resolved.opened_at}]};
  assert.equal(url.pathname,'/incidents');const include=url.searchParams.get('status')==='resolved';return {incidents:include?[resolved]:[],total:include?1:0};
 };
 const app=initializeIncidents({document:doc,request,setTimer:()=>1,clearTimer:()=>{}});
 try{
  updateClockViews(doc,[normal(5)]);app.setContext({base:'https://backend.example',token:'fake-read-session',authorized:true,canWrite:false,branches:[{number:1,name:'Sucursal 01'}]});await until(()=>!find('incidents-refresh').disabled);
  find('incidents-status').value='resolved';find('incidents-type').value='clock';find('incidents-branch').value='1';find('incidents-type').dispatchEvent(new dom.window.Event('change'));await until(()=>!find('incidents-refresh').disabled);
  assert.match(find('incidents-list').textContent,/Resuelta.*Recuperada confirmada/);find('incidents-list').querySelector('button').click();await until(()=>!find('incidents-refresh').disabled);
  assert.match(find('incident-events').textContent,/Recuperación confirmada/);assert.match(find('incident-facts').textContent,/Resolución.*01\/12\/2026 07:15:00/);
  assert(calls.some(c=>c.route.includes('branch_number=1')&&c.route.includes('status=resolved')&&c.route.includes('type=clock')));
  assert.equal(attention(doc).length,0);assert.equal(find('clock-monitor-list').children.length,1);assert(calls.every(c=>c.method==='GET'));assert.equal(find('incident-save').disabled,true);
 }finally{app.destroy();dom.window.close();}
});

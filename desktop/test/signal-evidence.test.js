import test from 'node:test';import assert from 'node:assert/strict';import {readFile} from 'node:fs/promises';import {JSDOM} from 'jsdom';
import {classifySignalIncident,createSignalEvidenceReader} from '../../frontend/js/signal-evidence.js';
import {initializeSignalWorkspace} from '../../frontend/js/signal-workspace.js';
import {initializeIncidents} from '../../frontend/js/incidents-app.js';
const html=await readFile(new URL('../../frontend/index.html',import.meta.url),'utf8'),at='2026-11-27T11:37:24Z';
const row=(id=1,extra={})=>({id,device_id:1,channel_id:id,channel_number:id,branch_number:7,origin:'automatic',status:'open',problem_type:'signal',device_type:'dvr',device_name:'DVR',lifecycle_status:'active',severity:'critical',opened_at:'2026-11-20T12:00:00Z',last_detected_at:at,...extra});
const channel=(id,state='no_video',extra={})=>({id,number:id,signal:{state,source:'automatic',reason:'signal_evidence',observed_at:at,check_id:101,...extra}});
const data=(id=1,cameras=[channel(1)])=>({read_only:true,network_requests:0,device:{id},generated_at:at,diagnostic:{observation:{id:101}},camera_monitoring:{signal_interval_seconds:300},cameras});
const entry=(value=data())=>({active:true,data:value,receivedAt:0});
const bulk=ids=>({read_only:true,network_requests:0,total:1,branches:[{number:7,devices:ids.map(id=>({id,lifecycle_status:'active',observation:{check_id:101,checked_at:at,configuration_matches:true,source:'automatic'},monitoring:{enabled:true,effective:true,interval_seconds:300,method:'isapi'}}))}]});

test('fresh automatic explicit loss is confirmed; PAL, Lite and unknown never imply signal or recovery',()=>{
 assert.equal(classifySignalIncident(row(),entry(),{now:()=>0}).group,'confirmed');
 for(const res of ['PAL','960*1080(1080PLite)P30']){const e=entry(data(1,[channel(1,'unverified',{reason:'signal_not_reported',legacy_metadata:{res_desc:res,video_input_enabled:true}})]));assert.equal(classifySignalIncident(row(),e,{now:()=>0}).group,'pending');}
});
test('positive evidence retains open incident pending recovery; no input mutation',()=>{
 const r=Object.freeze(row()),e=entry(data(1,[channel(1,'signal_present')]));assert.match(classifySignalIncident(r,e,{now:()=>0}).reason,/recuperación pendiente/);assert.equal(r.status,'open');
});
test('stale evidence ages monotonically; wrong device/channel, manual, disabled and failed attempts cannot confirm',()=>{
 const e=entry();assert.equal(classifySignalIncident(row(),e,{now:()=>631000}).group,'pending');
 assert.equal(classifySignalIncident(row(2),e,{now:()=>0}).group,'pending');assert.equal(classifySignalIncident(row(1,{device_id:2}),e,{now:()=>0}).group,'pending');
 for(const variant of [{...e,active:false},{...e,jobFailed:true},entry(data(1,[channel(1,'no_video',{source:'manual'})])),entry(data(1,[channel(1,'no_video',{reason:'configuration_changed'})])),entry(data(1,[channel(1,'unverified',{observed_at:null,reason:'incomplete'})]))])assert.equal(classifySignalIncident(row(),variant,{now:()=>0}).group,'pending');
});
test('audit snapshot classifies all 29 original incidents as 18 confirmed / 11 pending without deduplication loss',async()=>{
 const audit=JSON.parse(await readFile(new URL('../../deployment/linux/camera-signal-audit-20261127/EVIDENCIA.json',import.meta.url),'utf8'));let confirmed=0,pending=0;
 for(const i of audit.incidents){const c=audit.checks.filter(x=>x.device_id===i.device_id).sort((a,b)=>b.id-a.id)[0],ch=c.details.channels.find(x=>x.number===i.channel_number),valid=c.details.device.state==='normal'&&c.details.device.authenticated===true&&!c.details.channels_category;
  const s={state:valid?(ch.state==='no_video'?'no_video':['normal','signal_present'].includes(ch.state)?'signal_present':'unverified'):'unverified',reason:valid&&['no_video','normal','signal_present'].includes(ch.state)?'signal_evidence':c.details.channels_category||'signal_not_reported',observed_at:c.finished_at,source:'automatic',legacy_metadata:ch.legacy_metadata};
  const e={active:true,receivedAt:0,data:{...data(i.device_id,[{id:i.channel_id,number:i.channel_number,signal:s}]),generated_at:audit.scope.at,camera_monitoring:{signal_interval_seconds:i.interval_seconds}}};
  if(classifySignalIncident(i,e,{now:()=>0}).group==='confirmed')confirmed++;else pending++;
 }
 assert.equal(confirmed,18);assert.equal(pending,11);assert.equal(audit.incidents.length,29);assert.ok(audit.incidents.every(i=>i.status==='open'));
});
test('stored evidence reader deduplicates devices, limits concurrency to two and avoids rereading unchanged parents',async()=>{
 const app=createSignalEvidenceReader({now:()=>0}),rows=[row(),row(2),row(3,{device_id:2}),row(4,{device_id:3})];let running=0,peak=0,deep=0;const inventory=bulk([1,2,3]);
 const call=async p=>{if(p.startsWith('/inventory/'))return inventory;running++;peak=Math.max(peak,running);deep++;await new Promise(r=>setTimeout(r,5));running--;return data(Number(p.split('/')[2]));};
 await app.read(call,rows);assert.equal(deep,3);assert.equal(peak,2);await app.read(call,rows);assert.equal(deep,3);
 inventory.branches[0].devices[0].observation.checked_at='2026-11-27T11:37:25Z';await app.read(call,rows);assert.equal(deep,4);
 inventory.branches[0].devices[0].observation.configuration_matches=false;await app.read(call,rows);assert.equal(deep,5);
 app.clear();await app.read(call,rows);assert.equal(deep,8);
});
test('reader rejects network-producing contracts, wrong identities, partial inventory and interrupted generations',async()=>{
 for(const invalid of [{...data(),network_requests:1},{...data(),device:{id:2}},{...data(),cameras:[channel(1),channel(1)]}]){const app=createSignalEvidenceReader();await assert.rejects(app.read(async p=>p.startsWith('/inventory/')?bulk([1]):invalid,[row()]));}
 await assert.rejects(createSignalEvidenceReader().read(async()=>({...bulk([1]),total:2}),[row()]));
 assert.equal(await createSignalEvidenceReader().read(async()=>bulk([1]),[row()],()=>false),null);
});
test('Dev workspace counters/filters preserve original incidents and navigate to correct DVR/channel',()=>{
 const dom=new JSDOM(html),document=dom.window.document,opened=[],app=initializeSignalWorkspace({document,onDevice:r=>opened.push(r),now:()=>0});
 try{app.setContext({authorized:true,branches:[{number:7,name:'Sucursal 07'}]});const rows=[row(),row(2)],model={known:true,stale:false,entries:new Map([['1',entry(data(1,[channel(1),channel(2,'unverified',{reason:'signal_not_reported',legacy_metadata:{res_desc:'PAL'}})]))]])};
  app.render([...rows,rows[0]],model);assert.equal(document.getElementById('signal-confirmed-count').textContent,'1');assert.equal(document.getElementById('signal-pending-count').textContent,'1');assert.equal(document.querySelectorAll('[data-alert-incident]').length,2);
  assert.equal(document.querySelector('[data-signal-filter="confirmed"] span').textContent,'Pérdida de señal confirmada');assert.equal(document.querySelector('[data-signal-filter="pending"] span').textContent,'Incidencia abierta · Verificación pendiente');
  document.querySelector('[data-signal-filter="pending"]').click();assert.equal(document.querySelectorAll('[data-alert-incident]').length,1);assert.match(document.getElementById('alerts-active-list').textContent,/PAL.*Canal 02/s);document.querySelector('[data-alert-device]').click();assert.equal(opened[0].channel_id,2);assert.equal(opened[0].device_id,1);
  app.render(rows,model);assert.equal(document.getElementById('alerts-filter-evidence').value,'pending');app.stale();assert.equal(document.getElementById('signal-confirmed-count').textContent,'1');assert.match(document.getElementById('signal-evidence-status').textContent,/desactualizada/);assert.ok(rows.every(r=>r.status==='open'));
 }finally{app.destroy();dom.window.close();}
});
test('missing evidence shows unknown counts, and r5 production uses the same evidence presentation',()=>{
 const dom=new JSDOM(html),document=dom.window.document,app=initializeSignalWorkspace({document});app.setContext({authorized:true});app.render([row()]);assert.equal(document.getElementById('signal-confirmed-count').textContent,'—');assert.equal(document.getElementById('signal-pending-count').textContent,'—');app.destroy();dom.window.close();
 const prod=new JSDOM(html),old=initializeIncidents({document:prod.window.document,request:async()=>({incidents:[],total:0})});assert.equal(prod.window.document.getElementById('alerts-active-workspace').classList.contains('signal-evidence-enabled'),true);assert.equal(prod.window.document.querySelector('#alerts-active-workspace h3').textContent,'Incidencias abiertas');old.destroy();prod.window.close();
});

test('Dev open incidents title and shown/total camera count follow all filters and refreshed records',()=>{
 const dom=new JSDOM(html),document=dom.window.document,app=initializeSignalWorkspace({document,now:()=>0});
 const text=()=>document.getElementById('alerts-active-count').textContent;
 const change=(id,value)=>{const node=document.getElementById(id);node.value=value;node.dispatchEvent(new dom.window.Event('change'));};
 try{
  app.setContext({authorized:true,branches:[{number:7,name:'Sucursal 07'},{number:8,name:'Sucursal 08'}]});
  const rows=[row(),row(2,{status:'acknowledged'}),row(3,{branch_number:8})],model={known:true,stale:false,entries:new Map([['1',entry(data(1,[channel(1),channel(2,'unverified'),channel(3)]))]])};
  app.render([...rows,rows[0]],model);app.selectCategory('signal');
  assert.equal(document.querySelector('#alerts-active-workspace h3').textContent,'Incidencias abiertas');
  assert.equal(text(),'3 mostradas de 3 incidencias de cámaras abiertas');
  change('alerts-filter-evidence','confirmed');assert.equal(text(),'2 mostradas de 3 incidencias de cámaras abiertas');
  change('alerts-filter-branch','7');assert.equal(text(),'1 mostradas de 3 incidencias de cámaras abiertas');
  change('alerts-filter-evidence','pending');assert.equal(text(),'1 mostradas de 3 incidencias de cámaras abiertas');
  change('alerts-filter-state','open');assert.equal(text(),'0 mostradas de 3 incidencias de cámaras abiertas');
  app.render([rows[0],rows[2]],model);assert.equal(text(),'0 mostradas de 2 incidencias de cámaras abiertas');
  app.stale();assert.equal(text(),'0 mostradas de 2 incidencias de cámaras abiertas');
  change('alerts-filter-evidence','');assert.equal(text(),'1 mostradas de 2 incidencias de cámaras abiertas');
  assert.ok(rows.every(r=>['open','acknowledged'].includes(r.status)));
 }finally{app.destroy();dom.window.close();}
});

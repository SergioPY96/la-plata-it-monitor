import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import {JSDOM} from 'jsdom';
import {initializeIncidents} from '../../frontend/js/incidents-app.js';
import {compareHistoryRows} from '../../frontend/js/category-history.js';
const html=fs.readFileSync(new URL('../../frontend/index.html',import.meta.url),'utf8');
const at='2026-12-03T12:00:00Z';
const records=['signal','clock','timezone','hdd','recording','connection','manual'].flatMap((problem_type,i)=>['open','resolved'].map((status,j)=>Object.freeze({id:String(i*2+j+1),device_id:'1',device_type:'dvr',branch_number:1,channel_id:problem_type==='signal'?'1':null,channel_number:problem_type==='signal'?1:null,device_name:'Simulado',origin:problem_type==='manual'?'manual':'automatic',problem_type,status,title:problem_type,first_detected_at:at,opened_at:at,last_detected_at:at,resolved_at:status==='resolved'?at:null,severity:'critical',priority:70,lifecycle_status:'active',tracking_state:status==='resolved'?'recovered':'new'})));
const until=async fn=>{for(let i=0;i<150;i++){if(fn())return;await new Promise(r=>setTimeout(r,5));}assert.fail('History UI timeout');};
function setup(){
 const dom=new JSDOM(html,{pretendToBeVisual:true}),document=dom.window.document,calls=[];let waitType,release;
 const request=async(_base,route,options)=>{
  calls.push({route,method:options.method||'GET'});assert.equal(options.method,undefined);
  if(route.startsWith('/inventory/'))return {read_only:true,network_requests:0,total:1,branches:[{number:1,devices:[{id:'1',lifecycle_status:'active',observation:{check_id:'1'},monitoring:{effective:false}}]}]};
  if(route==='/devices/1/diagnostic-overview')return {read_only:true,network_requests:0,device:{id:'1'},generated_at:at,cameras:[]};
  const event=route.match(/^\/incidents\/(\d+)\/events/);if(event){const incident=records.find(r=>r.id===event[1]);return {incident,events:[{event_type:'opened',actor:'automatic',status:'open',created_at:at},{event_type:'recovered',actor:'automatic',previous_status:'open',status:'resolved',created_at:at}],total:2};}
  const q=new URLSearchParams(route.split('?')[1]);if(waitType&&q.get('type')===waitType){waitType=null;await new Promise(resolve=>release=resolve);}
  let rows=records.filter(r=>(!q.get('type')||r.problem_type===q.get('type'))&&(!q.get('origin')||r.origin===q.get('origin'))&&(!q.get('status')||(q.get('status')==='active'?r.status!=='resolved':r.status===q.get('status'))));
  rows=[...rows].sort(compareHistoryRows);const offset=Number(q.get('offset')||0),limit=Number(q.get('limit')||50);return {incidents:rows.slice(offset,offset+limit),total:rows.length};
 };
 const app=initializeIncidents({document,request,presentationClarity:true,setTimer:()=>1,clearTimer(){}}),find=id=>document.getElementById(id);
 app.setContext({base:'https://fixture.invalid',authorized:true,canWrite:false,token:'fictitious',branches:[{number:1,name:'Simulada'}]});app.open();
 return {dom,document,app,find,calls,hold:type=>waitType=type,release:()=>release(),hasHeld:()=>!!release,settle:()=>until(()=>find('incidents').getAttribute('aria-busy')==='false'),change(id,value){find(id).value=value;find(id).dispatchEvent(new dom.window.Event('change'));},close(){app.destroy();dom.window.close();}};
}
const visibleIds=f=>[...f.find('incidents-list').querySelectorAll('[data-incident-id]')].map(n=>n.dataset.incidentId).sort((a,b)=>Number(a)-Number(b));
test('history follows categories, unions both subtypes, and keeps recoveries/events centralized',async()=>{
 const f=setup();try{await f.settle();f.find('incidents-history-browser').open=true;await until(()=>f.find('incidents-status').value==='resolved');await f.settle();
  for(const [category,ids]of [['signal',['2']],['time',['4','6']],['storage',['8','10']],['offline',['12']],['',['2','4','6','8','10','12','14']]]){
   f.change('alerts-filter-category',category);await f.settle();assert.deepEqual(visibleIds(f),ids);assert.equal(f.find('incidents-status').value,'resolved');
  }
  f.change('alerts-filter-category','signal');await f.settle();f.find('incidents-list').querySelector('[data-incident-id="2"]').click();await f.settle();assert.match(f.find('incident-events').textContent,/Apertura confirmada/);assert.match(f.find('incident-events').textContent,/Recuperación confirmada/);
  f.change('alerts-filter-category','storage');await f.settle();assert.equal(f.find('incident-detail').hidden,true);assert.ok(records.every(r=>r.status===(Number(r.id)%2===0?'resolved':'open')));assert.ok(f.calls.every(c=>c.method==='GET'));
 }finally{f.close();}
});
test('history filters persist across category changes and compatible subtype selection is restored per category',async()=>{
 const f=setup();try{await f.settle();f.find('incidents-history-browser').open=true;await until(()=>f.find('incidents-status').value==='resolved');await f.settle();f.change('incidents-branch','1');await f.settle();f.change('incidents-origin','automatic');await f.settle();
  f.change('alerts-filter-category','time');await f.settle();f.change('incidents-type','clock');await f.settle();assert.deepEqual(visibleIds(f),['4']);
  f.change('alerts-filter-category','storage');await f.settle();assert.equal(f.find('incidents-type').value,'');assert.deepEqual(visibleIds(f),['8','10']);assert.equal(f.find('incidents-branch').value,'1');assert.equal(f.find('incidents-origin').value,'automatic');assert.equal(f.find('incidents-status').value,'resolved');
  f.change('alerts-filter-category','time');await f.settle();assert.equal(f.find('incidents-type').value,'clock');assert.deepEqual(visibleIds(f),['4']);
 }finally{f.close();}
});
test('late history response from a previous category is ignored and latest category reloads automatically',async()=>{
 const f=setup();try{await f.settle();f.find('incidents-history-browser').open=true;await until(()=>f.find('incidents-status').value==='resolved');await f.settle();f.hold('clock');f.change('alerts-filter-category','time');await until(f.hasHeld);f.change('alerts-filter-category','storage');assert.equal(f.find('incidents-table').hidden,true);f.release();await until(()=>f.find('incidents').getAttribute('aria-busy')==='false'&&f.find('incident-history-scope').textContent.includes('HDD')&&visibleIds(f).length===2).catch(e=>{throw Error(e.message+' '+JSON.stringify({busy:f.find('incidents').getAttribute('aria-busy'),scope:f.find('incident-history-scope').textContent,message:f.find('incidents-message').textContent,ids:visibleIds(f),calls:f.calls.slice(-8)}));});assert.deepEqual(visibleIds(f),['8','10']);assert.equal(f.find('alerts-filter-category').value,'storage');
 }finally{f.close();}
});
test('explicit incident navigation switches to its category and keeps the original event history accessible',async()=>{
 const f=setup();try{await f.settle();f.change('alerts-filter-category','time');await f.settle();f.app.open({incident_id:'2'});await f.settle();assert.equal(f.find('alerts-filter-category').value,'signal');assert.equal(f.find('incident-detail').hidden,false);assert.match(f.find('incident-events').textContent,/Recuperación confirmada/);assert.doesNotMatch(f.find('incidents-message').textContent,/Consultando/);assert.ok(f.calls.every(c=>c.method==='GET'));}finally{f.close();}
});

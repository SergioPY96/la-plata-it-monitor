import test from 'node:test';import assert from 'node:assert/strict';import {readFile} from 'node:fs/promises';import {JSDOM} from 'jsdom';
import {incidentProblemLabel} from '../../frontend/js/incidents-app.js';import {initializeAlerts} from '../../frontend/js/alerts-app.js';
test('only a confirmed automatic DVR connection incident is displayed as offline; history and other devices remain distinct',()=>{
 const incident={problem_type:'connection',device_type:'dvr',origin:'automatic',status:'open'};assert.equal(incidentProblemLabel(incident),'DVR fuera de línea');assert.equal(incidentProblemLabel({...incident,status:'resolved'}),'Incidencia de conexión resuelta');assert.notEqual(incidentProblemLabel({...incident,device_type:'computer'}),'DVR fuera de línea');assert.notEqual(incidentProblemLabel({...incident,origin:'manual'}),'DVR fuera de línea');
});
test('home shows confirmed offline and unknown cause; first observation remains pending, without diagnostics or writes',async()=>{
 const dom=new JSDOM(await readFile(new URL('../../frontend/index.html',import.meta.url),'utf8'),{url:'https://client.example'}),calls=[];
 const overview={generated_at:new Date().toISOString(),summary:{active_incidents:1,branches_affected:1,dvrs_offline:1,cameras_no_signal:0,hdd_errors:0,recording_problems:0},clock_verifications:[],recording_verifications:[],pending_confirmations:[{device_id:'8',device_name:'DVR simulado',branch_number:8,ip_address:'203.0.113.8',problem_type:'connection',observed_at:new Date().toISOString()}]};
 const incident={id:'7',device_id:'7',device_name:'DVR 07 simulado',branch_number:7,device_type:'dvr',origin:'automatic',status:'open',problem_type:'connection',lifecycle_status:'active',last_detected_at:new Date().toISOString()};
 const app=initializeAlerts({document:dom.window.document,includeActiveList:true,request:async(_base,path,options)=>{calls.push({path,options});return path.includes('overview')?overview:{incidents:[incident],total:1};},setTimer:()=>1,clearTimer:()=>{}});
 try{app.setContext({authorized:true,base:'https://central.example',token:'fictitious'});for(let n=0;n<100&&!dom.window.document.getElementById('home-incidents-list').textContent.includes('DVR fuera');n++)await new Promise(r=>setTimeout(r,5));
  assert.match(dom.window.document.getElementById('home-incidents-list').textContent,/DVR fuera de línea.*Causa sin determinar/);assert.match(dom.window.document.getElementById('alerts-pending').textContent,/Sin comunicación — pendiente de confirmación/);assert.ok(calls.every(c=>!c.options.method&&c.path.startsWith('/incidents')));
 }finally{app.destroy();dom.window.close();}
});

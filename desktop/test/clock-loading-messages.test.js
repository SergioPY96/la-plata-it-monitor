import test from 'node:test';
import assert from 'node:assert/strict';
import {readFile} from 'node:fs/promises';
import {JSDOM} from 'jsdom';
import {initializeAlerts} from '../../frontend/js/alerts-app.js';
import {InventoryApiError} from '../../frontend/js/inventory-api.js';
const bytes=await readFile(new URL('../../frontend/index.html',import.meta.url));
const html=new TextDecoder('utf-8',{fatal:true}).decode(bytes);
const summary={active_incidents:0,branches_affected:0,dvrs_offline:0,cameras_no_signal:0,hdd_errors:0,recording_problems:0};
const response=clocks=>({generated_at:'2026-12-01T15:00:00Z',summary,clock_verifications:clocks,recording_verifications:[],pending_confirmations:[]});
function setup(){const dom=new JSDOM(html,{pretendToBeVisual:true}),doc=dom.window.document,find=id=>doc.getElementById(id),calls=[];let perform=async()=>response([]);const app=initializeAlerts({document:doc,request:async(base,route,options)=>{calls.push({route,method:options.method||'GET'});return perform();},setTimer:()=>1,clearTimer:()=>{}});const context={base:'https://backend.example',authorized:true,token:'fake-read-session'};return {dom,doc,find,calls,app,context,reply:fn=>perform=fn,close(){app.destroy();dom.window.close();}};}
async function until(fn){for(let i=0;i<100;i++){if(fn())return;await new Promise(r=>setTimeout(r,5));}assert.fail('UI deadline');}

test('HTML is valid UTF-8 and all visible static text is free of damaged accents; the new labels preserve their characters',()=>{
 const ui=setup();try{
  assert.match(ui.find('clock-attention-title').textContent,/Fecha y hora · comprobaciones que requieren atención/);
  assert.match(ui.find('clock-attention').textContent,/están disponibles en Diagnósticos → Fecha y hora/);
  assert.match(ui.find('clock-attention-state').textContent,/Confirmación o recuperación pendiente/);
  const walker=ui.doc.createTreeWalker(ui.doc.body,4);while(walker.nextNode()){const n=walker.currentNode;if(n.parentElement?.closest('script,style'))continue;assert.doesNotMatch(n.textContent,/[\p{L}]\?[\p{L}]|\uFFFD|\u00c3[\u0080-\u00bf]|\u00c2[\u0080-\u00bf]/u);}
 }finally{ui.close();}
});

test('missing reader authorization is information restricted, not absent clock measurements; it issues no protected request',()=>{
 const ui=setup();try{
  ui.app.setContext({...ui.context,authorized:false,authorizationMessage:'La autorización de lectura venció o fue revocada en el servidor.'});
  assert.equal(ui.calls.length,0);assert.match(ui.find('clock-attention-list').textContent,/Información horaria restringida.*venció o fue revocada/);
  assert.match(ui.find('clock-monitor-list').textContent,/Información horaria restringida/);assert.doesNotMatch(ui.find('clock-attention-status').textContent,/0|Sin comprobaciones horarias disponibles/);
 }finally{ui.close();}
});

test('loading and a successful empty array have distinct messages; neither confirms a healthy clock',async()=>{
 const ui=setup();let resolve;ui.reply(()=>new Promise(r=>resolve=r));try{
  ui.app.setContext(ui.context);assert.match(ui.find('clock-attention-list').textContent,/Consultando comprobaciones/);
  resolve(response([]));await until(()=>ui.find('alerts-summary').dataset.stale==='false');
  assert.match(ui.find('clock-attention-list').textContent,/El servidor respondió sin comprobaciones/);assert.match(ui.find('clock-monitor-list').textContent,/No verificable/);
  assert.doesNotMatch(ui.find('clock-attention-status').textContent,/restringida|Sin consulta horaria confirmada/);assert.equal(ui.find('alerts-count-active').textContent,'0');
 }finally{ui.close();}
});

test('reader rejection and TLS errors retain their exact safe category-specific explanation, not an empty-list diagnosis',async()=>{
 for(const [status,message,category]of [[401,'La autorización de lectura venció o fue revocada en el servidor.','reader_revoked_or_expired'],[0,'No se pudo validar el certificado HTTPS del lector.','reader_tls'],[0,'No se pudo conectar al inventario.','network_or_cors_tls']]){
  const ui=setup();try{ui.reply(async()=>{throw new InventoryApiError(status,message,category);});ui.app.setContext(ui.context);await until(()=>ui.find('alerts-nav-count').textContent==='—'&&ui.find('clock-attention-status').textContent.includes(message));
   assert.match(ui.find('clock-attention-status').textContent,status===401?/restringida/:/No se pudieron consultar/);assert.doesNotMatch(ui.find('clock-attention-status').textContent,/El servidor respondió sin/);assert.equal(ui.find('alerts-count-active').textContent,'—');
  }finally{ui.close();}
 }
});

test('missing or malformed clock fields do not silently become empty data; fresh clock data recovers without a restart',async()=>{
 const ui=setup();try{
  ui.reply(async()=>{const data=response([]);delete data.clock_verifications;return data;});ui.app.setContext(ui.context);await until(()=>ui.find('alerts-summary').dataset.stale==='false');
  assert.match(ui.find('clock-attention-status').textContent,/No se pudo interpretar.*lista válida/);
  ui.reply(async()=>response('invalid'));await ui.app.load();assert.match(ui.find('clock-attention-status').textContent,/No se pudo interpretar/);
  ui.reply(async()=>response([{device_id:'5',branch_number:1,device_name:'DVR simulado',state:'verified',confirmed_level:'normal',observed_level:'normal',label:'Dentro del umbral',difference_seconds:0}]));await ui.app.load();
  assert.equal(ui.find('clock-monitor-list').querySelectorAll('[data-clock-device]').length,1);assert.match(ui.find('clock-attention-list').textContent,/Sin observaciones horarias que requieran atención/);assert.equal(ui.find('clock-attention').dataset.stale,'false');assert(ui.calls.every(c=>c.method==='GET'&&c.route==='/incidents/overview'));
 }finally{ui.close();}
});

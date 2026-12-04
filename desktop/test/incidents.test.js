import {savedSignalEvidence} from './fixtures/saved-signal-evidence.js';
import test from 'node:test';
import assert from 'node:assert/strict';
import {readFile} from 'node:fs/promises';
import {JSDOM} from 'jsdom';
import {initializeIncidents} from '../../frontend/js/incidents-app.js';
import {InventoryApiError} from '../../frontend/js/inventory-api.js';
const html=await readFile(new URL('../../frontend/index.html',import.meta.url),'utf8');
const sample={id:'8',branch_number:26,device_id:'2',device_name:'DVR simulado',lifecycle_status:'active',channel_number:8,problem_type:'signal',origin:'automatic',status:'open',title:'Cámara sin señal',opened_at:'2026-10-28T12:00:00Z',last_detected_at:'2026-10-28T12:00:00Z',first_detected_at:'2026-10-28T11:45:00Z'};
async function until(fn){for(let n=0;n<100;n++){if(fn())return;await new Promise(r=>setTimeout(r,5));}assert.fail('UI timeout');}
function setup({fail=false,empty=false,defer=false,confirm=true,authorized=true}={}){
 const dom=new JSDOM(html,{url:'https://client.example'}),calls=[],incident={...sample},events=[{event_type:'opened',actor:'automatic',status:'open',created_at:sample.opened_at}];let resolve;
 const request=async(base,route,options)=>{calls.push({base,route,...options});if(fail)throw new InventoryApiError(503,'Incidencias no disponibles.');if(defer)return new Promise(r=>resolve=r);if(options.method==='PATCH'){incident.status=options.body.status;events.unshift({event_type:'status_changed',actor:'administrator',status:incident.status,note:options.body.note,created_at:sample.opened_at});return {incident};}const evidence=savedSignalEvidence(route,[incident]);if(evidence)return evidence;if(route.includes('/events'))return {incident:{...incident},events,total:events.length};return {incidents:empty?[]:[{...incident}],total:empty?0:1};};
 const app=initializeIncidents({document:dom.window.document,request,confirm:()=>confirm}),context={base:'https://backend.example',token:'admin-memory-only',authorized,branches:[{number:26,name:'Ficticia'}]};app.setContext(context);const find=id=>dom.window.document.getElementById(id);
 return {dom,calls,app,context,find,resolve:()=>resolve,close(){app.destroy();dom.window.close();}};
}
test('pestaña incidencias sin autorización no consulta ni activa monitoreo',()=>{
 const ui=setup({authorized:false});try{assert.equal(ui.calls.length,0);ui.find('incidents-tab').click();assert.equal(ui.calls.length,0);assert.match(ui.find('incidents-message').textContent,/Autorice/);assert.equal(ui.find('incident-save').disabled,true);}finally{ui.close();}
});
test('lista, filtros, detalle e historial muestran canal, origen y fechas Paraguay',async()=>{
 const ui=setup();try{
  ui.find('incidents-tab').click();await until(()=>!ui.find('incidents-refresh').disabled);assert.equal(ui.find('devices').hidden,true);assert.match(ui.find('incidents-list').textContent,/26.*DVR simulado.*Canal 08.*Cámara sin señal.*Automática.*Abierta.*28\/10\/2026 09:00:00/);
  ui.find('incidents-status').value='acknowledged';ui.find('incidents-status').dispatchEvent(new ui.dom.window.Event('change'));await until(()=>!ui.find('incidents-refresh').disabled);assert.ok(ui.calls.some(call=>/status=acknowledged/.test(call.route)));
  ui.find('incidents-list').querySelector('button').click();await until(()=>!ui.find('incidents-refresh').disabled);assert.match(ui.find('incident-facts').textContent,/Primera detección.*08:45:00/);assert.match(ui.find('incident-events').textContent,/Apertura confirmada/);
  ui.find('incident-state').value='acknowledged';ui.find('incident-note').value='<img src=x onerror=alert(1)>';ui.find('incident-state-form').dispatchEvent(new ui.dom.window.Event('submit',{cancelable:true}));await until(()=>!ui.find('incidents-refresh').disabled);const patch=ui.calls.find(c=>c.method==='PATCH');assert.equal(patch.body.confirm,'UPDATE_INCIDENT_STATE');assert.equal(patch.body.status,'acknowledged');assert.match(ui.find('incident-events').textContent,/Cambio administrativo/);assert.equal(ui.find('incident-events').querySelector('img'),null);assert.equal(ui.dom.window.localStorage.length,0);assert.equal(ui.dom.window.sessionStorage.length,0);
 }finally{ui.close();}
});
test('vacío, error y cancelación se presentan sin modificar ni activar equipos',async()=>{
 for(const options of [{empty:true},{fail:true},{confirm:false}]){
  const ui=setup(options);try{ui.find('incidents-tab').click();await until(()=>!ui.find('incidents-refresh').disabled);if(options.empty)assert.match(ui.find('incidents-message').textContent,/No hay incidencias/);if(options.fail)assert.equal(ui.find('incidents-message').dataset.error,'true');if(options.confirm===false){ui.find('incidents-list').querySelector('button').click();await until(()=>!ui.find('incidents-refresh').disabled);ui.find('incident-state-form').dispatchEvent(new ui.dom.window.Event('submit',{cancelable:true}));assert.ok(ui.calls.every(c=>!c.method));}}finally{ui.close();}
 }
});
test('respuesta tardía tras cerrar autorización no restaura datos; historial resuelto es terminal',async()=>{
 const ui=setup({defer:true});try{ui.find('incidents-tab').click();assert.equal(ui.calls.length,1);ui.app.setContext({...ui.context,authorized:false,token:''});assert.equal(ui.calls[0].signal.aborted,true);ui.resolve()({incidents:[sample],total:1});await new Promise(r=>setTimeout(r,10));assert.equal(ui.find('incidents-list').children.length,0);assert.equal(ui.find('incident-save').disabled,true);}finally{ui.close();}
});

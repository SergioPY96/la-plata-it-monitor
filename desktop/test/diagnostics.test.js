import test from 'node:test';
import assert from 'node:assert/strict';
import { readFile } from 'node:fs/promises';
import { JSDOM } from 'jsdom';
import { initializeDiagnostics,resultAge,summarizeSignals } from '../../frontend/js/diagnostics-app.js';
import { InventoryApiError } from '../../frontend/js/inventory-api.js';
const html=await readFile(new URL('../../frontend/index.html',import.meta.url),'utf8');
const finished='2020-01-01T12:00:00Z';
const check={id:'1',started_at:finished,finished_at:finished,latency_ms:42,details:{device:{state:'normal',authenticated:true},storage:{state:'normal',disks:[{id:1,state:'normal',free_space:0}]},channels:[{number:1,state:'normal',record:0},{number:4,state:'no_video',record:1}],category:'normal'}};
async function until(fn){for(let n=0;n<100;n++){if(fn())return;await new Promise(r=>setTimeout(r,5));}assert.fail('UI timeout');}
function setup({defer=false,fail=false,confirm=true}={}){
 const dom=new JSDOM(html,{url:'https://client.example'}),calls=[];let resolve;
 const request=async(base,route,options)=>{calls.push({base,route,...options});if(fail)throw new InventoryApiError(503,'Configuración segura no disponible.');if(route.includes('/checks'))return {checks:[{...check,configuration_matches:false}],total:1};if(defer)return new Promise(r=>{resolve=r;});return {check};};
 const app=initializeDiagnostics({document:dom.window.document,request,confirm:()=>confirm});
 const context={device:{id:'1',device_type:'dvr',ip_address:'172.168.135.8',last_checked_at:finished},base:'https://backend.example',token:'admin-memory',authorized:true};app.setContext(context);
 const find=id=>dom.window.document.getElementById(id);
 return {dom,app,calls,find,context,resolve:()=>resolve,close(){app.destroy();dom.window.close();}};
}
test('diagnóstico no ejecuta consultas al inicializar o elegir equipo y exige autorización/confirmación',()=>{
 for(const confirm of [true,false]){const ui=setup({confirm});try{assert.equal(ui.calls.length,0);ui.app.setContext({...ui.context,authorized:false,token:''});ui.find('diagnostic-run').click();assert.equal(ui.calls.length,0);ui.app.setContext(ui.context);if(!confirm){ui.find('diagnostic-run').click();assert.equal(ui.calls.length,0);}assert.match(ui.find('diagnostic-last').textContent,/Última comprobación/);}finally{ui.close();}}
});
test('Verificar ahora muestra progreso, resultado fechado y estados diferentes sin credenciales DVR',async()=>{
 const ui=setup({defer:true});try{
 ui.find('diagnostic-run').click();assert.equal(ui.find('diagnostic-run').disabled,true);assert.match(ui.find('diagnostic-message').textContent,/en curso/);assert.equal(ui.calls[0].method,'POST');assert.deepEqual(ui.calls[0].body,{confirm:'RUN_MANUAL_ISAPI'});assert.equal(ui.calls[0].timeoutMs,30000);
 ui.resolve()({check});await until(()=>!ui.find('diagnostic-run').disabled);
 assert.equal(ui.find('diagnostic-device-state').textContent,'Normal');assert.equal(ui.find('diagnostic-hdd-state').textContent,'Normal \u00B7 eventos HDD no verificables');assert.match(ui.find('diagnostic-channel-list').textContent,/Sin señal/);assert.match(ui.find('diagnostic-date').textContent,/Resultado de verificación manual/);assert.match(ui.find('diagnostic-date').textContent,/2020/);assert.match(ui.find('diagnostic-message').textContent,/no hay monitoreo en vivo/);assert.equal(ui.dom.window.localStorage.length,0);
 assert.equal(ui.dom.window.document.querySelector('input[name="dvr-password"]'),null);
 }finally{ui.close();}
});
test('historial marca resultado histórico y configuración anterior; no ejecuta diagnósticos',async()=>{
 const ui=setup();try{ui.find('diagnostic-history').click();await until(()=>!ui.find('diagnostic-history').disabled);assert.match(ui.find('diagnostic-date').textContent,/Histórico/);assert.match(ui.find('diagnostic-notes').textContent,/configuración anterior/);assert.equal(ui.calls[0].method,undefined);assert.ok(ui.calls.every(c=>c.route.includes('/checks')));assert.equal(ui.find('diagnostic-history-list').children.length,1);}finally{ui.close();}
});
test('fallo de conexión/configuración permite reintentar y advierte consultar historial',async()=>{
 const ui=setup({fail:true});try{ui.find('diagnostic-run').click();await until(()=>!ui.find('diagnostic-run').disabled);assert.equal(ui.find('diagnostic-message').dataset.error,'true');assert.match(ui.find('diagnostic-message').textContent,/consulte el historial/);assert.equal(ui.find('diagnostic-result').hidden,true);}finally{ui.close();}
});
test('respuesta tardía no aparece en otro equipo ni restaura autorización',async()=>{
 const ui=setup({defer:true});try{ui.find('diagnostic-run').click();ui.app.setContext({...ui.context,device:{...ui.context.device,id:'2'},authorized:false,token:''});assert.equal(ui.calls[0].signal.aborted,true);ui.resolve()({check});await new Promise(r=>setTimeout(r,10));assert.equal(ui.find('diagnostic-result').hidden,true);assert.equal(ui.find('diagnostic-run').disabled,true);assert.equal(ui.find('diagnostic-history').disabled,true);}finally{ui.close();}
});
test('antigüedad controla fechas desconocidas, viejas y posteriores al reloj',()=>{
 assert.equal(resultAge(null),'Sin verificación registrada');assert.equal(resultAge('invalid'),'Sin verificación registrada');assert.equal(resultAge('2020-01-01T00:00:00Z',Date.parse('2020-01-03T00:00:00Z')),'Hace 2 días');assert.match(resultAge('2030-01-01',0),/posterior/);
});

test('resumen cuenta señal nueva y moderna, pérdida y desconocidos sin inferir grabación',()=>{
 assert.deepEqual(summarizeSignals([{state:'signal_present',record:null},{state:'normal',record:0},{state:'no_video',record:1},{state:'unverified'},{state:'no_connection'}]),{total:5,signal_present:2,no_video:1,unverified:2});assert.deepEqual(summarizeSignals(),{total:0,signal_present:0,no_video:0,unverified:0});
});
test('F1 muestra 3 Con señal / 1 Sin señal y Grabación No informado con fecha',async()=>{
 const ui=setup({defer:true});try{ui.find('diagnostic-run').click();ui.resolve()({check:{...check,details:{...check.details,channels_method:'video_inputs',channels:[1,2,3,4].map(number=>({number,state:number===4?'no_video':'signal_present',record:null}))}}});await until(()=>!ui.find('diagnostic-run').disabled);const rows=[...ui.find('diagnostic-channel-list').children];assert.deepEqual(rows.map(row=>row.children[1].textContent),['Con señal','Con señal','Con señal','Sin señal']);assert.ok(rows.every(row=>row.children[2].textContent==='No informado'));assert.match(ui.find('diagnostic-signal-summary').textContent,/Con señal: 3.*Sin señal: 1.*Sin verificar: 0/);assert.match(ui.find('diagnostic-notes').textContent,/Se utilizó un método ISAPI compatible con este modelo de DVR/);assert.doesNotMatch(ui.find('diagnostic-notes').textContent,/firmware antiguo/);assert.match(ui.find('diagnostic-notes').textContent,/no informa grabación/);assert.match(ui.find('diagnostic-date').textContent,/2020/);assert.equal(ui.find('diagnostic-hdd-state').textContent,'Normal \u00B7 eventos HDD no verificables');}finally{ui.close();}
});
test('histórico con señal conserva fecha y etiqueta, sin convertirlo en estado en vivo',async()=>{
 const ui=setup();try{ui.find('diagnostic-history').click();await until(()=>!ui.find('diagnostic-history').disabled);assert.match(ui.find('diagnostic-date').textContent,/Histórico.*2020/);const cells=ui.find('diagnostic-channel-list').firstElementChild.children;assert.equal(cells[1].textContent,'Con señal');assert.equal(cells[2].textContent,'No');assert.match(ui.find('diagnostic-signal-summary').textContent,/Con señal: 1.*Sin señal: 1/);}finally{ui.close();}
});
test('canales sin información o con códigos desconocidos muestran Sin verificar y no grabación',async()=>{
 const ui=setup({defer:true});try{ui.find('diagnostic-run').click();ui.resolve()({check:{...check,details:{...check.details,channels:[{number:1,state:'unverified',record:null},{number:2,state:'unexpected',record:null}]}}});await until(()=>!ui.find('diagnostic-run').disabled);assert.ok([...ui.find('diagnostic-channel-list').children].every(row=>row.children[1].textContent==='Sin verificar'&&row.children[2].textContent==='No informado'));assert.match(ui.find('diagnostic-signal-summary').textContent,/Con señal: 0.*Sin señal: 0.*Sin verificar: 2/);}finally{ui.close();}
});

test('K1 renderiza 16 canales: Canal 08 Sin señal, PAL Sin verificar y grabación No informado',async()=>{
 const ui=setup({defer:true});try{
  ui.find('diagnostic-run').click();const channels=Array.from({length:16},(_,i)=>({number:i+1,state:i===7?'no_video':[4,5,10].includes(i)?'unverified':'signal_present',record:null}));
  ui.resolve()({check:{...check,details:{...check.details,channels_method:'video_inputs',channels}}});await until(()=>!ui.find('diagnostic-run').disabled);
  const rows=[...ui.find('diagnostic-channel-list').children];assert.equal(rows.length,16);assert.deepEqual([...rows[7].children].map(c=>c.textContent),['Canal 08','Sin señal','No informado']);assert.ok(rows.every(row=>row.children[2].textContent==='No informado'));assert.match(ui.find('diagnostic-signal-summary').textContent,/16 canales.*Con señal: 12.*Sin señal: 1.*Sin verificar: 3/);assert.match(ui.find('diagnostic-date').textContent,/2020/);assert.equal(ui.find('diagnostic-hdd-state').textContent,'Normal \u00B7 eventos HDD no verificables');
 }finally{ui.close();}
});
test('evento ISAPI confirma error HDD aunque status sea normal; la interfaz conserva fecha y evidencia',async()=>{
 const ui=setup({defer:true});try{
  ui.find('diagnostic-run').click();ui.resolve()({check:{...check,details:{...check.details,storage:{...check.details.storage,hdd_events:{state:'verified',complete:true,events:[{code:'read_write_error',state:'failure',event_at:'2026-11-10T17:10:00Z',disk_id:'1'}]}}}}});await until(()=>!ui.find('diagnostic-run').disabled);
  assert.equal(ui.find('diagnostic-hdd-state').textContent,'Error confirmado');assert.equal(ui.find('diagnostic-hdd-state').dataset.state,'error');assert.match(ui.find('diagnostic-notes').textContent,/Error de lectura\/escritura/);assert.match(ui.find('diagnostic-notes').textContent,/10\/11\/2026/);assert.match(ui.find('diagnostic-notes').textContent,/no cierra esta incidencia/);
 }finally{ui.close();}
});

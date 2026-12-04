import test from 'node:test';
import assert from 'node:assert/strict';
import {readFile} from 'node:fs/promises';
import {JSDOM} from 'jsdom';
import {initializeMonitoring,monitoringText} from '../../frontend/js/monitoring-app.js';
import {InventoryApiError} from '../../frontend/js/inventory-api.js';
const html=await readFile(new URL('../../frontend/index.html',import.meta.url),'utf8');
const response=()=>({runtime:{active:false},monitoring:{device_id:'1',device_enabled:false,branch_enabled:false,branch_number:35,lifecycle_status:'active',interval_seconds:900,last_checked_at:null,next_due_at:null}});
async function until(fn){for(let n=0;n<100;n++){if(fn())return;await new Promise(r=>setTimeout(r,5));}assert.fail('UI timeout');}
function setup({confirm=true,fail=false,defer=false}={}){
 const dom=new JSDOM(html,{url:'https://client.example'}),calls=[],data=response();let resolve;
 const request=async(base,route,options)=>{calls.push({base,route,...options});if(fail)throw new InventoryApiError(503,'Programador no disponible.');if(defer)return new Promise(r=>resolve=r);if(options.method==='POST')data.runtime.active=options.body.enabled;if(options.method==='PATCH'){if(route.includes('/branches/'))data.monitoring.branch_enabled=options.body.enabled;else{data.monitoring.device_enabled=options.body.enabled;data.monitoring.interval_seconds=options.body.interval_seconds;}}return structuredClone(data);};
 const app=initializeMonitoring({document:dom.window.document,request,confirm:()=>confirm}),context={base:'https://backend.example',device:{id:'1',branch_number:35,device_type:'dvr',lifecycle_status:'active'},token:'only-in-memory',authorized:true};app.setContext(context);const find=id=>dom.window.document.getElementById(id);
 return {dom,calls,data,app,context,find,resolve:()=>resolve,close(){app.destroy();dom.window.close();}};
}
test('monitoreo no activa ni consulta al abrir; requiere autorización para consultar',async()=>{
 const ui=setup();try{assert.equal(ui.calls.length,0);assert.equal(ui.find('monitoring-runtime').disabled,true);ui.app.setContext({...ui.context,authorized:false,token:''});ui.find('monitoring-refresh').click();assert.equal(ui.calls.length,0);assert.equal(ui.find('monitoring-save').disabled,true);assert.match(ui.find('monitoring-message').textContent,/Autorice/);}finally{ui.close();}
});
test('presenta estado, intervalo y fecha en Paraguay sin afirmar estado en vivo',()=>{
 const data=response();assert.match(monitoringText(data),/pausado.*15 min.*Sin verificar/);data.runtime.active=true;assert.match(monitoringText(data),/Sucursal deshabilitada/);data.monitoring.branch_enabled=true;assert.match(monitoringText(data),/Dispositivo deshabilitado/);data.monitoring.device_enabled=true;data.monitoring.last_checked_at='2026-10-26T12:12:37Z';assert.match(monitoringText(data),/Monitoreo habilitado.*26.10.2026 09:12:37/);data.monitoring.lifecycle_status='replaced';assert.match(monitoringText(data),/reemplazado/);
});
test('activación global, sucursal e intervalo del DVR son acciones explícitas independientes',async()=>{
 const ui=setup();try{
  ui.find('monitoring-refresh').click();await until(()=>!ui.find('monitoring-refresh').disabled);assert.equal(ui.calls.length,1);assert.match(ui.find('monitoring-status').textContent,/pausado/);
  ui.find('monitoring-runtime').click();await until(()=>!ui.find('monitoring-refresh').disabled);assert.deepEqual(ui.calls[1].body,{enabled:true,confirm:'ACTIVATE_AUTOMATIC_MONITORING'});
  ui.find('monitoring-branch').click();await until(()=>!ui.find('monitoring-refresh').disabled);assert.deepEqual(ui.calls[3].body,{enabled:true,confirm:'CONFIGURE_MONITORING'});
  ui.find('monitoring-enabled').checked=true;ui.find('monitoring-interval').value='30';ui.find('monitoring-form').dispatchEvent(new ui.dom.window.Event('submit',{cancelable:true}));await until(()=>!ui.find('monitoring-refresh').disabled);assert.deepEqual(ui.calls[5].body,{enabled:true,interval_seconds:1800,check_method:'isapi',confirm:'CONFIGURE_MONITORING'});assert.match(ui.find('monitoring-status').textContent,/habilitado.*30 min/);
  ui.find('monitoring-runtime').click();await until(()=>!ui.find('monitoring-refresh').disabled);assert.deepEqual(ui.calls[7].body,{enabled:false,confirm:'PAUSE_AUTOMATIC_MONITORING'});assert.equal(ui.dom.window.localStorage.length,0);assert.equal(ui.dom.window.sessionStorage.length,0);
 }finally{ui.close();}
});
test('cancelar configuración, error y reemplazo no habilitan monitoreo',async()=>{
 const ui=setup({confirm:false});try{ui.find('monitoring-refresh').click();await until(()=>!ui.find('monitoring-refresh').disabled);const n=ui.calls.length;ui.find('monitoring-runtime').click();ui.find('monitoring-branch').click();ui.find('monitoring-form').dispatchEvent(new ui.dom.window.Event('submit',{cancelable:true}));assert.equal(ui.calls.length,n);ui.app.setContext({...ui.context,device:{...ui.context.device,lifecycle_status:'replaced'}});ui.find('monitoring-refresh').click();await until(()=>!ui.find('monitoring-refresh').disabled);assert.equal(ui.find('monitoring-runtime').disabled,true);assert.equal(ui.find('monitoring-save').disabled,true);}finally{ui.close();}
 const error=setup({fail:true});try{error.find('monitoring-refresh').click();await until(()=>!error.find('monitoring-refresh').disabled);assert.equal(error.find('monitoring-message').dataset.error,'true');assert.equal(error.find('monitoring-runtime').disabled,true);}finally{error.close();}
});
test('respuesta tardía no restaura controles ni resultados de otra sesión',async()=>{
 const ui=setup({defer:true});try{ui.find('monitoring-refresh').click();await until(()=>ui.calls.length===1);ui.app.setContext({...ui.context,device:{...ui.context.device,id:'2'},authorized:false,token:''});assert.equal(ui.calls[0].signal.aborted,true);ui.resolve()(response());await new Promise(r=>setTimeout(r,10));assert.equal(ui.find('monitoring-save').disabled,true);assert.match(ui.find('monitoring-status').textContent,/sin consultar/);}finally{ui.close();}
});

test('persistencia visible: estados deshabilitado/pausado/activo/bloqueado y motivo seguro',async()=>{
 const {runtimeLabel,monitoringEnabled}=await import('../../frontend/js/monitoring-presentation.js');
 assert.match(runtimeLabel({status:'disabled',enabled:false}),/deshabilitado/i);
 assert.match(runtimeLabel({status:'paused',enabled:false}),/pausado/i);
 assert.match(runtimeLabel({status:'active',enabled:true,active:true}),/activo/i);
 for(const reason of ['database_unavailable','credentials_unavailable','security_unavailable']){
  const r={status:'blocked',enabled:true,active:false,reason};assert.match(runtimeLabel(r),/bloqueado/i);assert.equal(monitoringEnabled(r),true);
  assert.match(monitoringText({...response(),runtime:r}),/bloqueado/i);
 }
 assert.doesNotMatch(runtimeLabel({status:'blocked',reason:'PRIVATE_CONNECTION_STRING'}),/PRIVATE/);
 assert.match(html,/Etapa 6\.4/);assert.match(html,/se guardan en PostgreSQL y se recuperan tras reinicios/i);
 assert.doesNotMatch(html,/siempre.*pausado.*reinici|reinici.*siempre.*pausado/i);
});

test('estado bloqueado conserva opción de pausar el consentimiento persistido; desconocido no activa',async()=>{
 const ui=setup();try{
  ui.data.runtime={enabled:true,active:false,status:'blocked',reason:'credentials_unavailable'};
  ui.find('monitoring-refresh').click();await until(()=>!ui.find('monitoring-refresh').disabled);
  assert.match(ui.find('monitoring-runtime').textContent,/Pausar/);assert.match(ui.find('monitoring-status').textContent,/bloqueado/i);
  ui.find('monitoring-runtime').click();await until(()=>!ui.find('monitoring-refresh').disabled);
  assert.deepEqual(ui.calls[1].body,{enabled:false,confirm:'PAUSE_AUTOMATIC_MONITORING'});
  ui.data.runtime={enabled:null,active:false,status:'blocked',reason:'database_unavailable'};
  ui.find('monitoring-refresh').click();await until(()=>!ui.find('monitoring-refresh').disabled);
  assert.equal(ui.find('monitoring-runtime').disabled,true);
  assert.equal(ui.dom.window.localStorage.length,0);
 }finally{ui.close();}
});
test('6516: distingue desactivacion del DVR y concurrencia de esta instancia',()=>{
 const data=response();data.runtime={status:'active',active:true,in_flight_count:2,concurrency_limit:2};data.monitoring.branch_enabled=true;
 assert.match(monitoringText(data),/Equipo: monitoreo desactivado/);assert.match(monitoringText(data),/esta instancia: 2 \/ 2/);
});
test('6527: ICMP se configura explicitamente y el texto no infiere diagnosticos profundos',async()=>{const ui=setup();try{ui.find('monitoring-refresh').click();await until(()=>!ui.find('monitoring-refresh').disabled);ui.find('monitoring-method').value='icmp_echo';ui.find('monitoring-enabled').checked=true;ui.find('monitoring-form').dispatchEvent(new ui.dom.window.Event('submit',{cancelable:true}));await until(()=>!ui.find('monitoring-refresh').disabled);assert.equal(ui.calls[1].body.check_method,'icmp_echo');const d=response();d.monitoring.check_method='icmp_echo';assert.match(monitoringText(d),/Respuesta ICMP.*sin servicios/);assert.equal(ui.dom.window.localStorage.length,0);}finally{ui.close();}});

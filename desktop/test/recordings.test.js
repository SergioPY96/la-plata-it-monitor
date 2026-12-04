import {recordingTechnicalReport} from '../../frontend/js/recordings-report.js';
import test from 'node:test';
import assert from 'node:assert/strict';
import {readFile} from 'node:fs/promises';
import {JSDOM} from 'jsdom';
import {initializeRecordings} from '../../frontend/js/recordings-app.js';
import {InventoryApiError} from '../../frontend/js/inventory-api.js';
const html=await readFile(new URL('../../frontend/index.html',import.meta.url),'utf8');
const check={id:'54',started_at:'2026-10-26T03:05:00Z',finished_at:'2026-10-26T03:05:01Z',details:{kind:'recordings',category:'normal',scope:'main_stream',window:{start:'2026-10-26T02:50:00Z',end:'2026-10-26T03:05:00Z',local_start:'2026-10-25T23:50:00-03:00',local_end:'2026-10-26T00:05:00-03:00',time_zone:'CST+03:00:00',clock_difference_seconds:0},channels:Array.from({length:16},(_,i)=>({number:i+1,track_id:(i+1)*100+1,state:i===7?'not_found':i===11?'unverified':'found',...(i===11?{category:'unsupported'}:{})}))}};
async function until(fn){for(let i=0;i<150;i++){if(fn())return;await new Promise(r=>setTimeout(r,5));}assert.fail('UI timeout');}
function setup({defer=false,confirm=true,fail=false,empty=false}={}){
 const dom=new JSDOM(html,{url:'https://client.example'}),find=id=>dom.window.document.getElementById(id),calls=[];let resolve;
 const request=async(base,route,options)=>{calls.push({base,route,...options});if(fail)throw new InventoryApiError(409,'Ya hay verificaciones en curso.');if(defer)return new Promise(r=>resolve=r);return route.includes('recording-checks')?{checks:empty?[]:[{...check,configuration_matches:false}],total:empty?0:21}:{check};};
 const app=initializeRecordings({document:dom.window.document,request,confirm:()=>confirm}),context={device:{id:'26',device_type:'dvr',ip_address:'172.168.126.8',port:80,protocol:'http'},base:'https://central.example',token:'admin-in-memory',authorized:true};app.setContext(context);
 return {dom,find,calls,app,context,resolve:()=>resolve,close(){app.destroy();dom.window.close();}};
}
test('grabaciones no consulta al abrir detalle; exige administrador y confirmación independiente',()=>{
 for(const confirm of [false,true]){const ui=setup({confirm});try{assert.equal(ui.calls.length,0);ui.app.setContext({...ui.context,authorized:false});ui.find('recordings-run').click();assert.equal(ui.calls.length,0);ui.app.setContext(ui.context);if(!confirm){ui.find('recordings-run').click();assert.equal(ui.calls.length,0);}assert.equal(ui.find('recordings-panel').hidden,false);}finally{ui.close();}}
});
test('búsqueda muestra progreso, 16 tracks y estados separados, fecha e intervalo DVR sin inferir señal',async()=>{
 const ui=setup({defer:true});try{
  ui.find('recordings-run').click();assert.equal(ui.find('recordings-run').disabled,true);assert.match(ui.find('recordings-message').textContent,/Verificando grabaciones/);assert.equal(ui.calls[0].route,'/devices/26/recordings');assert.deepEqual(ui.calls[0].body,{confirm:'RUN_MANUAL_RECORDINGS',period:'15m'});assert.equal(ui.calls[0].timeoutMs,75000);
  ui.resolve()({check});await until(()=>!ui.find('recordings-run').disabled);const rows=[...ui.find('recordings-channel-list').children];assert.equal(rows.length,16);assert.equal(rows[15].children[1].textContent,'1601');assert.equal(rows[7].children[2].textContent,'Sin grabaciones encontradas');assert.equal(rows[11].children[2].textContent,'Verificación fallida');assert.equal(rows[0].children[2].textContent,'Grabación encontrada');assert.match(ui.find('recordings-summary').textContent,/Sin grabaciones encontradas: 1.*Sin verificar: 1.*sin última confirmada: 14/);assert.match(ui.find('recordings-window').textContent,/25\/10\/2026 23:50:00.*26\/10\/2026 00:05:00/);assert.match(ui.find('recordings-date').textContent,/Verificación manual/);assert.equal(ui.find('diagnostic-result').hidden,true);assert.equal(ui.dom.window.localStorage.length,0);assert.ok(ui.calls.every(c=>c.base==='https://central.example'));
 }finally{ui.close();}
});
test('historial de grabaciones se consulta por GET separado, con fecha, configuración previa y paginación',async()=>{
 const ui=setup();try{ui.find('recordings-history').click();await until(()=>!ui.find('recordings-history').disabled);assert.match(ui.find('recordings-date').textContent,/Histórico/);assert.match(ui.find('recordings-notes').textContent,/configuración anterior/);assert.equal(ui.calls[0].method,undefined);assert.equal(ui.calls[0].route,'/devices/26/recording-checks?limit=20&offset=0');assert.equal(ui.find('recordings-older').disabled,false);ui.find('recordings-older').click();await until(()=>ui.calls.length===2&&!ui.find('recordings-history').disabled);assert.match(ui.calls[1].route,/offset=20/);}finally{ui.close();}
});
test('historial vacío y fallo de comunicación no inventan grabaciones ni modifican diagnósticos anteriores',async()=>{
 for(const options of [{empty:true},{fail:true}]){const ui=setup(options);try{ui.find('recordings-history').click();await until(()=>!ui.find('recordings-history').disabled);assert.equal(ui.find('recordings-result').hidden,true);assert.match(ui.find('recordings-message').textContent,options.fail?/historial antes de reintentar/:/No hay verificaciones/);if(options.fail)assert.equal(ui.find('recordings-message').dataset.error,'true');}finally{ui.close();}}
});
test('cambio de DVR, servidor o autorización descarta respuestas tardías y aborta cliente',async()=>{
 const ui=setup({defer:true});try{ui.find('recordings-run').click();ui.app.setContext({...ui.context,base:'https://other.example',device:{...ui.context.device,id:'65'},authorized:false,token:''});assert.equal(ui.calls[0].signal.aborted,true);ui.resolve()({check});await new Promise(r=>setTimeout(r,10));assert.equal(ui.find('recordings-result').hidden,true);assert.equal(ui.find('recordings-run').disabled,true);assert.equal(ui.calls.length,1);}finally{ui.close();}
});
test('resultado inconcluso nunca muestra grabación encontrada como evidencia y advierte sobre reloj desfasado',async()=>{
 const ui=setup({defer:true});try{ui.find('recordings-run').click();ui.resolve()({check:{...check,finished_at:null,details:{...check.details,window:{...check.details.window,clock_difference_seconds:600}}}});await until(()=>!ui.find('recordings-run').disabled);assert.ok([...ui.find('recordings-channel-list').children].every(r=>r.children[2].textContent==='Sin verificar'));assert.match(ui.find('recordings-notes').textContent,/sin resultado definitivo.*reloj del DVR difiere/);}finally{ui.close();}
});

test('selección 15 minutos/24 horas/7 días solo inicia consultas tras confirmación y envía el período',async()=>{
 for(const period of ['15m','24h','7d']){const ui=setup({defer:true});try{
  ui.find('recordings-period').value=period;ui.find('recordings-period').dispatchEvent(new ui.dom.window.Event('change'));assert.equal(ui.calls.length,0);ui.find('recordings-run').click();assert.equal(ui.find('recordings-period').disabled,true);assert.equal(ui.calls[0].body.period,period);assert.equal(ui.calls[0].timeoutMs,period==='15m'?75000:135000);ui.resolve()({check});await until(()=>!ui.find('recordings-run').disabled);assert.equal(ui.find('recordings-period').disabled,false);
 }finally{ui.close();}}
});
test('muestra fecha de última grabación y distingue hallazgo parcial de última verificada sin acusar falla',async()=>{
 const ui=setup({defer:true});try{ui.find('recordings-period').value='7d';ui.find('recordings-run').click();ui.resolve()({check:{...check,details:{...check.details,period:'7d',window:{...check.details.window,period_label:'7 días'},channels:[{number:1,track_id:101,state:'found',last_recording_at:'2026-10-20T12:00:00Z',latest_verified:true,search_complete:true},{number:2,track_id:201,state:'found',last_recording_at:'2026-10-19T12:00:00Z',latest_verified:false,search_complete:false,category:'page_limit'},{number:3,state:'not_found',last_recording_at:null,search_complete:true}]}}});await until(()=>!ui.find('recordings-run').disabled);const rows=[...ui.find('recordings-channel-list').children];assert.equal(rows[0].children[3].textContent,'20/10/2026 09:00:00');assert.equal(rows[0].children[2].textContent,'Última grabación confirmada');assert.match(rows[1].children[3].textContent,/Segmento encontrado; última no confirmada/);assert.equal(rows[2].children[2].textContent,'Sin grabaciones encontradas');assert.match(ui.find('recordings-window').textContent,/7 días/);assert.match(ui.find('recordings-notes').textContent,/movimiento.*no indica por sí sola una falla/);}finally{ui.close();}
});
test('historial mantiene período y fechas guardados independientemente de la selección nueva',async()=>{
 const ui=setup({defer:true});try{ui.find('recordings-period').value='24h';ui.find('recordings-history').click();ui.resolve()({checks:[{...check,details:{...check.details,window:{...check.details.window,period_label:'7 días'}}}],total:1});await until(()=>!ui.find('recordings-history').disabled);assert.match(ui.find('recordings-window').textContent,/7 días/);assert.equal(ui.find('recordings-period').value,'24h');assert.match(ui.find('recordings-date').textContent,/Histórico/);}finally{ui.close();}
});
test('error de hora y error de búsqueda tienen mensajes precisos separados',async()=>{
 for(const [category,expected]of [['invalid_time',/hora o zona horaria/],['invalid_response',/Respuesta de búsqueda/]]){const ui=setup({defer:true});try{ui.find('recordings-run').click();ui.resolve()({check:{...check,details:{...check.details,category,window:null,channels:[{number:1,state:'unverified',category}]}}});await until(()=>!ui.find('recordings-run').disabled);assert.match(ui.find('recordings-notes').textContent,expected);assert.equal(ui.find('recordings-channel-list').firstElementChild.children[2].textContent,'Verificación fallida');}finally{ui.close();}}
});


test('informe anonimizado elimina claves ajenas, datos crudos, IP, credenciales e identificadores',()=>{
 const polluted={...check,id:'172.168.126.8',device_id:'PRIVATE_SECRET',details:{...check.details,searchID:'PRIVATE_SECRET',raw_xml:'<SECRET/>',channels:[{number:1,state:'unverified',password:'PRIVATE_SECRET',technical:{reason:'date_format_invalid',sql:'PRIVATE_SECRET',ip:'172.168.126.8',issues:[{reason:'date_format_invalid',field:'start_time',index:0,date:{present:true,scalar:true,iso_layout:false,offset:'PRIVATE_SECRET',fraction_digits:0,raw:'172.168.126.8'}}]}}],attempts:[{path:'http://172.168.126.8',method:'POST',category:'invalid_response',schema_variant:'trackList',technical:{reason:'count_mismatch',declared_count:40,received_count:1,playbackURI:'rtsp://admin:PRIVATE_SECRET@172.168.126.8',headers:{Authorization:'PRIVATE_SECRET'},status:'PRIVATE_SECRET',http_status:200,format:'xml'}}]}};
 const report=recordingTechnicalReport(polluted),text=JSON.stringify(report);assert.equal(report.diagnostics_available,true);assert.equal(report.attempts[0].technical.received_count,1);assert.equal(report.attempts[0].technical.status,'other');assert.doesNotMatch(text,/172\.168|PRIVATE_SECRET|playbackURI|raw_xml|Authorization|password|searchID/);
});
test('diagnóstico muestra motivo específico, permite copiar solo el informe y se limpia al cambiar de equipo',async()=>{
 const ui=setup({defer:true});try{
  ui.find('recordings-run').click();ui.resolve()({check:{...check,details:{...check.details,channels:[{number:1,state:'unverified',search_complete:false,category:'invalid_response',technical:{reason:'count_mismatch',declared_count:40,received_count:2}}],attempts:[{method:'POST',channel_number:1,position:0,category:'invalid_response',technical:{reason:'count_mismatch',declared_count:40,received_count:2,format:'xml',http_status:200}}]}}});await until(()=>!ui.find('recordings-run').disabled);
  assert.equal(ui.find('recordings-technical').hidden,false);assert.match(ui.find('recordings-channel-list').textContent,/conteo no coincide/);const report=JSON.parse(ui.find('recordings-report').value);assert.equal(report.channels[0].technical.reason,'count_mismatch');ui.find('recordings-report-select').click();assert.equal(ui.find('recordings-report').selectionEnd,ui.find('recordings-report').value.length);
  ui.app.setContext({...ui.context,device:{...ui.context.device,id:'65'}});assert.equal(ui.find('recordings-technical').hidden,true);assert.equal(ui.find('recordings-report').value,'');
 }finally{ui.close();}
});
test('históricos previos siguen disponibles sin inventar diagnósticos técnicos que no se guardaron',()=>{
 const report=recordingTechnicalReport(check);assert.equal(report.diagnostics_available,false);assert.equal(report.channels.length,16);assert.equal(report.period,'unknown');assert.doesNotMatch(JSON.stringify(report),/PRIVATE_SECRET|172\.168/);
});


test('historial vacío limpia un informe anterior para evitar compartirlo como resultado nuevo',async()=>{
 const ui=setup({empty:true});try{ui.find('recordings-run').click();await until(()=>!ui.find('recordings-run').disabled);assert.equal(ui.find('recordings-technical').hidden,false);ui.find('recordings-history').click();await until(()=>!ui.find('recordings-history').disabled);assert.equal(ui.find('recordings-technical').hidden,true);assert.equal(ui.find('recordings-report').value,'');}finally{ui.close();}
});


test('paginación exporta 293/40 MORE como página válida y desplazamientos seguros',()=>{
 const report=recordingTechnicalReport({details:{period:'24h',attempts:[{method:'POST',position:40,position_tag:'searchResultPosition',schema_variant:'trackList',technical:{reason:'ok',status:'MORE',declared_count:293,received_count:40,expected_total:293,position:40,valid_segments:40}}]}});
 assert.equal(report.attempts[0].technical.reason,'ok');assert.equal(report.attempts[0].technical.expected_total,293);assert.equal(report.attempts[0].position_tag,'searchResultPosition');
 const polluted=recordingTechnicalReport({details:{attempts:[{position_tag:'SECRET internal',technical:{expected_total:'SECRET',reason:'position_mismatch'}}]}});assert.equal(polluted.attempts[0].position_tag,'unknown');assert.doesNotMatch(JSON.stringify(polluted),/SECRET|internal/);
});
test('desplazamiento incorrecto muestra hallazgo parcial y nunca última verificada',async()=>{
 const ui=setup({defer:true});try{ui.find('recordings-run').click();ui.resolve()({check:{...check,details:{...check.details,channels:[{number:1,state:'found',search_complete:false,latest_verified:false,last_recording_at:'2026-10-26T03:00:00Z',category:'invalid_response',technical:{reason:'position_mismatch',position:40}}]}}});await until(()=>!ui.find('recordings-run').disabled);assert.match(ui.find('recordings-channel-list').textContent,/Segmento encontrado; última no confirmada/);assert.match(ui.find('recordings-channel-list').textContent,/desplazamiento solicitado/);assert.doesNotMatch(ui.find('recordings-channel-list').textContent,/Última grabación confirmada/);}finally{ui.close();}
});


test('última confirmada y búsqueda parcial se muestran simultáneamente sin confundir cobertura',async()=>{
 const ui=setup({defer:true});try{
  ui.find('recordings-run').click();ui.resolve()({check:{...check,details:{...check.details,version:3,channels:[
   {number:1,track_id:101,state:'found',latest_verified:true,search_complete:false,coverage_status:'latest_confirmed',last_recording_at:'2026-10-26T03:00:00Z',pending_intervals:[{start:'2026-10-25T03:05:00Z',end:'2026-10-26T02:00:00Z'}]},
   {number:2,track_id:201,state:'found',latest_verified:false,search_complete:false,last_recording_at:'2026-10-26T02:59:00Z',category:'query_limit'},
   {number:3,track_id:301,state:'not_found',search_complete:true,latest_verified:false}
  ]}}});await until(()=>!ui.find('recordings-run').disabled);
  const rows=[...ui.find('recordings-channel-list').children];assert.equal(rows[0].children[2].textContent,'Última grabación confirmada');assert.equal(rows[0].children[3].textContent,'26/10/2026 00:00:00');assert.equal(rows[0].children[4].textContent,'Revisión parcial');assert.match(ui.find('recordings-coverage').textContent,/Historial parcialmente revisado/);assert.doesNotMatch(rows[0].textContent,/última no confirmada/);
  assert.match(rows[1].children[3].textContent,/última no confirmada/);assert.match(ui.find('recordings-summary').textContent,/Última grabación confirmada: 1.*Sin verificar: 1/);assert.match(ui.find('recordings-date').textContent,/Verificación manual/);assert.match(ui.find('recordings-message').textContent,/no son monitoreo en vivo/);
 }finally{ui.close();}
});

test('DVR 26: 15 últimas confirmadas y una ausencia, aviso único de historial parcialmente revisado',async()=>{
 const ui=setup({defer:true});try{
  const data={...check,finished_at:'2026-10-26T12:12:37Z',details:{...check.details,period:'24h',window:{...check.details.window,period_label:'24 horas',start:'2026-10-25T12:12:37Z',end:'2026-10-26T12:12:37Z'},channels:Array.from({length:16},(_,i)=>({number:i+1,track_id:(i+1)*100+1,state:i===7?'not_found':'found',latest_verified:i!==7,search_complete:i===7,last_recording_at:i===7?null:'2026-10-26T12:12:37Z'}))}};
  const before=JSON.stringify(data);ui.find('recordings-period').value='24h';ui.find('recordings-run').click();ui.resolve()({check:data});await until(()=>!ui.find('recordings-run').disabled);
  const rows=[...ui.find('recordings-channel-list').children];assert.equal(rows.filter(r=>r.children[2].textContent==='Última grabación confirmada').length,15);assert.equal(rows[7].children[2].textContent,'Sin grabaciones encontradas');assert.equal(rows[0].children[3].textContent,'26/10/2026 09:12:37');assert.equal(rows[0].children[4].textContent,'Revisión parcial');
  assert.match(ui.find('recordings-summary').textContent,/confirmada: 15.*encontradas: 1.*verificar: 0/);assert.equal((ui.find('recordings-result').textContent.match(/Historial parcialmente revisado/g)||[]).length,1);assert.doesNotMatch(ui.find('recordings-channel-list').textContent,/Búsqueda parcial|quedan intervalos/i);
  assert.match(ui.find('recordings-date').textContent,/26\/10\/2026 09:12:37.*America\/Asuncion/);assert.match(ui.find('recordings-window').textContent,/24 horas.*25\/10\/2026 09:12:37.*26\/10\/2026 09:12:37/);assert.doesNotMatch(ui.find('recordings-result').textContent,/\d{4}-\d{2}-\d{2}T|Consulta UTC/);assert.equal(JSON.stringify(data),before);assert.equal(ui.calls.length,1);
 }finally{ui.close();}
});
test('error con hallazgo conserva fecha local y motivo desplegable sin anunciar última confirmada',async()=>{
 const ui=setup({defer:true});try{ui.find('recordings-run').click();ui.resolve()({check:{...check,details:{...check.details,channels:[{number:1,state:'found',latest_verified:false,search_complete:false,last_recording_at:'2026-10-26T12:12:37Z',category:'invalid_response',technical:{reason:'position_mismatch'}}]}}});await until(()=>!ui.find('recordings-run').disabled);
 const row=ui.find('recordings-channel-list').firstElementChild;assert.equal(row.children[2].textContent,'Sin verificar');assert.match(row.children[3].textContent,/26\/10\/2026 09:12:37.*Segmento encontrado; última no confirmada/);const details=row.querySelector('details');assert.equal(details.open,false);assert.equal(details.querySelector('summary').textContent,'Ver motivo');assert.match(details.textContent,/desplazamiento solicitado/);assert.equal(ui.find('recordings-coverage').hidden,true);
 }finally{ui.close();}
});
test('historial formatea fecha de lista y comprobación en Paraguay sin cambiar el período seleccionado',async()=>{
 const ui=setup({defer:true});try{ui.find('recordings-period').value='15m';ui.find('recordings-history').click();ui.resolve()({checks:[{...check,started_at:'2026-10-26T12:12:37Z',finished_at:'2026-10-26T12:12:38Z',details:{...check.details,period:'7d',window:{...check.details.window,period_label:'7 días'}}}],total:1});await until(()=>!ui.find('recordings-history').disabled);assert.match(ui.find('recordings-history-list').textContent,/26\/10\/2026 09:12:37/);assert.match(ui.find('recordings-date').textContent,/Histórico.*26\/10\/2026 09:12:38/);assert.match(ui.find('recordings-window').textContent,/7 días/);assert.equal(ui.find('recordings-period').value,'15m');
 }finally{ui.close();}
});
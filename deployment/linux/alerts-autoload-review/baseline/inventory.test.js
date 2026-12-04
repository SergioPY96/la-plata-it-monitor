import test from 'node:test';
import assert from 'node:assert/strict';
import {readFile} from 'node:fs/promises';
import {JSDOM} from 'jsdom';
import {initializeInventory,observationText} from '../../frontend/js/inventory-app.js';
import {createInventoryApi} from '../../frontend/js/inventory-api.js';
import {BACKEND_URL_KEY} from '../../frontend/js/backend-config.js';
const html=await readFile(new URL('../../frontend/index.html',import.meta.url),'utf8');
const pilots=[
 {id:'1',branch_number:35,name:'DVR 35',device_type:'dvr',manufacturer:'Hikvision',model:'DS-7104HGHI-F1',ip_address:'172.168.135.8',channel_capacity:4,port:null,protocol:null,enabled:false},
 {id:'2',branch_number:65,name:'DVR 65',device_type:'dvr',manufacturer:'Hikvision',model:'DS-7104HGHI-M1/T',ip_address:'172.168.165.8',channel_capacity:4,port:null,protocol:null,enabled:false}
];
const branches=[{number:35,name:'Sucursal 35'},{number:65,name:'Sucursal 65'}];
async function until(predicate){for(let n=0;n<150;n++){if(predicate())return;await new Promise(resolve=>setTimeout(resolve,5));}assert.fail('La interfaz no alcanzo el estado esperado');}
function setup({readonly=false,onboarding=false,discover=false,empty=false,fail=false,history=false,deferAuth=false,deferSaveRefresh=false,nativeAdmin}={}){
 const dom=new JSDOM(html,{url:'https://client.example'});dom.window.localStorage.setItem(BACKEND_URL_KEY,'https://backend.example');
 let discovered=false;
 const records=empty?[]:pilots.map(device=>({...device}));const calls=[];let authResolver,refreshResolver,refreshPaused=false;
 const request=async(base,route,options={})=>{
  calls.push({base,route,...options});
  if(fail)throw new Error('private-internal-secret');
  const url=new URL(route,'https://api.example');
  if(route==='/inventory/access'){
   if(options.token==='pending'&&deferAuth)return new Promise(resolve=>{authResolver=resolve;});
   return {write_enabled:true,authenticated:options.token==='admin-token'||/^lpsession_[A-Za-z0-9_-]{43}$/.test(options.token||''),...(readonly?{dashboard_read_enabled:true}:{})};
  }
  if(route==='/devices/1/diagnostics'&&discover){discovered=true;records[0].channel_capacity=16;return {check:{id:'53',finished_at:'2020-01-01T12:00:00Z',details:{device:{state:'normal',authenticated:true},storage:{state:'normal',disks:[]},channels:Array.from({length:16},(_,i)=>({number:i+1,state:i===7?'no_video':[4,5,10].includes(i)?'unverified':'signal_present',record:null})),channel_inventory:{added:15,capacity_before:4,capacity_after:16}}}};}
  if(route==='/devices/1/diagnostics')return {check:{id:'9',finished_at:'2020-01-01T12:00:00Z',latency_ms:5,details:{device:{state:'normal',authenticated:true},storage:{state:'normal',disks:[]},channels:[{number:1,state:'no_video'}]}}};
  if(onboarding&&route==='/inventory/detections')return {preview_id:'812f04e0-4089-11a3-9a0c-0305e82c2906',expires_at:'2026-10-27T15:05:00Z',target:{branch_number:35,ip_address:'172.168.135.8',port:80,protocol:'http'},detected:{manufacturer:'Hikvision',model:'DS-7116HGHI-K1',firmware_version:'V4.30.301',channel_count:16,storage:{state:'normal',disks:[{id:1}]}}};
  if(onboarding&&route==='/devices/20/diagnostics')return {check:{id:'12',finished_at:'2026-10-27T15:00:00Z',details:{device:{state:'normal',authenticated:true},storage:{state:'normal',disks:[]},channels:Array.from({length:16},(_,i)=>({number:i+1,state:'signal_present'}))}}};
  if(onboarding&&route==='/devices/20/recordings')return {check:{id:'13',finished_at:'2026-10-27T15:00:00Z',details:{kind:'recordings',period:'15m',channels:Array.from({length:16},(_,i)=>({number:i+1,state:'found',latest_verified:true,search_complete:true,last_recording_at:'2026-10-27T14:59:00Z'}))}}};
  if(onboarding&&route==='/devices/1/replace'){records[0].lifecycle_status='replaced';records[0].replaced_by_device_id='20';const device={...records[0],id:'20',name:options.body.name,lifecycle_status:'active',replaced_by_device_id:null,previous_device_id:'1',channel_capacity:16};records.push(device);return {device,manual_isapi_enabled:true};}
  if(readonly&&url.pathname==='/dashboard')return {generated_at:new Date().toISOString(),runtime:{active:false,status:'disabled'},summary:{registered_branches:2,active_dvrs:2,monitored_dvrs:0,active_incidents:0,cameras_no_signal:0,hdd_failures:0},branch_options:branches,branches:[],total:0};
  if(route==='/inventory/pilots')return {devices:records};
  if(url.pathname==='/devices'&&options.method==='POST'){const device={...options.body,id:String(records.length+10),enabled:false};records.push(device);return {device};}
  if(url.pathname==='/devices'){
   if(deferSaveRefresh&&!refreshPaused&&records.length>2&&base==='https://backend.example'){refreshPaused=true;return new Promise(resolve=>{refreshResolver=()=>resolve({devices:records,total:records.length});});}
   let devices=records;if(url.searchParams.get('device_type')==='camera')devices=[{id:'3',name:'Entrada',device_type:'camera',branch_number:35,ip_address:'172.168.135.20'}];
   else if(url.searchParams.has('branch_number'))devices=devices.filter(device=>String(device.branch_number)===url.searchParams.get('branch_number'));
   return {devices,total:devices.length};
  }
  const match=/^\/devices\/(\d+)(\/channels(?:\/(\d+))?)?$/.exec(url.pathname);
  if(match?.[2]){
   if(discover&&discovered&&!options.method)return {channels:Array.from({length:16},(_,i)=>({id:String(i+1),channel_number:i+1,last_video_state:i===7?'no_video':[4,5,10].includes(i)?'unverified':'signal_present',last_checked_at:'2020-01-01T12:00:00Z'}))};
   if(options.method)return {channel:{id:'1',...options.body}};
   return {channels:[{id:'1',channel_number:1,name:'Caja',camera_device_id:'3',camera_name:'Entrada',last_video_state:history?'no_video':'unverified',last_checked_at:history?'2020-01-01T00:00:00Z':null,current_state:'unverified',observation_is_current:false}]};
  }
  if(match){const device=records.find(device=>device.id===match[1]);if(options.method==='PATCH')Object.assign(device,options.body);return {device};}
  throw new Error('Unexpected test route');
 };
 const app=initializeInventory({nativeAdmin,document:dom.window.document,storage:dom.window.localStorage,request,fetchBranches:async()=>branches,confirm:()=>true});
 const find=selector=>dom.window.document.querySelector(selector);
 function submit(selector){find(selector).dispatchEvent(new dom.window.Event('submit',{cancelable:true}));}
 return {dom,app,find,calls,records,submit,authResolver:()=>authResolver,refreshResolver:()=>refreshResolver,
  async open(){find('#devices-tab').click();await until(()=>find('#devices').getAttribute('aria-busy')==='false');},
  async authorize(){find('#inventory-token').value='admin-token';submit('#inventory-auth-form');await until(()=>find('#device-new').disabled===false);},
  close(){app.destroy();dom.window.close();}
 };
}

test('Dispositivos carga solo al abrir la pestaña, conserva lectura sin autorizacion y filtra sucursal',async()=>{
 const ui=setup();try{
  assert.equal(ui.calls.length,0);await ui.open();
  assert.equal(ui.find('#branches').hidden,true);assert.equal(ui.find('#device-list').children.length,2);assert.equal(ui.find('#device-new').disabled,true);
  ui.find('#device-branch-filter').value='65';ui.find('#device-branch-filter').dispatchEvent(new ui.dom.window.Event('change'));
  await until(()=>ui.find('#device-list').children.length===1);assert.match(ui.find('#device-list').textContent,/DVR 65/);
  assert.equal(ui.calls.some(call=>call.method),false);
 }finally{ui.close();}
});
test('inventario vacio y errores no inventan equipos ni revelan errores internos',async()=>{
 for(const options of [{empty:true},{fail:true}]){const ui=setup(options);try{await ui.open();assert.equal(ui.find('#device-list').children.length,0);assert.equal(ui.find('#inventory-table').hidden,true);assert.doesNotMatch(ui.find('#inventory-message').textContent,/private-internal-secret/);assert.match(ui.find('#inventory-message').textContent,options.empty?/No hay dispositivos/:/No se pudo/);}finally{ui.close();}}
});
test('detalle asocia camara y canal; Sin video historico nunca aparece como estado actual',async()=>{
 const ui=setup({history:true});try{await ui.open();await ui.app.detail('1');const cells=ui.find('#channel-list tr').children;assert.equal(cells[2].textContent,'Entrada');assert.equal(cells[3].textContent,'Sin verificar');assert.match(cells[4].textContent,/Histórico: Sin video/);assert.ok(cells[4].textContent.includes('31/12/2019 21:00:00'));assert.match(observationText({last_video_state:'normal',last_checked_at:'2020-01-01'}),/Histórico: Normal/);assert.equal(observationText({last_video_state:'normal',last_checked_at:null}),'Sin comprobaciones registradas');}finally{ui.close();}
});
test('autoriza en memoria, registra un DVR de ocho canales y no almacena la clave',async()=>{
 const ui=setup();try{await ui.open();await ui.authorize();assert.equal(ui.find('#inventory-token').value,'');ui.find('#device-new').click();
 for(const [selector,value]of Object.entries({'#device-name':'Segundo DVR','#device-branch':'35','#device-type':'dvr','#device-ip':'172.168.135.9','#device-capacity':'8'}))ui.find(selector).value=value;
 ui.submit('#device-form');await until(()=>ui.records.length===3&&ui.find('#devices').getAttribute('aria-busy')==='false');
 const post=ui.calls.find(call=>call.method==='POST');assert.equal(post.body.channel_capacity,8);assert.equal(post.body.port,null);assert.equal(post.body.protocol,null);assert.equal(post.token,'admin-token');
 assert.deepEqual(Object.keys(ui.dom.window.localStorage),[BACKEND_URL_KEY]);assert.equal(ui.find('#inventory-token').value,'');assert.equal(JSON.stringify(post.body).includes('admin-token'),false);
 ui.find('#inventory-logout').click();assert.equal(ui.find('#device-new').disabled,true);
 }finally{ui.close();}
});
test('edita metadatos y vincula camara al canal con autorizacion sin enviar estados',async()=>{
 const ui=setup();try{await ui.open();await ui.authorize();await ui.app.detail('1');ui.find('#device-edit').click();ui.find('#device-model').value='Modelo editado';ui.submit('#device-form');
 await until(()=>ui.calls.some(call=>call.method==='PATCH'&&call.route==='/devices/1')&&ui.find('#devices').getAttribute('aria-busy')==='false');
 ui.find('[data-channel-id]').click();ui.find('#channel-name').value='Entrada principal';ui.find('#channel-camera').value='3';ui.submit('#channel-form');
 await until(()=>ui.calls.some(call=>call.route==='/devices/1/channels/1'&&call.method==='PATCH'));
 const patch=ui.calls.find(call=>call.route==='/devices/1/channels/1'&&call.method==='PATCH');assert.deepEqual(patch.body,{channel_number:1,name:'Entrada principal',camera_device_id:'3'});assert.equal('video_state'in patch.body,false);
 }finally{ui.close();}
});
test('cambiar el backend elimina autorizacion y no envia la clave al servidor nuevo',async()=>{
 const ui=setup();try{await ui.open();await ui.authorize();ui.dom.window.localStorage.setItem(BACKEND_URL_KEY,'https://new.example');ui.dom.window.document.dispatchEvent(new ui.dom.window.CustomEvent('backend-config-changed'));
 await until(()=>ui.calls.some(call=>call.base==='https://new.example'));assert.ok(ui.calls.filter(call=>call.base==='https://new.example').every(call=>!call.token));assert.equal(ui.find('#device-new').disabled,true);
 }finally{ui.close();}
});
test('una autorizacion tardia no vuelve a habilitar escrituras despues de cerrar sesion',async()=>{
 const ui=setup({deferAuth:true});try{await ui.open();await ui.authorize();ui.find('#inventory-token').value='pending';ui.submit('#inventory-auth-form');ui.find('#inventory-logout').click();ui.authResolver()({write_enabled:true,authenticated:true});await new Promise(resolve=>setTimeout(resolve,10));assert.equal(ui.find('#device-new').disabled,true);assert.equal(ui.find('#inventory-token').value,'');}finally{ui.close();}
});
test('el registro piloto solo ocurre con accion explicita y confirmacion',async()=>{
 const ui=setup();try{await ui.open();await ui.authorize();assert.equal(ui.calls.some(call=>call.route==='/inventory/pilots'),false);ui.find('#inventory-pilots').click();await until(()=>ui.calls.some(call=>call.route==='/inventory/pilots'));const call=ui.calls.find(call=>call.route==='/inventory/pilots');assert.equal(call.method,'POST');assert.deepEqual(call.body,{confirm:'REGISTER_PILOTS'});}finally{ui.close();}
});
test('cliente API usa Bearer solo en memoria, omite cookies y no sigue redirecciones',async()=>{
 let captured;const request=createInventoryApi({fetchImpl:async(url,options)=>{captured={url,...options};return Response.json({device:{id:'1'}});}});
 await request('https://backend.example','/devices',{method:'POST',body:{name:'DVR'},token:'admin-token'});
 assert.equal(captured.headers.Authorization,'Bearer admin-token');assert.equal(captured.credentials,'omit');assert.equal(captured.redirect,'error');assert.equal(captured.url,'https://backend.example/api/devices');
 await assert.rejects(()=>request('http://remote.example','/devices'),/No se pudo conectar/);
});

test('cambiar servidor durante la recarga posterior a guardar no consulta el ID anterior en el servidor nuevo',async()=>{
 const ui=setup({deferSaveRefresh:true});try{
  await ui.open();await ui.authorize();ui.find('#device-new').click();
  for(const [selector,value]of Object.entries({'#device-name':'Equipo anterior','#device-type':'dvr','#device-ip':'172.168.135.9'}))ui.find(selector).value=value;
  ui.submit('#device-form');await until(()=>ui.refreshResolver());
  ui.dom.window.localStorage.setItem(BACKEND_URL_KEY,'https://new.example');ui.dom.window.document.dispatchEvent(new ui.dom.window.CustomEvent('backend-config-changed'));
  await until(()=>ui.calls.some(call=>call.base==='https://new.example'));ui.refreshResolver()();
  await until(()=>ui.find('#devices').getAttribute('aria-busy')==='false');
  assert.equal(ui.calls.some(call=>call.base==='https://new.example'&&call.route==='/devices/12'),false);
  assert.ok(ui.calls.filter(call=>call.base==='https://new.example').every(call=>!call.token));
 }finally{ui.close();}
});

test('resultado manual actualiza la fecha y observación histórica de la tabla sin declarar estado actual',async()=>{
 const ui=setup();try{await ui.open();await ui.authorize();await ui.app.detail('1');ui.find('#diagnostic-run').click();await until(()=>ui.find('#diagnostic-panel').getAttribute('aria-busy')==='false');assert.match(ui.find('#channel-list tr').children[4].textContent,/Histórico: Sin video/);assert.equal(ui.find('#channel-list tr').children[3].textContent,'Sin verificar');assert.match(ui.find('#inventory-message').textContent,/observación manual fechada/);}finally{ui.close();}
});

test('inventario conserva signal_present como observación histórica fechada',()=>{
 assert.match(observationText({last_video_state:'signal_present',last_checked_at:'2020-01-01T12:00:00Z'}),/Histórico: Con señal/);assert.equal(observationText({last_video_state:'signal_present',last_checked_at:null}),'Sin comprobaciones registradas');
});


test('diagnóstico manual refresca 16 posiciones descubiertas sin borrar el resultado ni contactar equipos desde cliente',async()=>{
 const ui=setup({discover:true});try{
  await ui.open();await ui.authorize();await ui.app.detail('1');assert.equal(ui.find('#channel-list').children.length,1);
  ui.find('#diagnostic-run').click();await until(()=>ui.find('#channel-list').children.length===16);
  assert.equal(ui.find('#diagnostic-channel-list').children.length,16);assert.equal(ui.find('#diagnostic-result').hidden,false);assert.match(ui.find('#diagnostic-channel-list').children[7].textContent,/Canal 08Sin señalNo informado/);
  const capacity=[...ui.find('#device-facts').children].find(node=>node.querySelector('dt').textContent==='Canales');assert.equal(capacity.querySelector('dd').textContent,'16');assert.match(ui.find('#channel-list').children[7].textContent,/Histórico/);assert.ok(ui.calls.every(call=>call.base==='https://backend.example'));
 }finally{ui.close();}
});


test('reemplazo desde sucursal: refresca inventario y mantiene accesible historial del anterior',async()=>{
 const ui=setup({onboarding:true});try{await ui.open();await ui.authorize();await ui.app.detail('1');ui.find('#device-replace').click();assert.match(ui.find('#device-detection-title').textContent,/sucursal 35/);ui.find('#detection-name').value='Nuevo DVR 35';ui.find('#detection-ip').value='172.168.135.8';ui.find('#detection-port').value='80';ui.find('#detection-protocol').value='http';ui.find('#detection-user').value='operator';ui.find('#detection-password').value='PRIVATE_SECRET';ui.submit('#device-detection-form');await until(()=>!ui.find('#detection-preview').hidden);ui.find('#detection-confirm').click();await until(()=>ui.find('#device-detail-title').textContent==='Nuevo DVR 35'&&ui.find('#devices').getAttribute('aria-busy')==='false');assert.match(ui.find('#device-list').textContent,/Reemplazado/);assert.match(ui.find('#device-facts').textContent,/Equipo anterior1/);
 await ui.app.detail('1');assert.ok(ui.find('#device-facts').textContent.includes('Reemplazado / inactivo'));assert.equal(ui.find('#device-edit').disabled,true);assert.equal(ui.find('#channel-new').disabled,true);assert.equal(ui.find('#diagnostic-run').disabled,true);assert.equal(ui.find('#recordings-run').disabled,true);assert.equal(ui.find('#diagnostic-history').disabled,false);assert.equal(ui.find('#recordings-history').disabled,false);assert.equal(ui.dom.window.localStorage.length,1);
 }finally{ui.close();}
});


test('después de confirmar se habilitan ambos diagnósticos sin configurar destinos por ID',async()=>{
 const ui=setup({onboarding:true});try{await ui.open();await ui.authorize();await ui.app.detail('1');ui.find('#device-replace').click();for(const [id,value]of [['detection-name','Nuevo DVR'],['detection-ip','172.168.135.8'],['detection-port','80'],['detection-protocol','http'],['detection-user','operator'],['detection-password','SIMULATED_NEW']])ui.find('#'+id).value=value;ui.submit('#device-detection-form');await until(()=>!ui.find('#detection-preview').hidden);ui.find('#detection-confirm').click();await until(()=>ui.find('#device-detail-title').textContent==='Nuevo DVR'&&ui.find('#devices').getAttribute('aria-busy')==='false');assert.match(ui.find('#inventory-message').textContent,/habilitado para Verificar ahora y Verificar grabaciones/);assert.equal(ui.find('#diagnostic-run').disabled,false);assert.equal(ui.find('#recordings-run').disabled,false);
 ui.find('#diagnostic-run').click();await until(()=>!ui.find('#diagnostic-run').disabled);assert.ok(ui.calls.some(c=>c.route==='/devices/20/diagnostics'&&c.body.confirm==='RUN_MANUAL_ISAPI'));assert.equal(ui.find('#diagnostic-device-state').textContent,'Normal');ui.find('#recordings-run').click();await until(()=>!ui.find('#recordings-run').disabled);assert.ok(ui.calls.some(c=>c.route==='/devices/20/recordings'&&c.body.confirm==='RUN_MANUAL_RECORDINGS'));assert.equal(ui.find('#recordings-channel-list').children.length,16);assert.equal(ui.dom.window.localStorage.length,1);
 }finally{ui.close();}
});

test('6525: lectura del panel autorizada por servidor no habilita edicion ni diagnosticos',async()=>{const ui=setup({readonly:true});try{await ui.open();ui.find('#dashboard-tab').click();await until(()=>ui.find('#dashboard-count-branches').textContent==='2');assert.equal(ui.find('#device-new').disabled,true);assert.equal(ui.dom.window.localStorage.length,1);assert.ok(ui.calls.some(c=>c.route.startsWith('/dashboard?')&&!c.token));assert.ok(ui.calls.every(c=>!c.method));}finally{ui.close();}});

const savedSession=()=>({available:true,session_token:'lpsession_'+'F'.repeat(43),expires_at:'2099-01-01T00:15:00Z',authorization_expires_at:'2099-01-30T00:00:00Z'});
test('6528: recupera autorizacion nativa al abrir sin clave en almacenamiento web',async()=>{let restored=0;const ui=setup({nativeAdmin:{available:true,restore:async server=>{assert.equal(server,'https://backend.example');restored++;return savedSession();}}});try{await ui.open();await until(()=>!ui.find('#device-new').disabled);assert.equal(restored,1);assert.equal(ui.find('#inventory-token').value,'');assert.equal(ui.dom.window.localStorage.length,1);assert.equal(ui.dom.window.sessionStorage.length,0);assert.doesNotMatch(JSON.stringify(ui.dom.window.localStorage),/lpsession_|lpgrant_/);assert.match(ui.find('#inventory-native-status').textContent,/Equipo autorizado hasta/);}finally{ui.close();}});
test('6528: autorizar una vez y revocar son acciones explicitas; revocacion quita edicion',async()=>{let enrolled=0,revoked=0;const ui=setup({nativeAdmin:{available:true,restore:async()=>({available:false}),enroll:async()=>{enrolled++;return savedSession();},revoke:async()=>{revoked++;return {revoked:true};}}});try{await ui.open();assert.equal(ui.find('#device-new').disabled,true);ui.find('#inventory-native-enroll').click();await until(()=>!ui.find('#device-new').disabled);assert.equal(enrolled,1);ui.find('#inventory-native-revoke').click();await until(()=>revoked===1&&ui.find('#device-new').disabled);assert.match(ui.find('#inventory-native-status').textContent,/revocada/);}finally{ui.close();}});
test('6528: error DPAPI o red no habilita escritura ni imprime el error interno',async()=>{const ui=setup({nativeAdmin:{available:true,restore:async()=>{throw 'PRIVATE_SECRET_FILE_PATH';}}});try{await ui.open();assert.equal(ui.find('#device-new').disabled,true);assert.doesNotMatch(ui.find('#inventory-native-status').textContent,/PRIVATE/);}finally{ui.close();}});

test('6528: navegar mientras DPAPI responde no pierde la recuperacion automatica',async()=>{let resolve,calls=0;const ui=setup({nativeAdmin:{available:true,restore:async()=>{calls++;if(calls===1)return new Promise(r=>resolve=r);return savedSession();}}});try{ui.find('#devices-tab').click();await until(()=>calls===1);ui.find('#inventory-refresh').click();await new Promise(r=>setTimeout(r,10));resolve(savedSession());await until(()=>!ui.find('#device-new').disabled);assert.equal(calls,2);assert.equal(ui.find('#inventory-token').value,'');}finally{ui.close();}});

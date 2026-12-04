import test from 'node:test';
import assert from 'node:assert/strict';
import http from 'node:http';
import path from 'node:path';
import {existsSync} from 'node:fs';
import {readFile,mkdir} from 'node:fs/promises';
import {fileURLToPath} from 'node:url';
import {randomBytes,randomUUID,createHash} from 'node:crypto';
import pg from 'pg';
import {chromium} from 'playwright-core';
import runner from '../../backend/scripts/test-replacement.cjs';
import {getDatabaseConfig} from '../../backend/src/config/env.js';
import {createApp} from '../../backend/src/app.js';
import {createInventoryAdmin} from '../../backend/src/inventory/admin.js';
import {createInventoryService} from '../../backend/src/inventory/service.js';
import {createDiscoveryService} from '../../backend/src/inventory/discovery.js';
import {createMonitoringService} from '../../backend/src/monitoring/service.js';
import {createDiagnosticService} from '../../backend/src/diagnostics/service.js';
import {createCredentialStore} from '../../backend/src/diagnostics/credentials.js';
import {DiagnosticError} from '../../backend/src/diagnostics/errors.js';
import {PATHS} from '../../backend/src/adapters/recorders/hikvision/transport.js';
import {parsePayload} from '../../backend/src/adapters/recorders/hikvision/parse.js';

const enabled=process.env.TEST_REPLACEMENT_E2E==='1';
test('reemplazo integral: navegador real → Express → PostgreSQL independiente, ISAPI simulado',{skip:!enabled,timeout:180000},async t=>{
 let failedStep=false;const step=async(name,work)=>{await t.test(name,{skip:failedStep},async()=>{try{await work();}catch(error){failedStep=true;throw error;}});};
 const database=runner.assertTestDatabase(process.env.REPLACEMENT_TEST_DATABASE),config=getDatabaseConfig();assert.equal(config.database,database);assert.equal(config.host,'127.0.0.1');
 const executablePath=[process.env.TEST_BROWSER_PATH,'C:/Program Files (x86)/Microsoft/Edge/Application/msedge.exe','C:/Program Files/Microsoft/Edge/Application/msedge.exe'].filter(Boolean).find(existsSync);assert.ok(executablePath,'Se necesita Edge o TEST_BROWSER_PATH para la prueba integral.');
 const schema='replacement_ui_'+randomUUID().replaceAll('-',''),admin=new pg.Pool(config);let pool,api,ui,browser,page,monitoring;
 const token=randomBytes(32).toString('base64url'),key=randomBytes(32),oldPassword='SIMULATED_OLD_'+randomBytes(6).toString('hex'),newPassword='SIMULATED_NEW_'+randomBytes(6).toString('hex');
 let cameraSignalMissing=true;
 let model='DS-7104HGHI-F1',capacity=4,authFailure=false,credentialFailure=false,acceptDialog=true;const calls=[],pageErrors=[];
 try{
  assert.equal((await admin.query('SELECT current_database() AS name')).rows[0].name,database);await admin.query('CREATE SCHEMA '+schema);pool=new pg.Pool({...config,max:10,options:'-c search_path='+schema+',pg_catalog'});
  for(const name of Array.from({length:19},(_,i)=>String(i+1).padStart(3,'0')+'_'+['initial_schema','pilot_branches','device_inventory','channel_signal_present','device_replacements','manual_isapi_targets','automatic_monitoring','automatic_incidents','persistent_monitoring','internal_notifications','managed_connectivity','icmp_connectivity','administrative_authorizations','dvr_target_onboarding','automatic_recordings','recording_time_profile','dvr_clock_monitoring','dvr_timezone_alerts','dvr_hdd_event_evidence'][i]+'.sql'))await pool.query(await readFile(new URL('../../database/migrations/'+name,import.meta.url),'utf8'));
  await pool.query("INSERT INTO branches(number,name) VALUES(64,'SUCURSAL FICTICIA — SOLO PRUEBA 5.14'),(63,'Conflicto ficticio — SOLO PRUEBA')");
  const inventory=createInventoryService(pool),store=createCredentialStore(pool,{keyProvider:async()=>key}),credentialStore={read:(...args)=>store.read(...args),async save(...args){if(credentialFailure)throw new DiagnosticError('configuration','Fallo de escritura simulado.',503);return store.save(...args);}};
  const approved=[{branch_number:64,ip:'203.0.113.14',port:80,protocol:'http',allow_insecure_http:true},{branch_number:64,ip:'203.0.113.16',port:80,protocol:'http',allow_insecure_http:true}];
  const transportFactory=(target,credentials)=>{assert.ok(approved.some(e=>e.ip===target.ip));assert.ok([oldPassword,newPassword].includes(credentials.password));return {async get(endpoint){calls.push({id:target.deviceId,endpoint});if(authFailure)throw new DiagnosticError('authentication','Autenticación simulada rechazada.',401);
   if(endpoint===PATHS.info)return {authenticated:true,body:JSON.stringify({DeviceInfo:{manufacturer:'Hikvision',model,firmwareVersion:model.endsWith('F1')?'V3.4.80':'V4.30.301'}})};
   if(endpoint===PATHS.channels){if(model.endsWith('F1'))throw new DiagnosticError('unsupported','Fixture legacy.');return {body:JSON.stringify({ChanStatus:Array.from({length:capacity},(_,i)=>({chanNo:i+1,online:1,signal:i===7&&cameraSignalMissing?1:0,record:1}))})};}
   if(endpoint===PATHS.legacyChannels)return {body:'<VideoInputChannelList>'+Array.from({length:capacity},(_,i)=>'<VideoInputChannel><id>'+(i+1)+'</id><resDesc>'+(i===3?'NO VIDEO':'HD720P25')+'</resDesc></VideoInputChannel>').join('')+'</VideoInputChannelList>'};
   if(endpoint===PATHS.time)return {body:'<Time><localTime>2026-10-27T15:00:00Z</localTime><timeZone>UTC</timeZone></Time>'};
   if([PATHS.storage,PATHS.storageHdd,PATHS.hdd].includes(endpoint))return {body:'<HDDList><hdd><id>1</id><status>normal</status><freeSpace>0</freeSpace></hdd></HDDList>'};throw Error('Ruta ISAPI no esperada.');
  },async search(body){calls.push({id:target.deviceId,endpoint:PATHS.search});const q=parsePayload(body).CMSearchDescription,track=Number(q.trackList?.trackID??q.trackIDList?.trackID),number=Math.floor(track/100),end=Date.parse(q.timeSpanList.timeSpan.endTime),missing=number===(capacity===4?4:8);return {body:JSON.stringify({CMSearchResult:{searchID:q.searchID,responseStatus:!missing,responseStatusStrg:missing?'NO MATCHES':'OK',numOfMatches:missing?0:1,...(missing?{}:{matchList:{searchMatchItem:{trackID:track,timeSpan:{startTime:new Date(end-60000).toISOString(),endTime:new Date(end-30000).toISOString()},mediaSegmentDescriptor:{contentType:'video'}}}})}})};}};};
  const discovery=createDiscoveryService(pool,{targets:()=>approved,credentialStore,keyProvider:async()=>key,transportFactory}),diagnostics=createDiagnosticService(pool,{securityCheck:async()=>{},targets:()=>[],discoveryTargets:()=>[],credentialStore,transportFactory});
  monitoring=createMonitoringService(pool,{securityCheck:async()=>{},startupDelayMs:0,dispatchSpacingMs:0,diagnosticService:diagnostics,heartbeatMs:10});await monitoring.start();
  async function forceAutomatic(id){
   await monitoring.tick();
   const count=async()=>Number((await pool.query("SELECT count(*) n FROM checks WHERE device_id=$1 AND check_type='automatic_isapi' AND finished_at IS NOT NULL",[id])).rows[0].n),before=await count();
   await pool.query("UPDATE device_monitoring SET next_due_at=now()-interval '1 second' WHERE device_id=$1",[id]);
   for(let n=0;n<100;n++){await monitoring.tick();if(await count()===before+1)return;await new Promise(r=>setTimeout(r,5));}
   assert.fail('El programador simulado no completó exactamente una nueva verificación.');
  }
  const frontend=fileURLToPath(new URL('../../frontend/',import.meta.url));ui=http.createServer(async(req,res)=>{try{const pathname=new URL(req.url,'http://127.0.0.1').pathname,file=path.resolve(frontend,'.'+(pathname==='/'?'/index.html':decodeURIComponent(pathname))),relative=path.relative(frontend,file);if(relative.startsWith('..')||path.isAbsolute(relative))throw Error('Path');const types={'.html':'text/html; charset=utf-8','.js':'text/javascript; charset=utf-8','.css':'text/css; charset=utf-8','.svg':'image/svg+xml'};if(!types[path.extname(file)])throw Error('Type');res.writeHead(200,{'Content-Type':types[path.extname(file)]});res.end(await readFile(file));}catch{res.writeHead(404).end();}});ui.listen(0,'127.0.0.1');await new Promise(r=>ui.once('listening',r));const uiOrigin='http://127.0.0.1:'+ui.address().port;
  api=createApp({database:pool,allowedOrigins:[uiOrigin],inventoryAdmin:createInventoryAdmin({tokenHash:createHash('sha256').update(token).digest('hex'),production:false}),discoveryService:discovery,diagnosticService:diagnostics,monitoringService:monitoring}).listen(0,'127.0.0.1');await new Promise(r=>api.once('listening',r));const apiOrigin='http://127.0.0.1:'+api.address().port;
  async function post(route,body){return fetch(apiOrigin+'/api'+route,{method:'POST',headers:{Origin:uiOrigin,'Content-Type':'application/json',Authorization:'Bearer '+token},body:JSON.stringify(body)});}
  const detectionBody={branch_number:64,ip_address:'203.0.113.14',port:80,protocol:'http',credentials:{username:'test_operator',password:oldPassword},confirm:'DETECT_DEVICE'};
  const initial=await (await post('/inventory/detections',detectionBody)).json(),old=(await (await post('/inventory/detections/'+initial.preview_id+'/confirm',{name:'DVR ANTERIOR FICTICIO',confirm:'REGISTER_DETECTED_DVR'})).json()).device;assert.ok(old.id);
  const camera=await inventory.create({branch_number:64,name:'CÁMARA FICTICIA — asociación histórica',device_type:'camera',ip_address:'203.0.113.15'}),oldChannels=await inventory.channels(old.id);await inventory.saveChannel(old.id,{camera_device_id:camera.id,name:'Puerta histórica ficticia'},oldChannels[0].id);
  const oldDiagnostic=(await (await post('/devices/'+old.id+'/diagnostics',{confirm:'RUN_MANUAL_ISAPI'})).json()).check;await post('/devices/'+old.id+'/recordings',{confirm:'RUN_MANUAL_RECORDINGS',period:'15m'});await post('/devices/'+old.id+'/diagnostics',{confirm:'RUN_MANUAL_ISAPI'});
  await pool.query("INSERT INTO incidents(device_id,channel_id,source_check_id,title,severity) VALUES($1,$2,$3,'Incidencia FICTICIA conservada','warning')",[old.id,oldChannels[3].id,oldDiagnostic.id]);
  async function oldHistory(){const result={};for(const table of ['dvr_channels','checks','incidents','device_credentials','device_registrations'])result[table]=(await pool.query('SELECT * FROM '+table+' WHERE device_id=$1 ORDER BY '+(table==='device_credentials'||table==='device_registrations'?'device_id':'id'),[old.id])).rows;return result;}
  const before=await oldHistory(),oldGrant=(await pool.query('SELECT * FROM device_manual_isapi_targets WHERE device_id=$1',[old.id])).rows[0];
  const beforeOldDevice=(await pool.query('SELECT * FROM devices WHERE id=$1',[old.id])).rows[0];
  browser=await chromium.launch({executablePath,headless:true});const context=await browser.newContext({viewport:{width:1280,height:960},timezoneId:'Asia/Tokyo'});await context.route('**/*',route=>{const origin=new URL(route.request().url()).origin;return [uiOrigin,apiOrigin].includes(origin)?route.continue():route.abort();});
  // Native development signal is simulated only in this isolated browser harness.
  await context.addInitScript(()=>Object.defineProperty(globalThis,'__LA_PLATA_DEV__',{value:true,writable:false,configurable:false}));page=await context.newPage();page.on('dialog',dialog=>acceptDialog?dialog.accept():dialog.dismiss());page.on('pageerror',error=>pageErrors.push(error.message));
  const title=async name=>page.waitForFunction(name=>document.getElementById('device-detail-title').textContent===name&&document.getElementById('devices').getAttribute('aria-busy')==='false',name);
  async function fillDetection(ip='203.0.113.14'){for(const [id,value]of [['detection-name','DVR NUEVO FICTICIO'],['detection-ip',ip],['detection-port','80'],['detection-user','test_operator'],['detection-password',newPassword]])await page.locator('#'+id).fill(value);await page.locator('#detection-protocol').selectOption('http');}
  async function detect(){const response=page.waitForResponse(r=>r.url()===apiOrigin+'/api/inventory/detections'&&r.request().method()==='POST');await page.locator('#detection-run').click();const r=await response;await page.waitForFunction(()=>!document.getElementById('detection-run').disabled);return r;}
  async function confirmReplacement(){const response=page.waitForResponse(r=>r.url()===apiOrigin+'/api/devices/'+old.id+'/replace'&&r.request().method()==='POST');await page.locator('#detection-confirm').click();return response;}
  async function stillActive(){assert.equal((await inventory.get(old.id)).lifecycle_status,'active');assert.equal((await pool.query('SELECT revoked_at FROM device_manual_isapi_targets WHERE device_id=$1',[old.id])).rows[0].revoked_at,null);assert.deepEqual(await oldHistory(),before);}
  await step('abre frontend real, configura loopback y selecciona sucursal ficticia con su DVR',async()=>{
   const count=calls.length;await page.goto(uiOrigin);if((await page.locator('#server-settings').getAttribute('open'))===null)await page.locator('#server-settings > summary').click();await page.locator('#backend-url').fill(apiOrigin);await page.locator('#server-form button[type=submit]').click();await page.waitForFunction(()=>document.getElementById('server-status').dataset.state==='connected');await page.locator('#devices-tab').click();await page.waitForFunction(()=>document.getElementById('devices').getAttribute('aria-busy')==='false');await page.locator('#device-branch-filter').selectOption('64');await page.waitForFunction(()=>document.getElementById('devices').getAttribute('aria-busy')==='false');await page.locator('details.admin-panel > summary').click();await page.locator('#inventory-token').fill(token);await page.locator('#inventory-auth-form button[type=submit]').click();await page.waitForFunction(()=>!document.getElementById('device-new').disabled);await page.locator('#device-list button[data-device-id="'+old.id+'"]').click();await title('DVR ANTERIOR FICTICIO');assert.match(await page.locator('#device-facts').innerText(),/DS-7104HGHI-F1/);assert.equal(calls.length,count);
  });
  model='DS-7116HGHI-K1';capacity=16;
  await step('rechazo de autenticación no modifica inventario ni permisos',async()=>{await page.locator('#device-replace').click();await fillDetection();authFailure=true;try{assert.equal((await detect()).status(),400);}finally{authFailure=false;}assert.equal(await page.locator('#detection-password').inputValue(),'');assert.equal(await page.locator('#detection-preview').isVisible(),false);await stillActive();});
  await step('destino no aprobado se rechaza antes del transporte simulado',async()=>{await fillDetection('203.0.113.199');const count=calls.length;assert.equal((await detect()).status(),403);assert.equal(calls.length,count);await stillActive();});
  let conflictPreview;
  await step('duplicado activo produce rollback completo del reemplazo',async()=>{
   await inventory.create({branch_number:63,name:'CONFLICTO FICTICIO',device_type:'dvr',manufacturer:'Hikvision',ip_address:'203.0.113.16',port:80,protocol:'http'});await fillDetection('203.0.113.16');const response=await detect();assert.equal(response.status(),200);conflictPreview=await response.json();assert.match(await page.locator('#detection-facts').innerText(),/DS-7116HGHI-K1/);const count=calls.length;assert.equal((await confirmReplacement()).status(),409);await page.waitForFunction(()=>!document.getElementById('detection-confirm').disabled);assert.equal(calls.length,count);await stillActive();assert.equal((await pool.query('SELECT count(*)::int n FROM device_registrations WHERE preview_id=$1',[conflictPreview.preview_id])).rows[0].n,0);await page.locator('#detection-cancel').click();
  });
  let preview;
  await step('vista previa y cancelación conservan anterior y no copian canales',async()=>{
   await page.locator('#device-replace').click();await fillDetection();const response=await detect();assert.equal(response.status(),200);preview=await response.json();assert.equal(preview.detected.channel_count,16);assert.match(await page.locator('#detection-facts').innerText(),/DS-7116HGHI-K1/);await stillActive();const count=calls.length;acceptDialog=false;await page.locator('#detection-confirm').click();acceptDialog=true;assert.equal(calls.length,count);await stillActive();
  });
  await step('fallo de credenciales revierte retiro, permiso, dispositivo y canales nuevos',async()=>{
   credentialFailure=true;try{assert.equal((await confirmReplacement()).status(),503);}finally{credentialFailure=false;}await page.waitForFunction(()=>!document.getElementById('detection-confirm').disabled);await stillActive();assert.equal((await pool.query('SELECT count(*)::int n FROM device_registrations WHERE preview_id=$1',[preview.preview_id])).rows[0].n,0);assert.deepEqual((await pool.query('SELECT * FROM device_manual_isapi_targets WHERE device_id=$1',[old.id])).rows[0],oldGrant);
  });
  let current;
  await step('confirma desde interfaz: ID nuevo activo, anterior reemplazado y permisos correctos',async()=>{
   const count=calls.length,response=await confirmReplacement();assert.equal(response.status(),201);current=(await response.json()).device;await title('DVR NUEVO FICTICIO');assert.notEqual(current.id,old.id);assert.equal(current.lifecycle_status,'active');assert.equal(current.manual_isapi_enabled,true);assert.equal(current.enabled,false);assert.equal(calls.length,count);assert.equal((await inventory.get(old.id)).lifecycle_status,'replaced');assert.equal((await inventory.get(old.id)).replaced_by_device_id,current.id);assert.equal(current.previous_device_id,old.id);assert.match(await page.locator('#device-facts').innerText(),/Activo/);
   const after=(await pool.query('SELECT * FROM devices WHERE id=$1',[old.id])).rows[0];assert.ok(after.retired_at);assert.deepEqual({...after,lifecycle_status:beforeOldDevice.lifecycle_status,retired_at:beforeOldDevice.retired_at,enabled:beforeOldDevice.enabled},beforeOldDevice);assert.ok((await pool.query('SELECT revoked_at FROM device_manual_isapi_targets WHERE device_id=$1',[old.id])).rows[0].revoked_at);assert.equal((await pool.query('SELECT revoked_at FROM device_manual_isapi_targets WHERE device_id=$1',[current.id])).rows[0].revoked_at,null);await assert.rejects(()=>diagnostics.run(old.id),e=>e.status===409);await assert.rejects(()=>diagnostics.runRecordings(old.id),e=>e.status===409);
  });
  await step('canales independientes y confirmación repetida sin duplicados ni ISAPI adicional',async()=>{
   const channels=await inventory.channels(current.id);assert.equal(channels.length,16);assert.ok(channels.every(c=>c.camera_device_id===null&&c.last_checked_at===null&&c.last_video_state==='unverified'));assert.ok(channels.every(c=>!before.dvr_channels.some(old=>old.id===c.id)));const count=calls.length,again=await post('/devices/'+old.id+'/replace',{preview_id:preview.preview_id,name:'IGNORADO',confirm:'REPLACE_DVR'});assert.equal(again.status,201);assert.equal((await again.json()).device.id,current.id);assert.equal(calls.length,count);assert.equal((await pool.query('SELECT count(*)::int n FROM device_registrations WHERE previous_device_id=$1',[old.id])).rows[0].n,1);await assert.rejects(()=>inventory.create({branch_number:64,name:'DUPLICADO',device_type:'dvr',ip_address:'203.0.113.14',port:80,protocol:'http'}),e=>e.code==='23505');
  });
  await step('ejecuta ambos diagnósticos manuales del nuevo desde los botones reales',async()=>{
   await page.locator('#diagnostic-run').click();await page.waitForFunction(()=>!document.getElementById('diagnostic-run').disabled);assert.equal((await diagnostics.history(current.id)).total,1);assert.equal(await page.locator('#diagnostic-channel-list tr').count(),16);await page.locator('#recordings-period').selectOption('24h');await page.locator('#recordings-run').click();await page.waitForFunction(()=>!document.getElementById('recordings-run').disabled);assert.equal((await diagnostics.recordingHistory(current.id)).total,1);assert.equal(await page.locator('#recordings-channel-list tr').count(),16);assert.match(await page.locator('#recordings-summary').innerText(),/confirmada: 0.*encontradas: 1.*sin última confirmada: 15/);await page.locator('#diagnostic-history').click();await page.waitForFunction(()=>!document.getElementById('diagnostic-history').disabled);assert.match(await page.locator('#diagnostic-date').innerText(),/Histórico/);await page.locator('#recordings-history').click();await page.waitForFunction(()=>!document.getElementById('recordings-history').disabled);assert.match(await page.locator('#recordings-date').innerText(),/Histórico/);
  });
  await step('consulta histórica del anterior conserva sus cuatro canales, señal e incidencias',async()=>{
   await page.locator('#device-list button[data-device-id="'+old.id+'"]').click();await title('DVR ANTERIOR FICTICIO');assert.match(await page.locator('#device-facts').innerText(),/Reemplazado/);assert.equal(await page.locator('#diagnostic-run').isDisabled(),true);assert.equal(await page.locator('#recordings-run').isDisabled(),true);assert.equal(await page.locator('#device-edit').isDisabled(),true);await page.locator('#diagnostic-history').click();await page.waitForFunction(()=>!document.getElementById('diagnostic-history').disabled);assert.equal(await page.locator('#diagnostic-channel-list tr').count(),4);assert.match(await page.locator('#diagnostic-notes').innerText(),/método ISAPI compatible con este modelo/);await page.locator('#recordings-history').click();await page.waitForFunction(()=>!document.getElementById('recordings-history').disabled);assert.equal(await page.locator('#recordings-channel-list tr').count(),4);assert.deepEqual(await oldHistory(),before);assert.equal((await diagnostics.history(old.id)).total,2);assert.equal((await diagnostics.recordingHistory(old.id)).total,1);
  });
  await step('sin secretos persistidos en cliente, sin monitoreo y sin errores JavaScript',async()=>{
   assert.equal(await page.evaluate(()=>localStorage.length),1);assert.equal(await page.evaluate(()=>sessionStorage.length),0);assert.equal(await page.locator('#inventory-token').inputValue(),'');assert.equal(await page.locator('#detection-password').inputValue(),'');assert.ok((await pool.query('SELECT enabled FROM branches')).rows.every(b=>!b.enabled));assert.ok((await pool.query('SELECT enabled FROM devices')).rows.every(d=>!d.enabled));assert.deepEqual(pageErrors,[]);
   if(process.env.REPLACEMENT_ARTIFACTS_DIR){await mkdir(process.env.REPLACEMENT_ARTIFACTS_DIR,{recursive:true});await page.screenshot({path:path.join(process.env.REPLACEMENT_ARTIFACTS_DIR,'replacement-history.png'),fullPage:true});}
  });
  await step('Panel general en Edge: lecturas manuales/periódicas, filtros y accesos sin ISAPI ni mutaciones',async()=>{
   const tables=['branches','devices','dvr_channels','checks','incidents','incident_events','device_monitoring','monitoring_audit','monitoring_control','notifications','notification_read_audit','notification_incident_scope','device_manual_isapi_targets','device_credentials','device_registrations'];
   async function snapshot(){const result={};for(const table of tables)result[table]=(await pool.query('SELECT to_jsonb(t) AS value FROM '+table+' t ORDER BY to_jsonb(t)::text')).rows;return result;}
   const beforePanel=await snapshot(),beforeCalls=calls.length,reads=[];assert.equal(monitoring.runtime().active,false);
   const capture=request=>{if(request.url().startsWith(apiOrigin+'/api/'))reads.push({method:request.method(),url:request.url()});};page.on('request',capture);
   const idle=()=>page.waitForFunction(()=>document.getElementById('dashboard').getAttribute('aria-busy')==='false');
   await page.locator('#dashboard-tab').click();await idle();await page.locator('#server-settings').evaluate(e=>e.open=false);await page.locator('#dashboard-branch-browser').evaluate(e=>e.open=true);assert.match(await page.locator('#dashboard-runtime').innerText(),/(?:deshabilitado|pausado)/);assert.equal(await page.locator('#dashboard-count-branches').innerText(),'4');assert.match(await page.locator('#dashboard-list').innerText(),/Monitoreo deshabilitado/);
   await page.locator('#dashboard-refresh').click();await idle();
   const periodic=page.waitForResponse(response=>response.url().startsWith(apiOrigin+'/api/dashboard?')&&response.request().method()==='GET',{timeout:40000});await periodic;await idle();
   await page.locator('#dashboard-branch').selectOption('64');await idle();await page.locator('#dashboard-incidents').selectOption('active');await idle();assert.equal(await page.locator('#dashboard-list tr').count(),1);
   if(process.env.REPLACEMENT_ARTIFACTS_DIR)await page.screenshot({path:path.join(process.env.REPLACEMENT_ARTIFACTS_DIR,'dashboard-wide.png'),fullPage:true});
   await page.setViewportSize({width:390,height:844});assert.equal(await page.evaluate(()=>document.documentElement.scrollWidth<=innerWidth),true);
   if(process.env.REPLACEMENT_ARTIFACTS_DIR)await page.screenshot({path:path.join(process.env.REPLACEMENT_ARTIFACTS_DIR,'dashboard-mobile.png'),fullPage:true});await page.setViewportSize({width:1280,height:960});
   await page.locator('[data-dashboard-branch="64"]').click();await idle();assert.equal(await page.locator('#dashboard-device-list tr').count(),2);assert.match(await page.locator('#dashboard-device-list').innerText(),/DVR NUEVO FICTICIO/);assert.match(await page.locator('#dashboard-device-list').innerText(),/Con problemas/);
   await page.locator('[data-dashboard-device="'+current.id+'"]').click();await title('DVR NUEVO FICTICIO');assert.equal(calls.length,beforeCalls);
   await page.locator('#dashboard-tab').click();await idle();await page.locator('[data-dashboard-device-incidents="'+current.id+'"]').click();await page.waitForFunction(()=>document.getElementById('incidents').getAttribute('aria-busy')==='false');assert.match(await page.locator('#incidents-device-label').innerText(),/DVR NUEVO FICTICIO/);assert.match(await page.locator('#incidents-message').innerText(),/No hay incidencias/);assert.ok(reads.some(r=>r.url.includes('device_id='+current.id)));
   await page.locator('#dashboard-tab').click();await idle();await page.locator('[data-dashboard-incidents="64"]').click();await page.waitForFunction(()=>document.getElementById('incidents').getAttribute('aria-busy')==='false');assert.match(await page.locator('#incidents-list').innerText(),/DVR ANTERIOR FICTICIO.*Reemplazado/);
   page.removeListener('request',capture);assert.ok(reads.length>=8&&reads.every(r=>r.method==='GET'));assert.equal(calls.length,beforeCalls);assert.equal(monitoring.runtime().active,false);assert.deepEqual(await snapshot(),beforePanel);assert.deepEqual(pageErrors,[]);
   await page.locator('#devices-tab').click();await page.waitForFunction(()=>document.getElementById('devices').getAttribute('aria-busy')==='false');
  });
  await step('configura monitoreo desde Edge con autorizaciones explícitas y guarda historia automática',async()=>{
   await page.locator('#device-list button[data-device-id="'+current.id+'"]').click();await title('DVR NUEVO FICTICIO');
   const settled=()=>page.waitForFunction(()=>document.getElementById('monitoring-panel').getAttribute('aria-busy')==='false');
   await page.locator('#monitoring-refresh').click();await settled();assert.match(await page.locator('#monitoring-status').innerText(),/(?:deshabilitado|pausado).*15 min/);assert.equal(monitoring.runtime().active,false);
   await page.locator('#monitoring-branch').click();await settled();assert.equal((await monitoring.status(current.id)).monitoring.branch_enabled,true);assert.equal(monitoring.runtime().active,false);
   await page.locator('#monitoring-enabled').check();await page.locator('#monitoring-save').click();await settled();assert.equal((await monitoring.status(current.id)).monitoring.device_enabled,true);assert.equal(monitoring.runtime().active,false);
   await page.locator('#monitoring-runtime').click();await settled();assert.equal(monitoring.runtime().active,true);
   const searches=calls.filter(c=>c.endpoint===PATHS.search).length;
   await forceAutomatic(current.id);assert.ok((await monitoring.status(current.id)).monitoring.last_checked_at);
   await page.locator('#monitoring-refresh').click();await settled();assert.match(await page.locator('#monitoring-status').innerText(),/Monitoreo habilitado/);assert.doesNotMatch(await page.locator('#monitoring-status').innerText(),/Sin verificar/);
   await page.locator('#diagnostic-history').click();await page.waitForFunction(()=>!document.getElementById('diagnostic-history').disabled);assert.match(await page.locator('#diagnostic-date').innerText(),/Histórico.*Automática/);assert.equal(await page.locator('#diagnostic-channel-list tr').count(),16);assert.equal(calls.filter(c=>c.endpoint===PATHS.search).length,searches);assert.deepEqual(await oldHistory(),before);assert.deepEqual(pageErrors,[]);
  });
  await step('incidencias reales en interfaz: dos fallas, seguimiento, filtros y recuperación confirmada',async()=>{
   await forceAutomatic(current.id);
   const incident=(await pool.query("SELECT * FROM incidents WHERE device_id=$1 AND origin='automatic' AND status='open'",[current.id])).rows[0];assert.ok(incident);assert.equal(incident.problem_type,'signal');
   const idle=()=>page.waitForFunction(()=>document.getElementById('incidents').getAttribute('aria-busy')==='false');
   await page.locator('#incidents-tab').click();if(!await page.locator('#incidents-history-browser').evaluate(e=>e.open))await page.locator('#incidents-history-browser > summary').click();await idle();assert.equal(await page.locator('#devices').isVisible(),false);
   for(const [id,value]of [['incidents-branch','64'],['incidents-type','signal'],['incidents-origin','automatic'],['incidents-status','open']]){await page.locator('#'+id).selectOption(value);await idle();}
   assert.equal(await page.locator('#incidents-list tr').count(),1);assert.match(await page.locator('#incidents-list').innerText(),/Canal 08.*Cámara sin señal.*Automática.*Abierta/s);
   await page.locator('[data-incident-id="'+incident.id+'"]').click();await idle();assert.match(await page.locator('#incident-events').innerText(),/Apertura confirmada/);
   await page.locator('#incident-state').selectOption('acknowledged');await page.locator('#incident-note').fill('Seguimiento ficticio desde Edge');await page.locator('#incident-save').click();await idle();assert.match(await page.locator('#incident-events').innerText(),/En seguimiento/);
   cameraSignalMissing=false;
   for(let n=0;n<2;n++){await forceAutomatic(current.id);if(n===0)assert.equal((await pool.query('SELECT status FROM incidents WHERE id=$1',[incident.id])).rows[0].status,'acknowledged');}
   assert.equal((await pool.query('SELECT status FROM incidents WHERE id=$1',[incident.id])).rows[0].status,'resolved');
   await page.locator('#incidents-refresh').click();await idle();assert.match(await page.locator('#incidents-message').innerText(),/No hay incidencias/);
   await page.locator('#incidents-status').selectOption('resolved');await idle();await page.locator('[data-incident-id="'+incident.id+'"]').click();await idle();assert.match(await page.locator('#incident-events').innerText(),/Recuperación confirmada/);assert.equal(await page.locator('#incident-save').isDisabled(),true);assert.deepEqual(await oldHistory(),before);assert.deepEqual(pageErrors,[]);
   if(process.env.REPLACEMENT_ARTIFACTS_DIR)await page.screenshot({path:path.join(process.env.REPLACEMENT_ARTIFACTS_DIR,'incidents-history.png'),fullPage:true});
  });
  await step('campana real: avisos 2/2, actualización periódica, filtros, lectura y reapertura de aplicación',async()=>{
   const n=calls.length,checks=(await pool.query('SELECT count(*)::int n FROM checks')).rows[0].n;
   // Se espera el pulso real de notificaciones, sin hacer clic en actualizar.
   await page.waitForFunction(()=>document.getElementById('notifications-count').textContent==='3',null,{timeout:40000});
   await page.locator('#notifications-bell').click();const idle=()=>page.waitForFunction(()=>document.getElementById('notifications').getAttribute('aria-busy')==='false');await idle();
   assert.equal(await page.locator('#notifications-list tr').count(),3);assert.match(await page.locator('#notifications-list').innerText(),/Canal 08/);assert.match(await page.locator('#notifications-list').innerText(),/Recuperación confirmada/);assert.match(await page.locator('#notifications-list').innerText(),/En seguimiento/);assert.match(await page.locator('#notifications-list').innerText(),/Abierta/);
   assert.equal((await pool.query('SELECT count(*)::int n FROM notification_read_audit')).rows[0].n,0);
   await page.locator('[data-notification-read]').first().click();await idle();assert.equal(await page.locator('#notifications-count').innerText(),'2');
   await page.locator('#notifications-type').selectOption('hdd');await idle();assert.match(await page.locator('#notifications-message').innerText(),/No hay notificaciones/);assert.equal(await page.locator('#notifications-count').innerText(),'2');
   await page.locator('#notifications-type').selectOption('signal');await idle();await page.locator('#notifications-branch').selectOption('64');await idle();await page.locator('#notifications-read').selectOption('unread');await idle();assert.equal(await page.locator('#notifications-list tr').count(),2);
   await page.locator('#notifications-read-all').click();await idle();assert.equal(await page.locator('#notifications-count').innerText(),'0');assert.equal((await pool.query('SELECT count(*)::int n FROM notification_read_audit')).rows[0].n,3);
   await page.locator('#notifications-read').selectOption('read');await idle();assert.equal(await page.locator('#notifications-list tr').count(),3);
   await page.locator('#notifications-from').fill('2099-01-01');await idle();assert.match(await page.locator('#notifications-message').innerText(),/No hay notificaciones/);await page.locator('#notifications-from').fill('');await idle();
   if(process.env.REPLACEMENT_ARTIFACTS_DIR)await page.screenshot({path:path.join(process.env.REPLACEMENT_ARTIFACTS_DIR,'notifications-history.png'),fullPage:true});
   await page.setViewportSize({width:390,height:844});assert.equal(await page.evaluate(()=>document.documentElement.scrollWidth<=innerWidth),true);await page.setViewportSize({width:1280,height:960});
   await page.locator('[data-notification-incident]').first().click();await page.waitForFunction(()=>document.getElementById('incidents').getAttribute('aria-busy')==='false'&&!document.getElementById('incident-detail').hidden);assert.match(await page.locator('#incident-events').innerText(),/Recuperación confirmada/);
   await page.reload();await page.waitForFunction(()=>document.getElementById('server-status').dataset.state==='connected');await page.locator('#devices-tab').click();await page.waitForFunction(()=>document.getElementById('devices').getAttribute('aria-busy')==='false');
   await page.locator('details.admin-panel > summary').click();await page.locator('#inventory-token').fill(token);await page.locator('#inventory-auth-form button[type=submit]').click();await page.waitForFunction(()=>document.getElementById('notifications-count').textContent==='0');
   await page.locator('#notifications-bell').click();await idle();assert.equal(await page.locator('#notifications-list tr').count(),3);assert.match(await page.locator('#notifications-list').innerText(),/Leída/);await page.locator('#notifications-close').click();
   assert.equal(calls.length,n);assert.equal((await pool.query('SELECT count(*)::int n FROM checks')).rows[0].n,checks);assert.equal(await page.evaluate(()=>localStorage.length),1);assert.equal(await page.evaluate(()=>sessionStorage.length),0);assert.deepEqual(pageErrors,[]);
  });
  await step('Edge conserva pausa y activación después de reiniciar el backend; Panel general refleja PostgreSQL',async()=>{
   const settled=()=>page.waitForFunction(()=>document.getElementById('monitoring-panel').getAttribute('aria-busy')==='false');
   async function restartBackend(){
    await monitoring.stop();await new Promise(r=>api.close(r));
    monitoring=createMonitoringService(pool,{securityCheck:async()=>{},startupDelayMs:0,dispatchSpacingMs:0,diagnosticService:diagnostics,heartbeatMs:10});await monitoring.start();
    api=createApp({database:pool,allowedOrigins:[uiOrigin],inventoryAdmin:createInventoryAdmin({tokenHash:createHash('sha256').update(token).digest('hex'),production:false}),discoveryService:discovery,diagnosticService:diagnostics,monitoringService:monitoring}).listen(Number(new URL(apiOrigin).port),'127.0.0.1');await new Promise(r=>api.once('listening',r));
   }
   const n=calls.length;
   await page.locator('#devices-tab').click();await page.waitForFunction(()=>document.getElementById('devices').getAttribute('aria-busy')==='false');
   await page.locator('#device-list button[data-device-id="'+current.id+'"]').click();await title('DVR NUEVO FICTICIO');await page.locator('#monitoring-refresh').click();await settled();
   assert.match(await page.locator('#monitoring-runtime').innerText(),/Pausar/);
   await page.locator('#monitoring-runtime').click();await settled();assert.equal((await monitoring.getRuntime()).status,'paused');
   await restartBackend();await page.locator('#monitoring-refresh').click();await settled();assert.match(await page.locator('#monitoring-status').innerText(),/pausado/);
   await page.locator('#dashboard-tab').click();await page.waitForFunction(()=>document.getElementById('dashboard').getAttribute('aria-busy')==='false');assert.match(await page.locator('#dashboard-runtime').innerText(),/pausado/);
   await page.locator('#devices-tab').click();await title('DVR NUEVO FICTICIO');await page.locator('#monitoring-refresh').click();await settled();await page.locator('#monitoring-runtime').click();await settled();assert.equal((await monitoring.getRuntime()).active,true);
   await restartBackend();await page.locator('#monitoring-refresh').click();await settled();assert.match(await page.locator('#monitoring-runtime').innerText(),/Pausar/);assert.match(await page.locator('#monitoring-status').innerText(),/Monitoreo habilitado/);
   await page.locator('#dashboard-tab').click();await page.waitForFunction(()=>document.getElementById('dashboard').getAttribute('aria-busy')==='false');assert.match(await page.locator('#dashboard-runtime').innerText(),/activo/);
   assert.equal(calls.length,n);assert.deepEqual(pageErrors,[]);
   if(process.env.REPLACEMENT_ARTIFACTS_DIR)await page.screenshot({path:path.join(process.env.REPLACEMENT_ARTIFACTS_DIR,'monitoring-persistent.png'),fullPage:true});
  });
  await step('6516: administrador registra 65 sucursales desde Edge sin equipos ni sondeos nuevos',async()=>{
   await page.locator('#devices-tab').click();await page.waitForFunction(()=>document.getElementById('devices').getAttribute('aria-busy')==='false');
   const panel=page.locator('details.admin-panel');if(!await panel.evaluate(el=>el.open))await panel.locator('summary').click();
   await page.waitForFunction(()=>!document.getElementById('inventory-register-branches').disabled);
   const original=(await pool.query('SELECT number,name,enabled FROM branches ORDER BY number')).rows,devicesBefore=Number((await pool.query('SELECT count(*) n FROM devices')).rows[0].n),beforeCalls=calls.length;
   acceptDialog=true;await page.locator('#inventory-register-branches').click();
   await page.waitForFunction(()=>document.querySelectorAll('#device-branch option').length===65&&!document.getElementById('inventory-register-branches').disabled);
   await page.locator('#inventory-register-branches').click();await page.waitForFunction(()=>document.getElementById('devices').getAttribute('aria-busy')==='false'&&!document.getElementById('inventory-register-branches').disabled);
   assert.equal((await pool.query('SELECT count(*)::int n FROM branches')).rows[0].n,65);
   for(const b of original)assert.deepEqual((await pool.query('SELECT number,name,enabled FROM branches WHERE number=$1',[b.number])).rows[0],b);
   assert.equal(Number((await pool.query('SELECT count(*) n FROM devices')).rows[0].n),devicesBefore);assert.equal(calls.length,beforeCalls);
  });
  await step('cerrar el cliente no detiene el backend; otra instancia recupera la activación persistida',async()=>{
   await browser.close();browser=null;
   const count=async()=>Number((await pool.query("SELECT count(*) n FROM checks WHERE device_id=$1 AND check_type='automatic_isapi' AND finished_at IS NOT NULL",[current.id])).rows[0].n),beforeCount=await count();
   await pool.query("UPDATE device_monitoring SET next_due_at=now()-interval '1 second' WHERE device_id=$1",[current.id]);
   for(let n=0;n<200&&await count()===beforeCount;n++)await new Promise(r=>setTimeout(r,10));assert.equal(await count(),beforeCount+1);
   await monitoring.stop();const restarted=createMonitoringService(pool,{securityCheck:async()=>{},startupDelayMs:0,dispatchSpacingMs:0,diagnosticService:diagnostics});try{assert.equal((await restarted.getRuntime()).active,true);const n=calls.length;await restarted.tick();assert.equal(calls.length,n);}finally{await restarted.stop();}
  });
 }finally{await monitoring?.stop();if(browser)await browser.close();if(api)await new Promise(r=>api.close(r));if(ui)await new Promise(r=>ui.close(r));if(pool)await pool.end();await admin.query('DROP SCHEMA IF EXISTS '+schema+' CASCADE');await admin.end();}
});

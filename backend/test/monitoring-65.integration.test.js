import test from 'node:test';
import assert from 'node:assert/strict';
import {randomUUID,randomBytes,createHash} from 'node:crypto';
import {readFile,readdir} from 'node:fs/promises';
import pg from 'pg';
import runner from '../scripts/test-replacement.cjs';
import {getDatabaseConfig} from '../src/config/env.js';
import {createApp} from '../src/app.js';
import {createInventoryAdmin} from '../src/inventory/admin.js';
import {createMonitoringService} from '../src/monitoring/service.js';
import {createDiagnosticService} from '../src/diagnostics/service.js';
import {createCredentialStore} from '../src/diagnostics/credentials.js';
import {runHikvisionDiagnostic} from '../src/adapters/recorders/hikvision/index.js';
import {PATHS} from '../src/adapters/recorders/hikvision/transport.js';
import {DiagnosticError} from '../src/diagnostics/errors.js';

test('6516: 65 sucursales, multiples DVR, diagnosticos individuales y concurrencia global',{skip:process.env.TEST_REPLACEMENT_E2E!=='1',timeout:180000},async t=>{
 const config=getDatabaseConfig();runner.assertTestDatabase(config.database);assert.equal(config.database,process.env.REPLACEMENT_TEST_DATABASE);assert.equal(config.host,'127.0.0.1');
 const admin=new pg.Pool({...config,max:1}),schema='scale6516_'+randomUUID().replaceAll('-',''),token=randomBytes(32).toString('base64url'),key=randomBytes(32);
 let pool,server;const instances=[],devices=[],targets=[],byId=new Map(),calls=[];let active=0,peak=0,gate=null,releaseGate;
 const until=async fn=>{for(let i=0;i<1000;i++){if(await fn())return;await new Promise(r=>setTimeout(r,5));}assert.fail('Timeout esperando fixture');};
 try{
  await admin.query('SELECT pg_advisory_lock(724153,53)');await admin.query('CREATE SCHEMA '+schema);pool=new pg.Pool({...config,max:5,options:'-c search_path='+schema+',pg_catalog'});
  for(const name of (await readdir(new URL('../../database/migrations/',import.meta.url))).filter(n=>/^\d+_.*\.sql$/.test(n)).sort())await pool.query(await readFile(new URL('../../database/migrations/'+name,import.meta.url),'utf8'));
  const store=createCredentialStore(pool,{keyProvider:async()=>key});
  const diagnostics=createDiagnosticService(pool,{securityCheck:async()=>{},targets:()=>targets,discoveryTargets:()=>[],credentialStore:store,
   runAdapter:async options=>{active++;peak=Math.max(peak,active);try{return await runHikvisionDiagnostic(options);}finally{active--; }},
   transportFactory:(target,credentials,{signal}={})=>({async get(endpoint){
    const d=byId.get(String(target.deviceId));assert.ok(d);assert.equal(target.ip,d.ip_address);assert.equal(credentials.password,'FAKE_ONLY_6516');calls.push({device:String(d.id),endpoint});
    if(endpoint===PATHS.info&&gate)await new Promise((resolve,reject)=>{const abort=()=>{signal.removeEventListener('abort',abort);reject(new DiagnosticError('timeout','Fixture interrumpido'));};signal.addEventListener('abort',abort,{once:true});gate.then(()=>{signal.removeEventListener('abort',abort);resolve();});if(signal.aborted)abort();});
    await new Promise(r=>setTimeout(r,2));
    if(endpoint===PATHS.info)return {authenticated:true,body:'<DeviceInfo><model>SIMULATED-6516</model></DeviceInfo>'};
    if(endpoint===PATHS.channels)return {body:JSON.stringify({ChanStatus:Array.from({length:d.channel_capacity},(_,i)=>({chanNo:i+1,online:1,signal:0,record:0}))})};
    if(endpoint===PATHS.storage)return {body:'<HDDList><hdd><id>1</id><status>normal</status><freeSpace>0</freeSpace></hdd></HDDList>'};
    assert.fail('Consulta no prevista '+endpoint);
   },search(){assert.fail('No se buscan grabaciones automaticamente');},async searchLogs(body){assert.match(body,/<maxResults>100<\/maxResults>/);calls.push({device:String(target.deviceId),endpoint:PATHS.logSearch});return {authenticated:true,body:'<CMSearchResult><responseStatus>true</responseStatus><responseStatusStrg>NO MATCHES</responseStatusStrg><numOfMatches>0</numOfMatches><matchList/></CMSearchResult>'};}})});
  const options={diagnosticService:diagnostics,securityCheck:async()=>{},startupDelayMs:0,dispatchSpacingMs:0,heartbeatMs:60000};
  const first=createMonitoringService(pool,options),second=createMonitoringService(pool,options),third=createMonitoringService(pool,options);instances.push(first,second,third);
  server=createApp({database:pool,allowedOrigins:['http://tauri.localhost'],inventoryAdmin:createInventoryAdmin({production:false,tokenHash:createHash('sha256').update(token).digest('hex')}),diagnosticService:diagnostics,monitoringService:first}).listen(0,'127.0.0.1');await new Promise(r=>server.once('listening',r));
  const base='http://127.0.0.1:'+server.address().port;
  const api=(url,{method='GET',body,authorized=true}={})=>fetch(base+'/api'+url,{method,headers:{Origin:'http://tauri.localhost',...(authorized?{Authorization:'Bearer '+token}:{}),...(body?{'Content-Type':'application/json'}:{})},body:body?JSON.stringify(body):undefined});
  const setup={method:'POST',body:{confirm:'REGISTER_BRANCHES_01_65'}};
  await t.test('registro administrativo idempotente de 65 sucursales, sin habilitar ni equipos',async()=>{
   assert.equal((await api('/inventory/branches',{...setup,authorized:false})).status,401);
   assert.equal((await api('/inventory/branches',{method:'POST',body:{confirm:'NO'}})).status,400);
   await pool.query("UPDATE branches SET name='NOMBRE EXISTENTE' WHERE number=35");
   let r=await api('/inventory/branches',setup);assert.equal(r.status,200);assert.equal((await r.json()).created_count,63);
   r=await api('/inventory/branches',setup);assert.equal((await r.json()).created_count,0);
   const rows=(await pool.query('SELECT * FROM branches ORDER BY number')).rows;assert.equal(rows.length,65);assert.ok(rows.every(b=>!b.enabled));assert.equal(rows.find(b=>b.number===35).name,'NOMBRE EXISTENTE');assert.equal(calls.length,0);
  });
  await t.test('registro y consulta API de un DVR por sucursal y un segundo DVR sin duplicados',async()=>{
   for(let branch=1;branch<=65;branch++){
    const body={branch_number:branch,name:'DVR FICTICIO '+branch,device_type:'dvr',manufacturer:'Hikvision',model:'SIMULATED',ip_address:'192.0.2.'+branch,protocol:'https',port:443,channel_capacity:[4,8,16][branch%3]};
    const r=await api('/devices',{method:'POST',body});assert.equal(r.status,201);const d=(await r.json()).device;devices.push(d);byId.set(String(d.id),d);targets.push({device_id:d.id,ip:d.ip_address,port:443,protocol:'https'});
    await diagnostics.configureCredentials(d.id,{username:'fixture',password:'FAKE_ONLY_6516'});
   }
   const body={branch_number:65,name:'Segundo DVR FICTICIO',device_type:'dvr',manufacturer:'Hikvision',ip_address:'192.0.2.200',protocol:'https',port:443,channel_capacity:8};
   assert.equal((await api('/devices',{method:'POST',body})).status,201);assert.equal((await api('/devices',{method:'POST',body})).status,409);
   const rows=await (await api('/devices?branch_number=65')).json();assert.equal(rows.total,2);assert.equal(calls.length,0);
   const all=await (await api('/devices?limit=100')).json();assert.equal(all.total,66);assert.ok(all.devices.every(d=>!d.enabled));
  });
  await t.test('diagnostico manual individual de los 65, canales variables e historial sin secretos',async()=>{
   for(const d of devices){const r=await api('/devices/'+d.id+'/diagnostics',{method:'POST',body:{confirm:'RUN_MANUAL_ISAPI'}});assert.equal(r.status,200);const result=await r.json();assert.equal(String(result.check.device_id),String(d.id));assert.equal(result.check.details.channels.length,d.channel_capacity);assert.equal(result.check.details.storage.state,'normal');assert.doesNotMatch(JSON.stringify(result),/FAKE_ONLY_6516|ciphertext|auth_tag/);const history=await (await api('/devices/'+d.id+'/checks')).json();assert.equal(history.total,1);}
   assert.equal(Number((await pool.query("SELECT count(*) n FROM checks WHERE check_type='manual_isapi'")).rows[0].n),65);
  });
  await t.test('editar no borra historial, habilitacion separada y pausa preservan estados previos',async()=>{
   const d=devices[0],history=await diagnostics.history(d.id);assert.equal((await api('/devices/'+d.id,{method:'PATCH',body:{model:'MODELO EDITADO FICTICIO'}})).status,200);assert.deepEqual(await diagnostics.history(d.id),history);
   assert.equal((await first.getRuntime()).active,false);assert.equal((await pool.query('SELECT enabled FROM monitoring_control WHERE id=1')).rows[0].enabled,false);
   for(const device of devices){await first.configureBranch(device.branch_number,{confirm:'CONFIGURE_MONITORING',enabled:true});await first.configureDevice(device.id,{confirm:'CONFIGURE_MONITORING',enabled:true,interval_seconds:900});}
   await pool.query("UPDATE device_monitoring SET next_due_at=now()-interval '1 second'");await first.setRuntime(true);
  });
  await t.test('dos trabajos simultaneos entre instancias; tercero bloqueado y pausa remota cancela ambos',async()=>{
   gate=new Promise(r=>releaseGate=r);const a=first.tick();await until(()=>active===1);const b=second.tick();await until(()=>active===2);
   await third.tick();assert.equal(active,2);assert.equal(Number((await pool.query('SELECT count(*) n FROM device_monitoring WHERE lease_until>now()')).rows[0].n),2);assert.equal(peak,2);
   await third.setRuntime(false);await Promise.all([first.tick(),second.tick(),a,b]);assert.equal(active,0);releaseGate();gate=null;assert.equal((await first.getRuntime()).active,false);
  });
  await t.test('65 trabajos automaticos con tres instancias, sin duplicados y pool cinco',async()=>{
   await pool.query("UPDATE device_monitoring SET next_due_at=now()-interval '1 second'");await first.setRuntime(true);const deadline=Date.now()+120000,logCallsBefore=calls.filter(c=>c.endpoint===PATHS.logSearch).length;
   const count=async()=>Number((await pool.query("SELECT count(*) n FROM checks WHERE check_type='automatic_isapi' AND status='ok'")).rows[0].n);
   while(Date.now()<deadline&&await count()<65){await Promise.all([first.tick(),second.tick(),third.tick()]);await new Promise(r=>setTimeout(r,10));}
   assert.equal(await count(),65,'los 65 trabajos deben finalizar dentro del plazo acotado');assert.equal(peak,2);assert.ok(calls.filter(c=>c.endpoint===PATHS.logSearch).length>=logCallsBefore+65,'cada comprobación automática debe ejecutar la consulta HDD de logs autorizada');
   const duplicates=(await pool.query("SELECT device_id,count(*)::int n FROM checks WHERE check_type='automatic_isapi' AND status='ok' GROUP BY device_id")).rows;assert.equal(duplicates.length,65);assert.ok(duplicates.every(d=>d.n===1));
   const before=calls.length;await Promise.all(instances.map(s=>s.tick()));assert.equal(calls.length,before);
  });
  await t.test('desactivar DVR evita automaticos y mantiene detalle e historial manual',async()=>{
   const id=devices[0].id;await first.configureDevice(id,{confirm:'CONFIGURE_MONITORING',enabled:false,interval_seconds:900});await pool.query("UPDATE device_monitoring SET next_due_at=now()-interval '1 second' WHERE device_id=$1",[id]);const before=calls.length;await first.tick();assert.equal(calls.length,before);
   const detail=await (await api('/devices/'+id)).json();assert.equal(detail.device.enabled,false);assert.ok((await diagnostics.history(id)).total>=2);assert.equal((await api('/devices/'+id+'/diagnostics',{method:'POST',body:{confirm:'RUN_MANUAL_ISAPI'}})).status,200);
   await first.setRuntime(false);assert.equal((await pool.query('SELECT enabled FROM monitoring_control WHERE id=1')).rows[0].enabled,false);
  });
 }finally{
  releaseGate?.();for(const service of instances)await service.stop();if(server)await new Promise(r=>server.close(r));if(pool)await pool.end();await admin.query('DROP SCHEMA IF EXISTS '+schema+' CASCADE');await admin.query('SELECT pg_advisory_unlock(724153,53)');await admin.end();
 }
});

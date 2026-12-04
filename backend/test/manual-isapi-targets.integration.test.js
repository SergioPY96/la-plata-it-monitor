import test from 'node:test';
import assert from 'node:assert/strict';
import {randomUUID,createHash} from 'node:crypto';
import {readFile} from 'node:fs/promises';
import pg from 'pg';
import {createPool} from '../src/db/pool.js';
import {getDatabaseConfig} from '../src/config/env.js';
import {createInventoryService} from '../src/inventory/service.js';
import {createDiscoveryService} from '../src/inventory/discovery.js';
import {createCredentialStore} from '../src/diagnostics/credentials.js';
import {createDiagnosticService} from '../src/diagnostics/service.js';
import {PATHS} from '../src/adapters/recorders/hikvision/transport.js';
import {parsePayload} from '../src/adapters/recorders/hikvision/parse.js';
import {createApp} from '../src/app.js';
import {createInventoryAdmin} from '../src/inventory/admin.js';

test('registro habilita ambos diagnósticos manuales sin listas por ID',{skip:process.env.TEST_DIAGNOSTICS_POSTGRES!=='1'},async t=>{
 const schema='manual_targets_test_'+randomUUID().replaceAll('-',''),admin=createPool();let pool,server;
 try{
  await admin.query('SELECT pg_advisory_lock(724153,53)');await admin.query('CREATE SCHEMA '+schema);pool=new pg.Pool({...getDatabaseConfig(),max:10,options:'-c search_path='+schema+',pg_catalog'});
  for(const file of ['001_initial_schema.sql','002_pilot_branches.sql','003_device_inventory.sql','004_channel_signal_present.sql','005_device_replacements.sql','006_manual_isapi_targets.sql'])await pool.query(await readFile(new URL('../../database/migrations/'+file,import.meta.url),'utf8'));
  await pool.query("INSERT INTO branches(number,name) VALUES(26,'Sucursal simulada 26')");
  const inventory=createInventoryService(pool),store=createCredentialStore(pool,{keyProvider:async()=>Buffer.alloc(32,62)}),calls=[];
  const specs=[{number:35,ip:'172.168.135.8',port:80,protocol:'http',count:4,model:'DS-7104HGHI-F1',manufacturer:'Hangzhou Hikvision Digital Technology Co., Ltd.'},{number:65,ip:'172.168.165.8',port:443,protocol:'https',count:4,model:'DS-7104HGHI-M1/T',manufacturer:'Hikvision'},{number:26,ip:'172.168.126.8',port:443,protocol:'https',count:16,model:'DS-7116HGHI-K1',manufacturer:'Hikvision'}];
  let approved=specs.map(s=>({branch_number:s.number,ip:s.ip,port:s.port,protocol:s.protocol,...(s.protocol==='http'?{allow_insecure_http:true}:{})}));
  const transportFactory=(target,credentials)=>{const s=specs.find(s=>s.ip===target.ip);assert.equal(credentials.password,'SIMULATED_NEW');return {async get(path){calls.push({id:target.deviceId,path,protocol:target.protocol});
   if(path===PATHS.info)return {authenticated:true,body:JSON.stringify({DeviceInfo:{manufacturer:s.manufacturer,model:s.model,firmwareVersion:'V4.30.301'}})};
   if(path===PATHS.channels)return {authenticated:true,body:JSON.stringify({ChanStatus:Array.from({length:s.count},(_,i)=>({chanNo:i+1,online:1,signal:0,record:1}))})};
   if(path===PATHS.time)return {body:'<Time><localTime>2026-10-27T15:00:00Z</localTime><timeZone>UTC</timeZone></Time>'};
   return {body:'<HDDList><hdd><id>1</id><status>normal</status><freeSpace>0</freeSpace></hdd></HDDList>'};
  },async search(body){calls.push({id:target.deviceId,path:PATHS.search,protocol:target.protocol});const q=parsePayload(body).CMSearchDescription,track=q.trackList?.trackID??q.trackIDList?.trackID;return {body:JSON.stringify({CMSearchResult:{searchID:q.searchID,responseStatus:true,responseStatusStrg:'OK',numOfMatches:1,matchList:{searchMatchItem:{trackID:track,timeSpan:{startTime:'2026-10-27T14:59:00Z',endTime:'2026-10-27T14:59:30Z'},mediaSegmentDescriptor:{contentType:'video'}}}}})};}};};
  const options={targets:()=>approved,credentialStore:store,keyProvider:async()=>Buffer.alloc(32,62),transportFactory};
  const discovery=createDiscoveryService(pool,options),diagnostics=createDiagnosticService(pool,{targets:()=>[],discoveryTargets:()=>[],credentialStore:store,transportFactory});
  const token='z'.repeat(43);server=createApp({database:pool,allowedOrigins:['http://tauri.localhost'],inventoryAdmin:createInventoryAdmin({tokenHash:createHash('sha256').update(token).digest('hex'),production:false}),discoveryService:discovery,diagnosticService:diagnostics}).listen(0,'127.0.0.1');await new Promise(r=>server.once('listening',r));
  const base='http://127.0.0.1:'+server.address().port+'/api',actor=createHash('sha256').update('Bearer '+token).digest('hex');
  const post=(route,body,auth=true)=>fetch(base+route,{method:'POST',headers:{Origin:'http://tauri.localhost','Content-Type':'application/json',...(auth?{Authorization:'Bearer '+token}:{})},body:JSON.stringify(body)});
  const input=s=>({confirm:'DETECT_DEVICE',branch_number:s.number,ip_address:s.ip,port:s.port,protocol:s.protocol,credentials:{username:'newUser',password:'SIMULATED_NEW'}});
  const saved=[];
  await t.test('inicio no consulta y detectar no crea permisos antes de confirmar',async()=>{
   assert.equal(calls.length,0);const r=await post('/inventory/detections',input(specs[0]));assert.equal(r.status,200);const p=await r.json();assert.equal(p.detected.authentication_verified,true);assert.equal(p.detected.isapi_verified,true);assert.equal((await pool.query('SELECT count(*)::int n FROM device_manual_isapi_targets')).rows[0].n,0);const before=calls.length;const rejected=await post('/inventory/detections/'+p.preview_id+'/confirm',{name:'DVR',confirm:'REGISTER_DETECTED_DVR',allow_insecure_http:true});assert.equal(rejected.status,400);assert.equal(calls.length,before);
  });
  for(const s of specs)await t.test('registrar '+s.model+' permite ambos botones sin PowerShell por equipo',async()=>{
   const p=await (await post('/inventory/detections',input(s))).json(),before=calls.length;
   const response=await post('/inventory/detections/'+p.preview_id+'/confirm',{name:'DVR '+s.number,confirm:'REGISTER_DETECTED_DVR'});assert.equal(response.status,201);const result=await response.json();saved.push(result.device);assert.equal(calls.length,before);assert.equal(result.manual_isapi_enabled,true);assert.equal(result.device.manual_isapi_enabled,true);assert.equal(result.device.enabled,false);assert.equal(result.device.manufacturer,s.manufacturer);
   const grant=(await pool.query('SELECT * FROM device_manual_isapi_targets WHERE device_id=$1',[result.device.id])).rows[0];assert.equal(grant.allow_insecure_http,s.protocol==='http');assert.equal(grant.revoked_at,null);
   const duplicate=await (await post('/inventory/detections/'+p.preview_id+'/confirm',{name:'IGNORADO',confirm:'REGISTER_DETECTED_DVR'})).json();assert.equal(duplicate.device.id,result.device.id);
   const check=await post('/devices/'+result.device.id+'/diagnostics',{confirm:'RUN_MANUAL_ISAPI'});assert.equal(check.status,200);assert.equal((await check.json()).check.details.device.authenticated,true);
   const recording=await post('/devices/'+result.device.id+'/recordings',{confirm:'RUN_MANUAL_RECORDINGS',period:'15m'});assert.equal(recording.status,200);const data=await recording.json();assert.equal(data.check.details.channels.length,s.count);assert.ok(data.check.details.channels.every(c=>c.state==='found'&&c.latest_verified));assert.doesNotMatch(JSON.stringify(data),/SIMULATED_NEW|password|ciphertext/);
  });
  await t.test('permisos persisten tras reiniciar servicios sin ninguna lista de destinos',async()=>{
   const restart=createDiagnosticService(pool,{targets:()=>[],discoveryTargets:()=>[],credentialStore:store,transportFactory});approved=[];
   await restart.run(saved[0].id);await restart.runRecordings(saved[0].id);assert.equal((await inventory.get(saved[0].id)).manual_isapi_enabled,true);
   approved=specs.map(s=>({branch_number:s.number,ip:s.ip,port:s.port,protocol:s.protocol,allow_insecure_http:s.protocol==='http'}));
  });
  await t.test('revocación persistida impide consultas aunque existan permisos de entorno',async()=>{
   const d=saved[1],s=specs[1];await pool.query('UPDATE device_manual_isapi_targets SET revoked_at=now() WHERE device_id=$1',[d.id]);
   const fallback=createDiagnosticService(pool,{targets:()=>[{device_id:d.id,ip:s.ip,port:s.port,protocol:s.protocol}],discoveryTargets:()=>approved,credentialStore:store,transportFactory});const before=calls.length;await assert.rejects(()=>fallback.run(d.id),e=>e.status===403);await assert.rejects(()=>fallback.runRecordings(d.id),e=>e.status===403);assert.equal(calls.length,before);assert.equal((await inventory.get(d.id)).manual_isapi_enabled,false);await pool.query('UPDATE device_manual_isapi_targets SET revoked_at=NULL WHERE device_id=$1',[d.id]);
  });
  await t.test('edición de destino y alta manual arbitraria no heredan permisos',async()=>{
   const d=saved[0];await inventory.update(d.id,{port:81});const before=calls.length;await assert.rejects(()=>diagnostics.run(d.id),e=>e.status===403);await assert.rejects(()=>diagnostics.runRecordings(d.id),e=>e.status===403);assert.equal(calls.length,before);await inventory.update(d.id,{port:80});
   const arbitrary=await inventory.create({branch_number:35,name:'Sin aprobación',device_type:'dvr',manufacturer:'Hikvision',ip_address:'172.168.135.99',port:80,protocol:'http'});await assert.rejects(()=>diagnostics.run(arbitrary.id),e=>e.status===403);assert.equal(calls.length,before);assert.equal((await post('/devices',{branch_number:35,name:'Intento',device_type:'dvr',ip_address:'172.168.135.98',manual_isapi_enabled:true})).status,400);
  });
  await t.test('sustitución revoca el anterior y habilita al nuevo sin consultas al confirmar',async()=>{
   const old=saved[0],beforeChecks=(await pool.query('SELECT * FROM checks WHERE device_id=$1 ORDER BY id',[old.id])).rows,beforeCredentials=(await pool.query('SELECT * FROM device_credentials WHERE device_id=$1',[old.id])).rows[0];specs[0].model='DS-7116HGHI-K1';specs[0].count=16;
   const p=await (await post('/inventory/detections',{...input(specs[0]),replace_device_id:old.id})).json(),before=calls.length;
   const response=await post('/devices/'+old.id+'/replace',{preview_id:p.preview_id,name:'DVR reemplazo',confirm:'REPLACE_DVR'});assert.equal(response.status,201);const result=await response.json();assert.equal(result.manual_isapi_enabled,true);assert.equal(calls.length,before);assert.ok((await pool.query('SELECT revoked_at FROM device_manual_isapi_targets WHERE device_id=$1',[old.id])).rows[0].revoked_at);assert.equal((await inventory.get(old.id)).manual_isapi_enabled,false);
   assert.equal((await post('/devices/'+old.id+'/diagnostics',{confirm:'RUN_MANUAL_ISAPI'})).status,409);assert.equal((await post('/devices/'+old.id+'/recordings',{confirm:'RUN_MANUAL_RECORDINGS'})).status,409);assert.equal(calls.length,before);
   assert.equal((await post('/devices/'+result.device.id+'/diagnostics',{confirm:'RUN_MANUAL_ISAPI'})).status,200);assert.equal((await post('/devices/'+result.device.id+'/recordings',{confirm:'RUN_MANUAL_RECORDINGS'})).status,200);assert.equal((await inventory.channels(result.device.id)).length,16);assert.deepEqual((await pool.query('SELECT * FROM checks WHERE device_id=$1 ORDER BY id',[old.id])).rows,beforeChecks);assert.deepEqual((await pool.query('SELECT * FROM device_credentials WHERE device_id=$1',[old.id])).rows[0],beforeCredentials);
  });
  await t.test('compatibilidad 5.11: promoción solo con registro previo y aprobación exacta vigente',async()=>{
   const d=saved[2];await pool.query('DELETE FROM device_manual_isapi_targets WHERE device_id=$1',[d.id]);const before=calls.length;await assert.rejects(()=>diagnostics.run(d.id),e=>e.status===403);assert.equal(calls.length,before);
   const compatibility=createDiagnosticService(pool,{targets:()=>[],discoveryTargets:()=>approved,credentialStore:store,transportFactory});await compatibility.run(d.id);assert.equal((await pool.query('SELECT count(*)::int n FROM device_manual_isapi_targets WHERE device_id=$1',[d.id])).rows[0].n,1);await diagnostics.runRecordings(d.id);
  });
  await t.test('rollback de credenciales mantiene vigente el permiso del anterior',async()=>{
   const old=saved[1],broken=createDiscoveryService(pool,{...options,credentialStore:{async save(){throw Error('SIMULATED_FAILURE');}}}),p=await broken.detect({...input(specs[1]),replace_device_id:old.id},actor),before=calls.length;
   await assert.rejects(()=>broken.confirm(p.preview_id,{name:'NO GUARDAR',confirm:'REPLACE_DVR'},actor,old.id));assert.equal(calls.length,before);assert.equal((await inventory.get(old.id)).lifecycle_status,'active');assert.equal((await inventory.get(old.id)).manual_isapi_enabled,true);assert.equal((await pool.query('SELECT revoked_at FROM device_manual_isapi_targets WHERE device_id=$1',[old.id])).rows[0].revoked_at,null);
  });
  await t.test('se mantiene autorización administrativa para ambos endpoints',async()=>{const before=calls.length;assert.equal((await post('/devices/'+saved[1].id+'/diagnostics',{confirm:'RUN_MANUAL_ISAPI'},false)).status,401);assert.equal((await post('/devices/'+saved[1].id+'/recordings',{confirm:'RUN_MANUAL_RECORDINGS'},false)).status,401);assert.equal(calls.length,before);});
  assert.ok((await pool.query('SELECT enabled FROM branches')).rows.every(b=>!b.enabled));assert.ok((await pool.query('SELECT enabled FROM devices')).rows.every(d=>!d.enabled));
 }finally{if(server)await new Promise(r=>server.close(r));if(pool)await pool.end();await admin.query('DROP SCHEMA IF EXISTS '+schema+' CASCADE');await admin.query('SELECT pg_advisory_unlock(724153,53)');await admin.end();}
});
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
import {authorizeTarget} from '../src/diagnostics/targets.js';
import {authorizeRegisteredTarget} from '../src/diagnostics/discovery-targets.js';
import {PATHS} from '../src/adapters/recorders/hikvision/transport.js';
import {DiagnosticError} from '../src/diagnostics/errors.js';
import {createApp} from '../src/app.js';
import {createInventoryAdmin} from '../src/inventory/admin.js';

test('detección/reemplazo: PostgreSQL temporal, equipos independientes y trazabilidad',{skip:process.env.TEST_DIAGNOSTICS_POSTGRES!=='1'},async t=>{
 const schema='replacement_test_'+randomUUID().replaceAll('-',''),admin=createPool();let pool,server;
 try{
  await admin.query('SELECT pg_advisory_lock(724153,53)');await admin.query('CREATE SCHEMA '+schema);pool=new pg.Pool({...getDatabaseConfig(),max:10,options:'-c search_path='+schema+',pg_catalog'});
  for(const file of ['001_initial_schema.sql','002_pilot_branches.sql','003_device_inventory.sql','004_channel_signal_present.sql','005_device_replacements.sql','006_manual_isapi_targets.sql'])await pool.query(await readFile(new URL('../../database/migrations/'+file,import.meta.url),'utf8'));
  const inventory=createInventoryService(pool),old=(await inventory.seedPilots()).devices[0];await pool.query("UPDATE devices SET protocol='http',port=80 WHERE id=$1",[old.id]);
  const branchId=(await pool.query('SELECT branch_id FROM devices WHERE id=$1',[old.id])).rows[0].branch_id;
  const camera=await inventory.create({branch_number:35,name:'Cámara histórica',device_type:'camera',ip_address:'172.168.135.20'});const oldChannel=(await inventory.channels(old.id))[0];await inventory.saveChannel(old.id,{camera_device_id:camera.id},oldChannel.id);
  await pool.query("UPDATE dvr_channels SET video_state='no_video',last_checked_at='2020-01-01' WHERE id=$1",[oldChannel.id]);
  const oldCheck=(await pool.query("INSERT INTO checks(device_id,channel_id,check_type,method,status,started_at,finished_at,details) VALUES($1,$2,'manual_isapi','fixture','critical','2020-01-01','2020-01-01',$3) RETURNING *",[old.id,oldChannel.id,{channels:[{number:1,state:'no_video'}],storage:{state:'normal'}}])).rows[0];
  const incident=(await pool.query("INSERT INTO incidents(device_id,channel_id,source_check_id,title,severity) VALUES($1,$2,$3,'Histórico conservado','warning') RETURNING *",[old.id,oldChannel.id,oldCheck.id])).rows[0];
  const oldTarget={device_id:old.id,ip:old.ip_address,port:80,protocol:'http',allow_insecure_http:true};const d=(await pool.query('SELECT *,host(ip_address) AS ip_address FROM devices WHERE id=$1',[old.id])).rows[0];
  const key=Buffer.alloc(32,61),store=createCredentialStore(pool,{keyProvider:async()=>key});await store.save(d,authorizeTarget(d,[oldTarget]),{username:'oldUser',password:'OLD_ONLY'});
  const beforeCredentials=(await pool.query('SELECT * FROM device_credentials WHERE device_id=$1',[old.id])).rows[0],beforeChannels=(await pool.query('SELECT * FROM dvr_channels WHERE device_id=$1 ORDER BY id',[old.id])).rows;
  let entries=[{branch_number:35,ip:old.ip_address,port:80,protocol:'http',allow_insecure_http:true}],clock=Date.now(),gate,startGate,authFailure=false;const calls=[];
  const transportFactory=(target,credentials,{signal}={})=>({async get(path){calls.push({ip:target.ip,path});if(gate){startGate();await gate;}if(authFailure)throw new DiagnosticError('authentication','NEW_ONLY');if(signal?.aborted)throw new DiagnosticError('timeout','fixture');
   if(path===PATHS.info)return {authenticated:true,body:'<DeviceInfo><manufacturer>Hikvision</manufacturer><model>DS-7116HGHI-K1</model><firmwareVersion>V4.30.301</firmwareVersion></DeviceInfo>'};
   if(path===PATHS.channels)throw new DiagnosticError('unsupported','fixture');
   if(path===PATHS.legacyChannels)return {body:'<VideoInputChannelList>'+Array.from({length:16},(_,i)=>'<VideoInputChannel><id>'+(i+1)+'</id><resDesc>HD720P25</resDesc></VideoInputChannel>').join('')+'</VideoInputChannelList>'};
   return {body:'<HDDList><hdd><id>1</id><status>normal</status><freeSpace>0</freeSpace></hdd></HDDList>'};}});
  const options={targets:()=>entries,credentialStore:store,keyProvider:async()=>key,transportFactory,now:()=>clock};const service=createDiscoveryService(pool,options),actor='a'.repeat(64),body={branch_number:35,ip_address:old.ip_address,port:80,protocol:'http',credentials:{username:'newUser',password:'NEW_ONLY'},replace_device_id:old.id,confirm:'DETECT_DEVICE'};
  let preview,newId;
  await t.test('inicio y rechazos sin autorización no contactan destinos',async()=>{
   assert.equal(calls.length,0);await assert.rejects(()=>service.detect({...body,ip_address:'169.254.169.254'},actor),e=>e.status===403);await assert.rejects(()=>service.detect({...body,branch_number:65},actor),e=>e.status===403);assert.equal(calls.length,0);
  });
  await t.test('vista previa no modifica dispositivos, canales ni credenciales',async()=>{
   const before=(await pool.query('SELECT count(*)::int n FROM devices')).rows[0].n;preview=await service.detect(body,actor);assert.equal(preview.detected.channel_count,16);assert.equal(preview.detected.model,'DS-7116HGHI-K1');assert.equal((await pool.query('SELECT count(*)::int n FROM devices')).rows[0].n,before);assert.deepEqual((await pool.query('SELECT * FROM device_credentials WHERE device_id=$1',[old.id])).rows[0],beforeCredentials);assert.doesNotMatch(JSON.stringify(preview),/NEW_ONLY|OLD_ONLY|password|ciphertext|nonce/);
   await assert.rejects(()=>service.confirm(preview.preview_id,{name:'Nuevo',confirm:'REGISTER_DETECTED_DVR'},actor),e=>e.status===409);
   await assert.rejects(()=>service.confirm(preview.preview_id,{name:'Nuevo',confirm:'REPLACE_DVR'},'b'.repeat(64),old.id),e=>e.status===410);
  });
  await t.test('reemplazo misma IP es atómico e idempotente y crea 16 canales sin copiar asociaciones',async()=>{
   const before=calls.length,result=await service.confirm(preview.preview_id,{name:'Nuevo DVR 35',confirm:'REPLACE_DVR'},actor,old.id);newId=result.device.id;assert.notEqual(newId,old.id);assert.equal(calls.length,before);assert.equal(result.device.enabled,false);assert.equal(result.device.previous_device_id,old.id);assert.equal(result.device.last_checked_at,null);
   const retired=await inventory.get(old.id);assert.equal(retired.lifecycle_status,'replaced');assert.equal(retired.enabled,false);assert.equal(retired.replaced_by_device_id,newId);assert.ok(retired.retired_at);
   const channels=await inventory.channels(newId);assert.equal(channels.length,16);assert.ok(channels.every(c=>c.camera_device_id===null&&c.last_checked_at===null&&c.current_state==='unverified'&&c.last_video_state==='unverified'));assert.ok(channels.every(c=>!beforeChannels.some(old=>old.id===c.id)));
   assert.equal((await service.confirm(preview.preview_id,{name:'IGNORADO',confirm:'REPLACE_DVR'},actor,old.id)).device.id,newId);
   assert.deepEqual((await pool.query('SELECT * FROM device_credentials WHERE device_id=$1',[old.id])).rows[0],beforeCredentials);const encrypted=(await pool.query('SELECT * FROM device_credentials WHERE device_id=$1',[newId])).rows[0];assert.ok(!encrypted.ciphertext.toString().includes('NEW_ONLY'));
  });
  const diagnostics=createDiagnosticService(pool,{targets:()=>[oldTarget],discoveryTargets:()=>entries,credentialStore:store,transportFactory});
  await t.test('equipo nuevo sigue autorizado y puede diagnosticarse manualmente; anterior solo historial',async()=>{
   const previousCalls=calls.length;await assert.rejects(()=>diagnostics.run(old.id),e=>e.status===409);assert.equal(calls.length,previousCalls);assert.equal((await diagnostics.history(old.id)).checks[0].id,oldCheck.id);
   const result=(await diagnostics.run(newId)).check;assert.equal(result.device_id,newId);assert.equal(result.details.channels.length,16);assert.ok(calls.length>previousCalls);
   await assert.rejects(()=>inventory.update(old.id,{name:'NO MODIFICAR'}),e=>e.status===409);await assert.rejects(()=>inventory.saveChannel(old.id,{name:'NO MODIFICAR'},oldChannel.id),e=>e.status===409);
   assert.deepEqual((await pool.query('SELECT * FROM checks WHERE id=$1',[oldCheck.id])).rows[0],oldCheck);assert.deepEqual((await pool.query('SELECT * FROM incidents WHERE id=$1',[incident.id])).rows[0],incident);assert.deepEqual((await pool.query('SELECT * FROM dvr_channels WHERE device_id=$1 ORDER BY id',[old.id])).rows,beforeChannels);
  });
  await t.test('revocar aprobación y editar destino no heredan permisos ni permiten SSRF',async()=>{
   const device=(await pool.query('SELECT *,host(ip_address) AS ip_address FROM devices WHERE id=$1',[newId])).rows[0];const authorized=await authorizeRegisteredTarget(pool,device,[],entries);assert.equal((await store.read(device,authorized)).password,'NEW_ONLY');
   await assert.rejects(()=>authorizeRegisteredTarget(pool,{...device,port:443},[],entries),e=>e.status===403);
   entries=[];await diagnostics.run(newId);await pool.query('UPDATE device_manual_isapi_targets SET revoked_at=now() WHERE device_id=$1',[newId]);const before=calls.length;await assert.rejects(()=>diagnostics.run(newId),e=>e.status===403);assert.equal(calls.length,before);await pool.query('UPDATE device_manual_isapi_targets SET revoked_at=NULL WHERE device_id=$1',[newId]);entries=[{branch_number:35,ip:old.ip_address,port:80,protocol:'http',allow_insecure_http:true}];
   await assert.rejects(()=>inventory.create({branch_number:65,name:'Duplicado',device_type:'dvr',manufacturer:'Hikvision',ip_address:old.ip_address,port:80,protocol:'http'}),e=>e.code==='23505');
  });
  await t.test('registro independiente y aprobación revocada entre detectar/confirmar',async()=>{
   entries.push({branch_number:65,ip:'172.168.165.9',port:443,protocol:'https'});const input={...body,branch_number:65,ip_address:'172.168.165.9',port:443,protocol:'https'};delete input.replace_device_id;
   const p=await service.detect(input,actor);entries.pop();await assert.rejects(()=>service.confirm(p.preview_id,{name:'Nuevo 65',confirm:'REGISTER_DETECTED_DVR'},actor),e=>e.status===403);
   entries.push({branch_number:65,ip:'172.168.165.9',port:443,protocol:'https'});const saved=await service.confirm(p.preview_id,{name:'Nuevo 65',confirm:'REGISTER_DETECTED_DVR'},actor);assert.equal(saved.device.branch_number,65);assert.equal(saved.device.previous_device_id,null);assert.equal(saved.device.enabled,false);
   const duplicate=await service.detect(input,actor);await assert.rejects(()=>service.confirm(duplicate.preview_id,{name:'Duplicado',confirm:'REGISTER_DETECTED_DVR'},actor),e=>e.code==='23505');
  });
  await t.test('expiración, límite de previews, autenticación y rollback de cifrado',async()=>{
   const input={...body,replace_device_id:newId};const expired=await service.detect(input,actor);clock+=300001;await assert.rejects(()=>service.confirm(expired.preview_id,{name:'No guardar',confirm:'REPLACE_DVR'},actor,newId),e=>e.status===410);
   const bounded=createDiscoveryService(pool,{...options,maxPreviews:1});await bounded.detect(input,actor);const before=calls.length;await assert.rejects(()=>bounded.detect(input,actor),e=>e.status===429);assert.equal(calls.length,before);
   authFailure=true;await assert.rejects(()=>service.detect(input,actor),e=>e.category==='authentication');authFailure=false;
   let writable=true;const broken=createDiscoveryService(pool,{...options,credentialStore:{async save(...args){if(!writable)throw Error('KEY_ERROR');return store.save(...args);}}});const p=await broken.detect(input,actor);writable=false;await assert.rejects(()=>broken.confirm(p.preview_id,{name:'Rollback',confirm:'REPLACE_DVR'},actor,newId));assert.equal((await inventory.get(newId)).lifecycle_status,'active');
  });
  await t.test('bloqueos de equipo/diagnóstico y destino impiden detecciones duplicadas',async()=>{
   let release,start;gate=new Promise(r=>release=r);const started=new Promise(r=>start=r);startGate=start;const running=service.detect({...body,replace_device_id:newId},actor);await started;
   try{await assert.rejects(()=>service.detect({...body,replace_device_id:newId},actor),e=>e.status===409);await assert.rejects(()=>diagnostics.run(newId),e=>e.status===409);const plain={...body};delete plain.replace_device_id;await assert.rejects(()=>service.detect(plain,actor),e=>e.status===409);}finally{gate=null;release();await running;}
  });
  await t.test('límite global compartido y timeout no registran previews ni equipos',async()=>{
   const blocker=await pool.connect();try{await blocker.query('SELECT pg_advisory_lock(724105,1)');await blocker.query('SELECT pg_advisory_lock(724105,2)');const before=calls.length;await assert.rejects(()=>service.detect({...body,replace_device_id:newId},actor),e=>e.status===429);assert.equal(calls.length,before);}finally{await blocker.query('SELECT pg_advisory_unlock(724105,1)');await blocker.query('SELECT pg_advisory_unlock(724105,2)');blocker.release();}
   const timed=createDiscoveryService(pool,{...options,deadlineMs:1,transportFactory:(target,credentials,options)=>({async get(path){await new Promise(r=>setTimeout(r,5));return transportFactory(target,credentials,options).get(path);}})});await assert.rejects(()=>timed.detect({...body,replace_device_id:newId},actor),e=>e.category==='timeout');
  });
  await t.test('API real de registro: autorización requerida y secretos ausentes de errores/respuestas',async()=>{
   const token='x'.repeat(43);server=createApp({database:pool,allowedOrigins:['http://tauri.localhost'],inventoryAdmin:createInventoryAdmin({tokenHash:createHash('sha256').update(token).digest('hex'),production:false}),discoveryService:service}).listen(0,'127.0.0.1');await new Promise(r=>server.once('listening',r));const url='http://127.0.0.1:'+server.address().port+'/api/inventory/detections';
   const request=auth=>fetch(url,{method:'POST',headers:{Origin:'http://tauri.localhost','Content-Type':'application/json',...(auth?{Authorization:'Bearer '+token}:{})},body:JSON.stringify({...body,replace_device_id:newId})});const before=calls.length;assert.equal((await request(false)).status,401);assert.equal(calls.length,before);const response=await request(true);assert.equal(response.status,200);assert.doesNotMatch(await response.text(),/NEW_ONLY|OLD_ONLY|password|ciphertext/);
  });
  assert.ok((await pool.query('SELECT enabled FROM branches')).rows.every(b=>!b.enabled));assert.deepEqual((await pool.query('SELECT * FROM device_credentials WHERE device_id=$1',[old.id])).rows[0],beforeCredentials);assert.ok(calls.every(c=>[PATHS.info,PATHS.channels,PATHS.legacyChannels,PATHS.storage,PATHS.storageHdd,PATHS.hdd].includes(c.path)));
 }finally{if(server)await new Promise(r=>server.close(r));if(pool)await pool.end();await admin.query('DROP SCHEMA IF EXISTS '+schema+' CASCADE');await admin.query('SELECT pg_advisory_unlock(724153,53)');await admin.end();}
});
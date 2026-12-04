import test from 'node:test';
import assert from 'node:assert/strict';
import {randomUUID} from 'node:crypto';
import {readFile} from 'node:fs/promises';
import pg from 'pg';
import {createPool} from '../src/db/pool.js';
import {getDatabaseConfig} from '../src/config/env.js';
import {createDiagnosticService} from '../src/diagnostics/service.js';
import {createInventoryService} from '../src/inventory/service.js';
import {PATHS} from '../src/adapters/recorders/hikvision/transport.js';
import {DiagnosticError} from '../src/diagnostics/errors.js';
const fixture=await readFile(new URL('./fixtures/hikvision-k1-16-channels.xml',import.meta.url),'utf8');
test('descubrimiento manual K1: sincronización transaccional idempotente e historial intacto',{skip:process.env.TEST_DIAGNOSTICS_POSTGRES!=='1'},async()=>{
 const schema='discovery_test_'+randomUUID().replaceAll('-',''),admin=createPool();let pool;
 try{
  // Coordinar solo estas suites: los límites ISAPI son globales entre esquemas.
  await admin.query('SELECT pg_advisory_lock(724153,53)');
  await admin.query('CREATE SCHEMA '+schema);pool=new pg.Pool({...getDatabaseConfig(),options:'-c search_path='+schema+',pg_catalog'});
  for(const file of ['001_initial_schema.sql','002_pilot_branches.sql','003_device_inventory.sql','004_channel_signal_present.sql','005_device_replacements.sql','006_manual_isapi_targets.sql'])await pool.query(await readFile(new URL('../../database/migrations/'+file,import.meta.url),'utf8'));
  const branch=(await pool.query("INSERT INTO branches(number,name) VALUES(26,'Sucursal 26 simulada') RETURNING id")).rows[0];
  const device=(await pool.query("INSERT INTO devices(branch_id,device_type,name,manufacturer,model,ip_address,port,protocol,channel_capacity) VALUES($1,'dvr','K1 simulado','Hikvision','DS-7116HGHI-K1','172.168.126.8',80,'http',4) RETURNING id",[branch.id])).rows[0];
  const camera=(await pool.query("INSERT INTO devices(branch_id,device_type,name,ip_address) VALUES($1,'camera','Cámara simulada','172.168.126.20') RETURNING id",[branch.id])).rows[0];
  const original=(await pool.query("INSERT INTO dvr_channels(device_id,branch_id,recorder_type,channel_number,name,camera_device_id,enabled) VALUES($1,$2,'dvr',1,'Nombre conservado',$3,false) RETURNING *",[device.id,branch.id,camera.id])).rows[0];
  const historical=(await pool.query("INSERT INTO checks(device_id,check_type,method,status,started_at,finished_at,details) VALUES($1,'manual_isapi','hikvision_isapi','unknown','2020-01-01','2020-01-01',$2) RETURNING *",[device.id,{channels:[{number:1,state:'unverified'}]}])).rows[0];
  let failure=false,body=fixture;const calls=[];
  const service=createDiagnosticService(pool,{targets:()=>[{device_id:device.id,ip:'172.168.126.8',protocol:'http',port:80,allow_insecure_http:true}],credentialStore:{read:async()=>({username:'fixture',password:'SIMULATED_ONLY'})},transportFactory:()=>({async get(path){calls.push(path);if(path===PATHS.channels&&failure)throw new DiagnosticError('authentication','fixture');return {authenticated:true,body:({[PATHS.info]:'<DeviceInfo><model>DS-7116HGHI-K1</model></DeviceInfo>',[PATHS.channels]:'{"Unknown":[]}',[PATHS.legacyChannels]:body,[PATHS.storage]:'<HDDList><hdd><id>1</id><status>ok</status><freeSpace>0</freeSpace></hdd></HDDList>'})[path]};}})});
  assert.equal(calls.length,0);const first=(await service.run(device.id)).check;
  assert.equal(first.status,'critical');assert.equal(first.details.channels.length,16);assert.equal(first.details.channels[7].state,'no_video');assert.ok(first.details.channels.every(c=>c.record===null));assert.deepEqual(first.details.channel_inventory,{added:15,capacity_before:4,capacity_after:16});assert.equal(first.details.storage.state,'normal');
  const inventory=await createInventoryService(pool).channels(device.id);assert.equal(inventory.length,16);assert.ok(inventory.every(c=>c.observation_is_current===false));assert.equal(inventory[7].last_video_state,'no_video');assert.ok(inventory.every(c=>new Date(c.last_checked_at).getTime()===first.finished_at.getTime()));
  const saved=(await pool.query('SELECT * FROM dvr_channels WHERE id=$1',[original.id])).rows[0];for(const key of ['id','name','camera_device_id','enabled','created_at'])assert.deepEqual(saved[key],original[key]);
  const second=(await service.run(device.id)).check;assert.deepEqual(second.details.channel_inventory,{added:0,capacity_before:16,capacity_after:16});assert.equal((await pool.query('SELECT count(*)::int n FROM dvr_channels WHERE device_id=$1',[device.id])).rows[0].n,16);
  assert.deepEqual((await pool.query('SELECT id,device_id,status,started_at,finished_at,latency_ms,details FROM checks WHERE id=$1',[first.id])).rows[0],first);
  // Inventario mayor y respuesta parcial: nunca reducir capacidad ni eliminar posiciones.
  await pool.query('UPDATE devices SET channel_capacity=20 WHERE id=$1',[device.id]);await pool.query("INSERT INTO dvr_channels(device_id,branch_id,recorder_type,channel_number,name) VALUES($1,$2,'dvr',20,'Reserva')",[device.id,branch.id]);
  body='<VideoInputChannelList><VideoInputChannel><id>8</id><resDesc>NO VIDEO</resDesc></VideoInputChannel></VideoInputChannelList>';
  const partial=(await service.run(device.id)).check;assert.equal(partial.details.channel_inventory.capacity_after,20);assert.equal(partial.details.channel_inventory.added,0);assert.equal(partial.details.channels.length,17);assert.equal((await pool.query('SELECT count(*)::int n FROM dvr_channels WHERE device_id=$1',[device.id])).rows[0].n,17);
  failure=true;const failed=(await service.run(device.id)).check;assert.equal(failed.details.category,'authentication');assert.equal(failed.details.channel_inventory,undefined);assert.equal((await pool.query('SELECT count(*)::int n FROM dvr_channels WHERE device_id=$1',[device.id])).rows[0].n,17);
  assert.deepEqual((await pool.query('SELECT * FROM checks WHERE id=$1',[historical.id])).rows[0],historical);assert.ok((await pool.query('SELECT enabled FROM branches')).rows.every(b=>!b.enabled));assert.equal((await pool.query('SELECT count(*)::int n FROM device_credentials')).rows[0].n,0);
 }finally{if(pool)await pool.end();await admin.query('DROP SCHEMA IF EXISTS '+schema+' CASCADE');await admin.query('SELECT pg_advisory_unlock(724153,53)');await admin.end();}
});

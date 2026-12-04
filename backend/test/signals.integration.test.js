import test from 'node:test';
import assert from 'node:assert/strict';
import { randomUUID } from 'node:crypto';
import { readFile } from 'node:fs/promises';
import pg from 'pg';
import { createPool } from '../src/db/pool.js';
import { getDatabaseConfig } from '../src/config/env.js';
import { createInventoryService } from '../src/inventory/service.js';
import { createDiagnosticService } from '../src/diagnostics/service.js';
import { PATHS } from '../src/adapters/recorders/hikvision/transport.js';
import { DiagnosticError } from '../src/diagnostics/errors.js';

test('señal: migración e historial en PostgreSQL temporal; ISAPI siempre simulado',{skip:process.env.TEST_DIAGNOSTICS_POSTGRES!=='1'},async t=>{
 const schema='signals_test_'+randomUUID().replaceAll('-','');assert.match(schema,/^signals_test_[a-f0-9]{32}$/);const admin=createPool();let pool;
 try{
  // Coordinar solo estas suites: los límites ISAPI son globales entre esquemas.
  await admin.query('SELECT pg_advisory_lock(724153,53)');
  await admin.query('CREATE SCHEMA '+schema);pool=new pg.Pool({...getDatabaseConfig(),options:'-c search_path='+schema+',pg_catalog'});
  for(const file of ['001_initial_schema.sql','002_pilot_branches.sql','003_device_inventory.sql','005_device_replacements.sql','006_manual_isapi_targets.sql'])await pool.query(await readFile(new URL('../../database/migrations/'+file,import.meta.url),'utf8'));
  const pilots=(await createInventoryService(pool).seedPilots()).devices,dvr=pilots[0];await pool.query("UPDATE devices SET protocol='http',port=80 WHERE id=$1",[dvr.id]);
  const channel=(await pool.query('SELECT id FROM dvr_channels WHERE device_id=$1 AND channel_number=1',[dvr.id])).rows[0];
  await pool.query("UPDATE dvr_channels SET video_state='normal',last_checked_at='2020-01-01T00:00:00Z' WHERE id=$1",[channel.id]);
  const old=(await pool.query("INSERT INTO checks(device_id,check_type,method,status,started_at,finished_at,latency_ms,details) VALUES($1,'manual_isapi','hikvision_isapi','ok','2020-01-01T00:00:00Z','2020-01-01T00:00:01Z',1000,$2) RETURNING *",[dvr.id,{version:1,source:'manual',channels:[{number:1,state:'normal',record:1}]}])).rows[0];
  const beforeChannel=(await pool.query('SELECT * FROM dvr_channels WHERE id=$1',[channel.id])).rows[0];
  await pool.query(await readFile(new URL('../../database/migrations/004_channel_signal_present.sql',import.meta.url),'utf8'));
  await t.test('migración amplía CHECK sin transformar filas o fechas anteriores',async()=>{
   assert.deepEqual((await pool.query('SELECT * FROM checks WHERE id=$1',[old.id])).rows[0],old);assert.deepEqual((await pool.query('SELECT * FROM dvr_channels WHERE id=$1',[channel.id])).rows[0],beforeChannel);
   await assert.rejects(()=>pool.query("UPDATE dvr_channels SET video_state='anything' WHERE id=$1",[channel.id]),e=>e.code==='23514');
   await assert.rejects(()=>pool.query("UPDATE dvr_channels SET video_state='signal_present',last_checked_at=NULL WHERE id=$1",[channel.id]),e=>e.code==='23514');
  });
  let unknown=false;const calls=[];
  const service=createDiagnosticService(pool,{targets:()=>[{device_id:dvr.id,ip:dvr.ip_address,protocol:'http',port:80,allow_insecure_http:true}],credentialStore:{read:async()=>({username:'fixture',password:'SIMULATED_ONLY'})},transportFactory:()=>({async get(path){
   calls.push(path);if(path===PATHS.channels)throw new DiagnosticError('unsupported','legacy');
   const values={
    [PATHS.info]:'<DeviceInfo><model>DS-7104HGHI-F1</model></DeviceInfo>',
    [PATHS.legacyChannels]:'<VideoInputChannelList>'+[1,2,3,4].map(id=>'<VideoInputChannel><id>'+id+'</id>'+(unknown?'':'<resDesc>'+(id===4?'NO VIDEO':id===2?'HD720P30':'HD720P25')+'</resDesc>')+'</VideoInputChannel>').join('')+'</VideoInputChannelList>',
    [PATHS.storage]:'<unexpected/>',
    [PATHS.storageHdd]:'<HDDList><hdd><id>1</id><status>ok</status><freeSpace>0</freeSpace></hdd></HDDList>'
   };return {body:values[path],authenticated:true};
  }})});let first;
  await t.test('persiste señal y pérdida, fechas y record null sin inferir grabación',async()=>{
   assert.equal(calls.length,0);first=(await service.run(dvr.id)).check;assert.equal(first.status,'critical');assert.equal(first.details.storage.state,'normal');assert.deepEqual(first.details.channels.map(c=>c.state),['signal_present','signal_present','signal_present','no_video']);assert.ok(first.details.channels.every(c=>c.record===null));
   const saved=(await pool.query('SELECT video_state,last_checked_at FROM dvr_channels WHERE device_id=$1 ORDER BY channel_number',[dvr.id])).rows;assert.deepEqual(saved.map(c=>c.video_state),['signal_present','signal_present','signal_present','no_video']);assert.ok(saved.every(c=>c.last_checked_at.getTime()===first.finished_at.getTime()));
   const checks=(await pool.query("SELECT status,details FROM checks WHERE device_id=$1 AND check_type='isapi_channel' ORDER BY id",[dvr.id])).rows;assert.deepEqual(checks.map(c=>c.status),['ok','ok','ok','critical']);assert.ok(checks.every(c=>c.details.record===null));
   const inventory=await createInventoryService(pool).channels(dvr.id);assert.equal(inventory[0].last_video_state,'signal_present');assert.ok(inventory.every(c=>c.current_state==='unverified'&&c.observation_is_current===false));
  });
  await t.test('respuesta posterior incompleta no reescribe historial ni conserva señal como actual',async()=>{
   const previous=JSON.stringify(first.details);unknown=true;await service.run(dvr.id);const data=await service.history(dvr.id);assert.equal(data.total,3);assert.ok(data.checks.every(c=>c.observation_is_current===false));assert.equal(JSON.stringify(data.checks.find(c=>c.id===first.id).details),previous);
   assert.deepEqual((await pool.query('SELECT * FROM checks WHERE id=$1',[old.id])).rows[0],old);assert.ok((await pool.query('SELECT video_state FROM dvr_channels WHERE device_id=$1',[dvr.id])).rows.every(c=>c.video_state==='unverified'));
   assert.ok((await pool.query('SELECT enabled FROM branches')).rows.every(b=>!b.enabled));assert.equal((await pool.query('SELECT count(*)::int n FROM device_credentials')).rows[0].n,0);
  });
 }finally{if(pool)await pool.end();await admin.query('DROP SCHEMA IF EXISTS '+schema+' CASCADE');await admin.query('SELECT pg_advisory_unlock(724153,53)');await admin.end();}
});

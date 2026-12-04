import test from 'node:test';
import assert from 'node:assert/strict';
import { randomUUID,createHash } from 'node:crypto';
import { readFile } from 'node:fs/promises';
import pg from 'pg';
import { createPool } from '../src/db/pool.js';
import { getDatabaseConfig } from '../src/config/env.js';
import { createApp } from '../src/app.js';
import { createInventoryAdmin } from '../src/inventory/admin.js';
import { createInventoryService } from '../src/inventory/service.js';

test('inventario real en esquema temporal: migracion, asociaciones y API administrativa', {skip:process.env.TEST_INVENTORY_POSTGRES!=='1'},async t=>{
  const schema='inventory_test_'+randomUUID().replaceAll('-','');
  assert.match(schema,/^inventory_test_[a-f0-9]{32}$/);
  const adminPool=createPool();let pool,server;
  try{
    await adminPool.query(`CREATE SCHEMA ${schema}`);
    pool=new pg.Pool({...getDatabaseConfig(),options:`-c search_path=${schema},pg_catalog`});
    for(const name of ['001_initial_schema.sql','002_pilot_branches.sql','003_device_inventory.sql','004_channel_signal_present.sql','005_device_replacements.sql','006_manual_isapi_targets.sql'])await pool.query(await readFile(new URL('../../database/migrations/'+name,import.meta.url),'utf8'));
    const service=createInventoryService(pool);
    const token='t'.repeat(43),tokenHash=createHash('sha256').update(token).digest('hex');
    server=createApp({database:pool,allowedOrigins:['http://tauri.localhost'],inventoryAdmin:createInventoryAdmin({tokenHash,production:false})}).listen(0,'127.0.0.1');
    await new Promise(resolve=>server.once('listening',resolve));
    const base=`http://127.0.0.1:${server.address().port}`;
    async function api(route,{method='GET',body}={}){return fetch(base+'/api'+route,{method,headers:{Origin:'http://tauri.localhost',Authorization:'Bearer '+token,...(body?{'Content-Type':'application/json'}:{})},body:body?JSON.stringify(body):undefined});}
    let pilots,camera35,camera65,extra,channel35;
    await t.test('pilotos idempotentes: dos DVR, ocho posiciones y ningun dato desconocido inventado',async()=>{
      const first=await service.seedPilots(),second=await service.seedPilots();pilots=first.devices;
      assert.deepEqual(second.devices.map(device=>device.id),first.devices.map(device=>device.id));
      assert.deepEqual(pilots.map(device=>device.model),['DS-7104HGHI-F1','DS-7104HGHI-M1/T']);
      assert.ok(pilots.every(device=>device.port===null&&device.protocol===null&&device.serial_number===null&&device.enabled===false));
      assert.equal((await pool.query('SELECT count(*)::int AS n FROM devices')).rows[0].n,2);
      assert.equal((await pool.query('SELECT count(*)::int AS n FROM dvr_channels')).rows[0].n,8);
      assert.ok((await service.channels(pilots[0].id)).every(channel=>channel.camera_device_id===null&&channel.last_checked_at===null&&channel.current_state==='unverified'));
      assert.ok((await pool.query('SELECT enabled FROM branches')).rows.every(branch=>!branch.enabled));
    });
    await t.test('API registra camaras en su sucursal y otro DVR de ocho canales',async()=>{
      async function create(body){const response=await api('/devices',{method:'POST',body});assert.equal(response.status,201);return (await response.json()).device;}
      camera35=await create({branch_number:35,name:'Cámara de prueba 35',device_type:'camera',ip_address:'172.168.135.20'});
      camera65=await create({branch_number:65,name:'Cámara de prueba 65',device_type:'camera',ip_address:'172.168.165.20'});
      extra=await create({branch_number:35,name:'DVR adicional de prueba',device_type:'dvr',ip_address:'172.168.135.9',channel_capacity:8,protocol:'https',port:443});
      const response=await api(`/devices/${extra.id}/channels`,{method:'POST',body:{channel_number:8,name:'Octavo',camera_device_id:camera35.id}});assert.equal(response.status,201);
    });
    await t.test('asocia una camara al canal correcto y conserva datos al repetir pilotos',async()=>{
      channel35=(await service.channels(pilots[0].id))[0];
      const response=await api(`/devices/${pilots[0].id}/channels/${channel35.id}`,{method:'PATCH',body:{name:'Caja principal',camera_device_id:camera35.id}});assert.equal(response.status,200);
      await service.seedPilots();
      const saved=(await service.channels(pilots[0].id))[0];assert.equal(saved.camera_device_id,camera35.id);assert.equal(saved.name,'Caja principal');
    });
    await t.test('rechaza camaras de otra sucursal, equipos no camara y canales fuera de capacidad',async()=>{
      assert.equal((await api(`/devices/${pilots[0].id}/channels/${channel35.id}`,{method:'PATCH',body:{camera_device_id:camera65.id}})).status,400);
      assert.equal((await api(`/devices/${pilots[0].id}/channels/${channel35.id}`,{method:'PATCH',body:{camera_device_id:extra.id}})).status,400);
      assert.equal((await api(`/devices/${extra.id}/channels`,{method:'POST',body:{channel_number:9}})).status,400);
      await assert.rejects(()=>pool.query('UPDATE dvr_channels SET camera_device_id=$1 WHERE id=$2',[camera65.id,channel35.id]),error=>error.code==='23503');
    });
    await t.test('duplicados e intentos concurrentes se resuelven sin duplicar registros',async()=>{
      const body={branch_number:35,name:'Duplicado',device_type:'dvr',ip_address:'172.168.135.8'};
      assert.equal((await api('/devices',{method:'POST',body})).status,409);
      const responses=await Promise.all([1,2].map(()=>api('/devices',{method:'POST',body:{...body,ip_address:'172.168.135.30'}})));
      assert.deepEqual(responses.map(response=>response.status).sort(),[201,409]);
      assert.equal((await pool.query("SELECT count(*)::int AS n FROM devices WHERE ip_address='172.168.135.30'")).rows[0].n,1);
    });
    await t.test('editar no permite romper asociaciones ni reducir capacidad por debajo de los canales',async()=>{
      assert.equal((await api(`/devices/${extra.id}`,{method:'PATCH',body:{channel_capacity:4}})).status,400);
      assert.equal((await api(`/devices/${pilots[0].id}`,{method:'PATCH',body:{branch_number:65}})).status,409);
      assert.equal((await api(`/devices/${camera35.id}`,{method:'PATCH',body:{branch_number:65}})).status,409);
      assert.equal((await service.get(extra.id)).channel_capacity,8);
      assert.equal((await service.get(camera35.id)).branch_number,35);
    });
    await t.test('API permite editar metadatos y filtrar o paginar el inventario',async()=>{
      assert.equal((await api(`/devices/${extra.id}`,{method:'PATCH',body:{name:'DVR editado',model:'Modelo informado'}})).status,200);
      const response=await api('/devices?branch_number=35&device_type=camera&limit=1&offset=0');assert.equal(response.status,200);const data=await response.json();assert.equal(data.total,1);assert.equal(data.devices[0].id,camera35.id);
      assert.equal((await service.get(extra.id)).name,'DVR editado');
    });
    await t.test('las respuestas no exponen credenciales ni permiten habilitar monitoreo',async()=>{
      await pool.query("INSERT INTO device_credentials(device_id,ciphertext,nonce,auth_tag,key_reference) VALUES($1,decode('aa','hex'),decode(repeat('01',12),'hex'),decode(repeat('02',16),'hex'),'test-key-reference')",[pilots[0].id]);
      const text=await (await api(`/devices/${pilots[0].id}`)).text();assert.doesNotMatch(text,/ciphertext|nonce|auth_tag|key_reference|test-key-reference/);
      assert.equal((await api(`/devices/${pilots[0].id}`,{method:'PATCH',body:{enabled:true}})).status,400);
      assert.equal((await api(`/devices/${pilots[0].id}/channels/${channel35.id}`,{method:'PATCH',body:{video_state:'normal'}})).status,400);
    });
    await t.test('un resultado historico se fecha y nunca se presenta como estado actual',async()=>{
      await pool.query("UPDATE dvr_channels SET video_state='no_video',last_checked_at='2020-01-01T00:00:00Z' WHERE id=$1",[channel35.id]);
      const data=await (await api(`/devices/${pilots[0].id}/channels`)).json();const channel=data.channels.find(channel=>channel.id===channel35.id);
      assert.equal(channel.current_state,'unverified');assert.equal(channel.observation_is_current,false);assert.equal(channel.last_video_state,'no_video');assert.match(channel.last_checked_at,/^2020-/);
    });
    await t.test('registro piloto API exige confirmacion y conserva sucursales deshabilitadas',async()=>{
      assert.equal((await api('/inventory/pilots',{method:'POST',body:{}})).status,400);
      assert.equal((await api('/inventory/pilots',{method:'POST',body:{confirm:'REGISTER_PILOTS'}})).status,200);
      assert.ok((await pool.query('SELECT enabled FROM branches WHERE number IN (35,65)')).rows.every(branch=>!branch.enabled));
    });
  }finally{
    if(server)await new Promise(resolve=>server.close(resolve));
    if(pool)await pool.end();
    await adminPool.query(`DROP SCHEMA IF EXISTS ${schema} CASCADE`);
    await adminPool.end();
  }
});

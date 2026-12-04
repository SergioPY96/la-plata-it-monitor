import test from 'node:test';
import assert from 'node:assert/strict';
import { randomUUID } from 'node:crypto';
import { readFile } from 'node:fs/promises';
import pg from 'pg';
import { createPool } from '../src/db/pool.js';
import { getDatabaseConfig } from '../src/config/env.js';
import { createDiagnosticService } from '../src/diagnostics/service.js';
import { createCredentialStore } from '../src/diagnostics/credentials.js';
import { createInventoryService } from '../src/inventory/service.js';
import { DiagnosticError } from '../src/diagnostics/errors.js';
import { PATHS } from '../src/adapters/recorders/hikvision/transport.js';

test('diagnóstico manual con PostgreSQL aislado y SOLO respuestas ISAPI simuladas',{skip:process.env.TEST_DIAGNOSTICS_POSTGRES!=='1'},async t=>{
 const schema='diagnostics_test_'+randomUUID().replaceAll('-','');assert.match(schema,/^diagnostics_test_[a-f0-9]{32}$/);const admin=createPool();let pool;
 try{
  // Coordinar solo estas suites: los límites ISAPI son globales entre esquemas.
  await admin.query('SELECT pg_advisory_lock(724153,53)');
  await admin.query('CREATE SCHEMA '+schema);pool=new pg.Pool({...getDatabaseConfig(),max:10,options:'-c search_path='+schema+',pg_catalog'});
  for(const name of ['001_initial_schema.sql','002_pilot_branches.sql','003_device_inventory.sql','004_channel_signal_present.sql','005_device_replacements.sql','006_manual_isapi_targets.sql'])await pool.query(await readFile(new URL('../../database/migrations/'+name,import.meta.url),'utf8'));
  const pilots=(await createInventoryService(pool).seedPilots()).devices;await pool.query("UPDATE devices SET port=80,protocol='http'");
  const targetEntries=pilots.map(d=>({device_id:d.id,ip:d.ip_address,port:80,protocol:'http',allow_insecure_http:true}));
  const credentialStore=createCredentialStore(pool,{keyProvider:async()=>Buffer.alloc(32,9)}),calls=[];
  let gate,started,fail=false;
  const transportFactory=target=>({async get(path){
   calls.push({id:target.deviceId,path});if(gate&&path===PATHS.info){started?.();await gate;}
   if(fail)throw new DiagnosticError('authentication','PRIVATE_PASSWORD');
   if(path===PATHS.info)return {body:'<DeviceInfo><model>DS-7104HGHI</model></DeviceInfo>',authenticated:true};
   if(path===PATHS.channels&&target.ip==='172.168.135.8')throw new DiagnosticError('unsupported','Old firmware');
   if(path===PATHS.legacyChannels)return {body:'<VideoInputChannelList><VideoInputChannel><id>4</id><resDesc>NO VIDEO</resDesc></VideoInputChannel></VideoInputChannelList>',authenticated:true};
   if(path===PATHS.channels)return {body:JSON.stringify({ChanStatus:[1,2,3,4].map(chanNo=>({chanNo,online:1,record:1,signal:0}))}),authenticated:true};
   return {body:'<Storage><hddList><hdd><id>1</id><status>ok</status><freeSpace>0</freeSpace></hdd></hddList></Storage>',authenticated:true};
  },async searchLogs(body){calls.push({id:target.deviceId,path:PATHS.logSearch,body});assert.match(body,/<maxResults>100<\/maxResults>/);return {body:'<CMSearchResult><responseStatus>true</responseStatus><responseStatusStrg>NO MATCHES</responseStatusStrg><numOfMatches>0</numOfMatches><matchList/></CMSearchResult>',authenticated:true};}});
  const options={targets:()=>targetEntries,credentialStore,transportFactory},service=createDiagnosticService(pool,options),other=createDiagnosticService(pool,options);
  await t.test('importar/inicializar no consulta equipos; configura credenciales cifradas sin conexión',async()=>{
   assert.equal(calls.length,0);for(const d of pilots)assert.deepEqual(await service.configureCredentials(d.id,{username:'test-user',password:'SIMULATED_SECRET'}),{configured:true});assert.equal(calls.length,0);
   const encrypted=(await pool.query('SELECT ciphertext FROM device_credentials')).rows;assert.ok(encrypted.every(row=>!row.ciphertext.toString().includes('SIMULATED_SECRET')));
  });
  let first;
  await t.test('F1 conserva historial, usa alternativa y actualiza solo el canal registrado correcto',async()=>{
   first=(await service.run(pilots[0].id)).check;assert.equal(first.status,'critical');assert.equal(first.details.channels_method,'video_inputs');assert.equal(first.details.storage.state,'normal');assert.equal(first.details.storage.hdd_events.state,'verified');assert.equal(first.details.storage.hdd_events.complete,true);assert.ok(calls.some(c=>c.path===PATHS.logSearch&&c.body));assert.ok(first.finished_at&&first.latency_ms>=0);
   const channels=(await pool.query('SELECT channel_number,video_state,last_checked_at FROM dvr_channels WHERE device_id=$1 ORDER BY channel_number',[pilots[0].id])).rows;assert.deepEqual(channels.map(c=>c.video_state),['unverified','unverified','unverified','no_video']);assert.ok(channels.every(c=>c.last_checked_at));
   assert.equal((await pool.query("SELECT count(*)::int n FROM checks WHERE device_id=$1 AND check_type='isapi_channel'",[pilots[0].id])).rows[0].n,4);
  });
  await t.test('M1/T normal con HDD lleno; fallo posterior no reescribe resultado previo ni da Normal actual',async()=>{
   const good=(await service.run(pilots[1].id)).check;assert.equal(good.status,'ok');assert.equal(good.details.storage.disks[0].free_space,0);
   fail=true;const bad=(await service.run(pilots[1].id)).check;fail=false;assert.equal(bad.details.category,'authentication');assert.doesNotMatch(JSON.stringify(bad),/PRIVATE_PASSWORD|SIMULATED_SECRET/);
   const history=await service.history(pilots[1].id);assert.equal(history.total,2);assert.equal(history.checks[1].id,good.id);assert.equal(history.checks[1].status,'ok');assert.ok(history.checks.every(c=>c.observation_is_current===false));
   assert.ok((await pool.query('SELECT video_state FROM dvr_channels WHERE device_id=$1',[pilots[1].id])).rows.every(c=>c.video_state==='unverified'));
  });
  await t.test('bloqueo por equipo entre instancias y límite global dos; sin cola ni consultas duplicadas',async()=>{
   let release;gate=new Promise(r=>release=r);let signalStart;const waiting=new Promise(r=>signalStart=r);started=signalStart;
   const running=service.run(pilots[0].id);await waiting;
   try{
    await assert.rejects(()=>other.run(pilots[0].id),e=>e.status===409);
    await assert.rejects(()=>other.configureCredentials(pilots[0].id,{username:'u',password:'p'}),e=>e.status===409);
    const client=await pool.connect();try{const slots=await client.query('SELECT pg_try_advisory_lock(724105,1) a,pg_try_advisory_lock(724105,2) b');assert.ok(slots.rows[0].a||slots.rows[0].b);await assert.rejects(()=>other.run(pilots[1].id),e=>e.status===429);}finally{await client.query('SELECT pg_advisory_unlock_all()');client.release();}
   }finally{gate=null;release();started=null;await running;}
   assert.equal((await other.run(pilots[1].id)).check.status,'ok');
  });
  await t.test('cambio durante consulta registra conflicto sin aplicar estados a otro destino',async()=>{
   let release,signalStart;gate=new Promise(r=>release=r);const waiting=new Promise(r=>signalStart=r);started=signalStart;const running=service.run(pilots[0].id);await waiting;
   await pool.query('UPDATE devices SET port=8081 WHERE id=$1',[pilots[0].id]);gate=null;release();started=null;const result=(await running).check;assert.equal(result.details.category,'configuration_changed');assert.equal(result.status,'error');await pool.query('UPDATE devices SET port=80 WHERE id=$1',[pilots[0].id]);
   const capability=(await pool.query('SELECT capabilities FROM devices WHERE id=$1',[pilots[0].id])).rows[0].capabilities;assert.equal(capability.isapi.channels_method,'video_inputs');
  });
  await t.test('cambio de destino impide reutilizar secretos y resultados no se aplican a nueva configuración',async()=>{
   await pool.query('UPDATE devices SET port=8080 WHERE id=$1',[pilots[1].id]);const before=calls.length;
   await assert.rejects(()=>service.run(pilots[1].id),e=>e.status===403);assert.equal(calls.length,before);
   targetEntries[1].port=8080;await assert.rejects(()=>service.run(pilots[1].id),e=>e.category==='configuration');assert.equal(calls.length,before);
   assert.ok((await service.history(pilots[1].id)).checks.every(c=>!c.configuration_matches));
  });
  await t.test('operación manual no habilita sucursales, monitoreo ni incidencias y no inventa cámaras',async()=>{
   assert.ok((await pool.query('SELECT enabled FROM branches')).rows.every(b=>!b.enabled));assert.ok((await pool.query('SELECT enabled FROM devices')).rows.every(d=>!d.enabled));assert.equal((await pool.query('SELECT count(*)::int n FROM incidents')).rows[0].n,0);assert.equal((await pool.query("SELECT count(*)::int n FROM devices WHERE device_type='camera'")).rows[0].n,0);
   const unchanged=(await pool.query('SELECT details FROM checks WHERE id=$1',[first.id])).rows[0].details;assert.equal(unchanged.channels.find(c=>c.number===4).state,'no_video');
  });
 }finally{if(pool)await pool.end();await admin.query('DROP SCHEMA IF EXISTS '+schema+' CASCADE');await admin.query('SELECT pg_advisory_unlock(724153,53)');await admin.end();}
});

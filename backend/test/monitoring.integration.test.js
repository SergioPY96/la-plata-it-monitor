import test from 'node:test';
import assert from 'node:assert/strict';
import {randomUUID,randomBytes} from 'node:crypto';
import {readFile,readdir} from 'node:fs/promises';
import pg from 'pg';
import runner from '../scripts/test-replacement.cjs';
import {getDatabaseConfig} from '../src/config/env.js';
import {createMonitoringService} from '../src/monitoring/service.js';
import {createDiagnosticService} from '../src/diagnostics/service.js';
import {createCredentialStore} from '../src/diagnostics/credentials.js';
import {createInventoryService} from '../src/inventory/service.js';
import {DiagnosticError} from '../src/diagnostics/errors.js';
import {PATHS} from '../src/adapters/recorders/hikvision/transport.js';

test('programador PostgreSQL independiente, DVR simulados, reinicios, permisos e historial',{skip:process.env.TEST_REPLACEMENT_E2E!=='1',timeout:120000},async t=>{
 const config=getDatabaseConfig();runner.assertTestDatabase(config.database);assert.equal(config.database,process.env.REPLACEMENT_TEST_DATABASE);assert.equal(config.host,'127.0.0.1');
 const admin=new pg.Pool({...config,max:1}),schema='monitoring_'+randomUUID().replaceAll('-','');let pool,first,second,restarted;
 const configure={confirm:'CONFIGURE_MONITORING',enabled:true},calls=[];let gate,notify,fail=false;
 try{
  await admin.query('SELECT pg_advisory_lock(724153,53)');await admin.query('CREATE SCHEMA '+schema);pool=new pg.Pool({...config,max:12,options:'-c search_path='+schema+',pg_catalog'});
  for(const name of (await readdir(new URL('../../database/migrations/',import.meta.url))).filter(n=>/^\d+_.*\.sql$/.test(n)).sort())await pool.query(await readFile(new URL('../../database/migrations/'+name,import.meta.url),'utf8'));
  const inventory=createInventoryService(pool),pilots=(await inventory.seedPilots()).devices;
  const branch=(await pool.query('SELECT id FROM branches WHERE number=35')).rows[0].id;
  await pool.query("UPDATE devices SET ip_address=CASE WHEN id=$1 THEN '203.0.113.35'::inet ELSE '203.0.113.65'::inet END,port=80,protocol='http'",[pilots[0].id]);
  const entries=(await pool.query('SELECT id,host(ip_address) ip FROM devices')).rows.map(d=>({device_id:d.id,ip:d.ip,port:80,protocol:'http',allow_insecure_http:true}));
  const store=createCredentialStore(pool,{keyProvider:async()=>randomKey}),randomKey=randomBytes(32);
  const diagnostics=createDiagnosticService(pool,{securityCheck:async()=>{},targets:()=>entries,discoveryTargets:()=>[],credentialStore:store,transportFactory:(target,credentials,{signal})=>({async get(endpoint){
   assert.ok(entries.some(e=>e.ip===target.ip));assert.equal(credentials.password,'FAKE_ONLY_61');calls.push({id:target.deviceId,endpoint});
   if(endpoint===PATHS.info&&gate){notify?.();await new Promise((resolve,reject)=>{const aborted=()=>reject(new DiagnosticError('timeout','Simulated'));signal.addEventListener('abort',aborted,{once:true});gate.then(()=>{signal.removeEventListener('abort',aborted);resolve();});});}
   if(fail)throw new DiagnosticError('authentication','FAKE_ONLY_61');
   if(endpoint===PATHS.info)return {authenticated:true,body:'<DeviceInfo><model>SIMULATED</model></DeviceInfo>'};
   if(endpoint===PATHS.channels){if(target.deviceId===String(pilots[0].id))throw new DiagnosticError('unsupported','Legacy fixture');return {body:JSON.stringify({ChanStatus:[1,2,3,4].map(chanNo=>({chanNo,online:1,record:0,signal:0}))})};}
   if(endpoint===PATHS.legacyChannels)return {body:'<VideoInputChannelList>'+[1,2,3,4].map(n=>'<VideoInputChannel><id>'+n+'</id><resDesc>'+(n===4?'NO VIDEO':'HD720P25')+'</resDesc></VideoInputChannel>').join('')+'</VideoInputChannelList>'};
   if(endpoint===PATHS.storage)return {body:'<HDDList><hdd><id>1</id><status>normal</status><freeSpace>0</freeSpace></hdd></HDDList>'};
   assert.fail('Unexpected endpoint '+endpoint);
  },search(){assert.fail('No automated recording searches');}})});
  first=createMonitoringService(pool,{securityCheck:async()=>{},startupDelayMs:0,dispatchSpacingMs:0,diagnosticService:diagnostics,heartbeatMs:10});second=createMonitoringService(pool,{securityCheck:async()=>{},startupDelayMs:0,dispatchSpacingMs:0,diagnosticService:diagnostics});
  const deviceId=pilots[0].id;
  const due=id=>pool.query("UPDATE device_monitoring SET next_due_at=now()-interval '1 second' WHERE device_id=$1",[id]);
  const count=async()=>Number((await pool.query("SELECT count(*) n FROM checks WHERE check_type='automatic_isapi'")).rows[0].n);
  await t.test('migración e inicio no habilitan sucursales ni dispositivos, ni consultan DVR',async()=>{
   assert.ok((await pool.query('SELECT enabled FROM branches')).rows.every(r=>!r.enabled));assert.ok((await pool.query('SELECT enabled FROM devices')).rows.every(r=>!r.enabled));
   assert.equal((await pool.query('SELECT * FROM device_monitoring')).rowCount,0);await first.start();await new Promise(r=>setTimeout(r,25));assert.equal(calls.length,0);assert.equal(first.runtime().active,false);
  });
  await t.test('activar dispositivo valida credenciales y permiso sin consultar DVR; intervalo inicial 900',async()=>{
   await assert.rejects(()=>first.configureDevice(deviceId,{...configure,interval_seconds:900}));assert.equal((await inventory.get(deviceId)).enabled,false);
   for(const d of pilots)await diagnostics.configureCredentials(d.id,{username:'simulated',password:'FAKE_ONLY_61'});
   await first.configureDevice(deviceId,{...configure,interval_seconds:900});assert.equal((await first.status(deviceId)).monitoring.interval_seconds,900);assert.equal(calls.length,0);
   await due(deviceId);await first.tick();assert.equal(calls.length,0);
  });
  // El resto se controla con tick explícito para no depender del reloj del equipo.
  await first.stop();first=createMonitoringService(pool,{securityCheck:async()=>{},startupDelayMs:0,dispatchSpacingMs:0,diagnosticService:diagnostics,heartbeatMs:10});
  await t.test('requiere sucursal, dispositivo y activación runtime independientes',async()=>{
   await first.setRuntime(true);await first.tick();assert.equal(calls.length,0);
   await first.configureBranch(35,configure);await first.configureDevice(deviceId,{...configure,enabled:false,interval_seconds:900});await first.tick();assert.equal(calls.length,0);
   await first.configureDevice(deviceId,{...configure,interval_seconds:900});await first.tick();assert.equal(await count(),1);
   const check=(await diagnostics.history(deviceId)).checks[0];assert.equal(check.details.source,'automatic');assert.equal(check.details.storage.state,'normal');assert.equal(check.details.channels[3].state,'no_video');assert.equal(check.details.channels[0].record,null);assert.equal(check.status,'critical');
   const children=(await pool.query("SELECT details FROM checks WHERE details->>'parent_check_id'=$1",[check.id])).rows;assert.ok(children.length>0&&children.every(c=>c.details.source==='automatic'));assert.equal((await diagnostics.recordingHistory(deviceId)).total,0);
  });
  await t.test('reclamo persistente no repite tras reinicio; no hay recuperación masiva de intervalos',async()=>{
   const n=calls.length;await first.tick();assert.equal(calls.length,n);
   restarted=createMonitoringService(pool,{securityCheck:async()=>{},startupDelayMs:0,dispatchSpacingMs:0,diagnosticService:diagnostics});assert.equal(restarted.runtime().active,false);await restarted.tick();assert.equal(restarted.runtime().active,true);assert.equal(calls.length,n);
   const future=(await first.status(deviceId)).monitoring.next_due_at;await restarted.configureDevice(deviceId,{...configure,interval_seconds:60});assert.deepEqual((await first.status(deviceId)).monitoring.next_due_at,future);
  });
  await t.test('dos instancias reclaman un vencimiento una sola vez, bloqueo compartido con manual',async()=>{
   await second.setRuntime(true);await due(deviceId);let release;gate=new Promise(r=>release=r);const began=new Promise(r=>notify=r);const running=first.tick();await began;
   try{await second.tick();await assert.rejects(()=>diagnostics.run(deviceId),e=>e.category==='busy');assert.equal((await first.status(deviceId)).monitoring.last_outcome,'completed');}
   finally{gate=null;notify=null;release();await running;}
   assert.equal(await count(),2);assert.equal((await first.status(deviceId)).monitoring.last_outcome,'completed');
  });
  await t.test('lease persiste ante caída sin reejecutar trabajo; incluso si vencimiento está atrasado',async()=>{
   await pool.query("UPDATE device_monitoring SET claim_token=$2,lease_until=now()+interval '60 seconds',next_due_at=now()-interval '1 hour' WHERE device_id=$1",[deviceId,randomUUID()]);const n=calls.length;await restarted.tick();assert.equal(calls.length,n);
   await pool.query("UPDATE device_monitoring SET lease_until=now()-interval '1 second' WHERE device_id=$1",[deviceId]);await restarted.tick();assert.equal(await count(),3);await restarted.tick();assert.equal(await count(),3);
  });
  await t.test('capacidad global compartida dos y sin reintentos inmediatos al estar ocupado',async()=>{
   const lock=await pool.connect();try{await lock.query('SELECT pg_advisory_lock(724105,1),pg_advisory_lock(724105,2)');await due(deviceId);const n=calls.length;await first.tick();assert.equal(calls.length,n);assert.equal((await first.status(deviceId)).monitoring.last_outcome,'busy');await first.tick();assert.equal(calls.length,n);}
   finally{await lock.query('SELECT pg_advisory_unlock_all()');lock.release();}
  });
  await t.test('autenticación fallida conserva checks previos y queda diferenciada de señal/HDD',async()=>{
   const historyBefore=await diagnostics.history(deviceId);fail=true;await due(deviceId);try{await first.tick();}finally{fail=false;}
   const history=await diagnostics.history(deviceId);assert.equal(history.total,historyBefore.total+1);assert.equal(history.checks[0].details.category,'authentication');assert.equal(history.checks[0].details.source,'automatic');assert.equal(history.checks[0].details.storage.state,'unverified');assert.equal(JSON.stringify(history).includes('FAKE_ONLY_61'),false);assert.deepEqual(history.checks.slice(1),historyBefore.checks);
  });
  await t.test('destino cambiado, permiso ausente y equipo reemplazado no generan consultas',async()=>{
   const n=calls.length;await pool.query('UPDATE devices SET port=8080 WHERE id=$1',[deviceId]);await due(deviceId);await first.tick();assert.equal(calls.length,n);assert.equal((await first.status(deviceId)).monitoring.last_outcome,'error');await pool.query('UPDATE devices SET port=80 WHERE id=$1',[deviceId]);
   await pool.query("UPDATE devices SET lifecycle_status='replaced',enabled=false,retired_at=now() WHERE id=$1",[deviceId]);await due(deviceId);await first.tick();assert.equal(calls.length,n);await assert.rejects(()=>first.configureDevice(deviceId,{...configure,interval_seconds:900}));
   await pool.query("UPDATE devices SET lifecycle_status='active',enabled=true,retired_at=NULL WHERE id=$1",[deviceId]);
  });
  await t.test('programador funciona sin aplicación Windows y pausa cancela consulta en curso',async()=>{
   await due(deviceId);await first.start();for(let n=0;n<100&&await count()<5;n++)await new Promise(r=>setTimeout(r,10));assert.equal(await count(),5);await first.tick();
   let release;gate=new Promise(r=>release=r);const began=new Promise(r=>notify=r);await due(deviceId);const work=first.tick();await began;await first.setRuntime(false);await work;gate=null;release();notify=null;assert.equal(first.runtime().active,false);const n=calls.length;await due(deviceId);await first.tick();assert.equal(calls.length,n);
  });
  await t.test('historial manual/automático compartido, grabaciones independientes y auditoría sin secretos',async()=>{
   const manual=(await diagnostics.run(deviceId)).check;assert.equal(manual.details.source,'manual');const history=await diagnostics.history(deviceId);assert.ok(history.checks.some(c=>c.details.source==='automatic'));assert.equal(history.checks[0].id,manual.id);assert.equal((await diagnostics.recordingHistory(deviceId)).total,0);
   assert.ok((await pool.query('SELECT * FROM monitoring_audit')).rowCount>=8);assert.ok(calls.every(c=>c.endpoint!==PATHS.search&&c.endpoint!==PATHS.time));assert.equal((await pool.query("SELECT * FROM incidents WHERE origin='automatic' AND problem_type='signal'")).rowCount,1);
   await first.configureBranch(35,{...configure,enabled:false});await first.configureDevice(deviceId,{...configure,enabled:false,interval_seconds:900});assert.ok((await pool.query('SELECT enabled FROM branches')).rows.every(b=>!b.enabled));
  });
 }finally{
  await first?.stop();await second?.stop();await restarted?.stop();await pool?.end();await admin.query('DROP SCHEMA IF EXISTS '+schema+' CASCADE');await admin.query('SELECT pg_advisory_unlock_all()');await admin.end();
 }
});

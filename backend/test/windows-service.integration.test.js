import test from 'node:test';
import assert from 'node:assert/strict';
import {randomUUID,randomBytes,createHash} from 'node:crypto';
import {readFile,readdir} from 'node:fs/promises';
import https from 'node:https';
import pg from 'pg';
import runner from '../scripts/test-replacement.cjs';
import {getDatabaseConfig} from '../src/config/env.js';
import {createApp} from '../src/app.js';
import {createInventoryAdmin} from '../src/inventory/admin.js';
import {branchesCors} from '../src/middleware/branches-cors.js';
import {createInventoryService} from '../src/inventory/service.js';
import {createMonitoringService} from '../src/monitoring/service.js';
import {createDiagnosticService} from '../src/diagnostics/service.js';
import {createCredentialStore} from '../src/diagnostics/credentials.js';
import {startServiceBackend,serviceLogger} from '../src/windows-service/runtime.js';
import {PATHS} from '../src/adapters/recorders/hikvision/transport.js';
test('servicio HTTPS + PostgreSQL independiente: persistencia, instancias concurrentes, fallos y recuperación; ISAPI simulado',{skip:process.env.TEST_REPLACEMENT_E2E!=='1',timeout:120000},async t=>{
 const config=getDatabaseConfig();runner.assertTestDatabase(config.database);assert.equal(config.database,process.env.REPLACEMENT_TEST_DATABASE);assert.equal(config.host,'127.0.0.1');const schema='service_'+randomUUID().replaceAll('-',''),admin=new pg.Pool({...config,max:1});let pool,runtimePool,dbDown=false,keyDown=false;const runtimeRole='service_runtime_'+randomUUID().replaceAll('-','');const services=[],logs=[],calls=[],token='x'.repeat(43),key=randomBytes(32);
 const cert=await readFile(new URL('./fixtures/service-test-cert.pem',import.meta.url)),certKey=await readFile(new URL('./fixtures/service-test-key.pem',import.meta.url));
 try{
  await admin.query('SELECT pg_advisory_lock(724153,53)');await admin.query('CREATE SCHEMA '+schema);pool=new pg.Pool({...config,max:12,options:'-c search_path='+schema+',pg_catalog'});
  for(const file of (await readdir(new URL('../../database/migrations/',import.meta.url))).filter(n=>/^\d+_.*\.sql$/.test(n)).sort())await pool.query(await readFile(new URL('../../database/migrations/'+file,import.meta.url),'utf8'));
  const runtimePassword=randomBytes(32).toString('hex');
  await admin.query('CREATE ROLE '+runtimeRole+" LOGIN NOSUPERUSER NOCREATEDB NOCREATEROLE NOREPLICATION PASSWORD '"+runtimePassword+"'");
  await pool.query('GRANT USAGE ON SCHEMA '+schema+' TO '+runtimeRole);
  await pool.query('GRANT SELECT,INSERT,UPDATE ON ALL TABLES IN SCHEMA '+schema+' TO '+runtimeRole);
  await pool.query('GRANT USAGE,SELECT ON ALL SEQUENCES IN SCHEMA '+schema+' TO '+runtimeRole);
  runtimePool=new pg.Pool({...config,user:runtimeRole,password:runtimePassword,max:12,options:'-c search_path='+schema+',pg_catalog'});
  await pool.query("INSERT INTO branches(number,name) VALUES(64,'FICTICIA servicio Windows')");const db={query(...args){if(dbDown)throw Error('PRIVATE_DB');return runtimePool.query(...args);},connect(...args){if(dbDown)throw Error('PRIVATE_DB');return runtimePool.connect(...args);},end:async()=>{}};
  const inventory=createInventoryService(db),device=await inventory.create({branch_number:64,name:'DVR FICTICIO servicio',device_type:'dvr',manufacturer:'Hikvision',ip_address:'203.0.113.64',port:80,protocol:'http',channel_capacity:4});
  const targets=[{device_id:device.id,ip:'203.0.113.64',port:80,protocol:'http',allow_insecure_http:true}],securityCheck=async()=>{if(keyDown)throw Object.assign(Error('PRIVATE_KEY'),{category:'credentials_unavailable',status:503});};
  const diagnostics=createDiagnosticService(db,{securityCheck,targets:()=>targets,discoveryTargets:()=>[],credentialStore:createCredentialStore(db,{keyProvider:async()=>key}),transportFactory:()=>({async get(path){calls.push(path);if(path===PATHS.info)return {authenticated:true,body:'<DeviceInfo><model>SIMULATED</model></DeviceInfo>'};if(path===PATHS.channels)return {body:JSON.stringify({ChanStatus:[1,2,3,4].map(chanNo=>({chanNo,online:1,signal:0,record:0}))})};if(path===PATHS.storage)return {body:'<HDDList><hdd><id>1</id><status>normal</status></hdd></HDDList>'};assert.fail('Unexpected endpoint');},search(){assert.fail('Automatic recordings forbidden');}})});
  await diagnostics.configureCredentials(device.id,{username:'fake',password:'FAKE_SERVICE_ONLY'});
  const inventoryAdmin=createInventoryAdmin({tokenHash:createHash('sha256').update(token).digest('hex'),production:true}),allowedOrigins=['https://tauri.localhost'];
  async function start(){const monitoring=createMonitoringService(db,{diagnosticService:diagnostics,securityCheck,startupDelayMs:0,dispatchSpacingMs:0});const app=createApp({database:db,allowedOrigins,inventoryAdmin,diagnosticService:diagnostics,monitoringService:monitoring});const service=await startServiceBackend({dependencies:{createApp:()=>app,getServerConfig:()=>({host:'127.0.0.1',port:0}),getTlsOptions:()=>({cert,key:certKey}),securityCheck,inventoryAdmin,allowedOrigins,branchesCors},log:serviceLogger(s=>logs.push(s)),heartbeatMs:10000});service.monitoring=monitoring;services.push(service);return service;}
  const health=server=>new Promise((resolve,reject)=>{const req=https.get({hostname:'127.0.0.1',port:server.address().port,path:'/api/service/health',ca:cert,headers:{Authorization:'Bearer '+token}},res=>{let data='';res.on('data',c=>data+=c);res.on('end',()=>resolve({status:res.statusCode,body:JSON.parse(data)}));});req.on('error',reject);});
  const due=()=>pool.query("UPDATE device_monitoring SET next_due_at=now()-interval '1 second' WHERE device_id=$1",[device.id]);const count=async()=>(await pool.query("SELECT count(*)::int n FROM checks WHERE check_type='automatic_isapi' AND finished_at IS NOT NULL")).rows[0].n;
  let first=await start(),second;
  await t.test('rol runtime limitado puede operar sin superusuario, DDL ni permisos de borrado',async()=>{
   const role=(await runtimePool.query('SELECT rolsuper,rolcreatedb,rolcreaterole,rolreplication FROM pg_roles WHERE rolname=current_user')).rows[0];assert.ok(Object.values(role).every(v=>v===false));
   await assert.rejects(()=>runtimePool.query('CREATE TABLE forbidden_service(id int)'),e=>e.code==='42501');
   await assert.rejects(()=>runtimePool.query('DELETE FROM checks WHERE false'),e=>e.code==='42501');
  });
  await t.test('inicio separado sin cliente y salud HTTPS no habilitan nada ni consultan equipos',async()=>{assert.equal((await health(first.server)).status,200);assert.equal((await health(first.server)).body.scheduler_status,'disabled');assert.equal(calls.length,0);assert.ok((await pool.query('SELECT enabled FROM branches')).rows.every(r=>!r.enabled));});
  await t.test('consentimiento en PostgreSQL se recupera entre ciclos de vida; no repite al reiniciar',async()=>{
   await first.monitoring.configureBranch(64,{confirm:'CONFIGURE_MONITORING',enabled:true});await first.monitoring.configureDevice(device.id,{confirm:'CONFIGURE_MONITORING',enabled:true,interval_seconds:900});await first.monitoring.setRuntime(true);await due();await first.monitoring.tick();assert.equal(await count(),1);assert.equal(await first.stop(),true);
   first=await start();assert.equal((await health(first.server)).body.scheduler_status,'active');await first.monitoring.tick();assert.equal(await count(),1);
  });
  await t.test('dos instancias HTTPS comparten reservas, cupos y vencimiento; una verificación',async()=>{second=await start();await due();await Promise.all([first.monitoring.tick(),second.monitoring.tick()]);assert.equal(await count(),2);});
  await t.test('PostgreSQL caído y clave ausente impiden consultas; salud sanitizada y recuperación',async()=>{
   for(const kind of ['db','key']){await due();const n=calls.length;dbDown=kind==='db';keyDown=kind==='key';await first.monitoring.tick();const state=await health(first.server);assert.equal(state.status,503);assert.equal(state.body.reason,kind==='db'?'database_unavailable':'credentials_unavailable');assert.equal(calls.length,n);assert.doesNotMatch(JSON.stringify(state),/PRIVATE/);dbDown=false;keyDown=false;await first.monitoring.tick();assert.equal((await health(first.server)).status,200);}
  });
  await t.test('pausa persiste al parar/reiniciar, historial conservado y sin búsquedas automáticas',async()=>{
   await first.monitoring.setRuntime(false);await second.stop();await first.stop();const n=calls.length,old=await count();const fresh=await start();await due();await fresh.monitoring.tick();assert.equal((await health(fresh.server)).body.scheduler_status,'paused');assert.equal(calls.length,n);assert.equal(await count(),old);assert.ok(calls.every(p=>p!==PATHS.search&&p!==PATHS.time));assert.doesNotMatch(logs.join(''),/FAKE_SERVICE_ONLY|PRIVATE|203\.0\.113|password/i);assert.ok(logs.some(l=>l.includes('service_stopped')));assert.ok((await pool.query("SELECT * FROM monitoring_audit WHERE action='runtime_restore'")).rowCount>0);
  });
 }finally{dbDown=false;keyDown=false;for(const service of services)await service.stop();await runtimePool?.end();await pool?.end();await admin.query('DROP SCHEMA IF EXISTS '+schema+' CASCADE');await admin.query('DROP ROLE IF EXISTS '+runtimeRole);await admin.query('SELECT pg_advisory_unlock_all()');await admin.end();}
});
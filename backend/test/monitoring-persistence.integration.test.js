import test from 'node:test';
import assert from 'node:assert/strict';
import {randomUUID,randomBytes} from 'node:crypto';
import {readFile,readdir} from 'node:fs/promises';
import pg from 'pg';
import runner from '../scripts/test-replacement.cjs';
import {getDatabaseConfig} from '../src/config/env.js';
import {createMonitoringService} from '../src/monitoring/service.js';
import {createMonitoringSecurityCheck} from '../src/monitoring/control.js';
import {createDiagnosticService} from '../src/diagnostics/service.js';
import {createCredentialStore} from '../src/diagnostics/credentials.js';
import {createDiscoveryService} from '../src/inventory/discovery.js';
import {createInventoryService} from '../src/inventory/service.js';
import {DiagnosticError} from '../src/diagnostics/errors.js';
import {PATHS} from '../src/adapters/recorders/hikvision/transport.js';

test('persistencia global real en PostgreSQL independiente: reinicios, permisos, pausas y fallos simulados',{skip:process.env.TEST_REPLACEMENT_E2E!=='1',timeout:120000},async t=>{
 const config=getDatabaseConfig();runner.assertTestDatabase(config.database);assert.equal(config.database,process.env.REPLACEMENT_TEST_DATABASE);assert.equal(config.host,'127.0.0.1');
 const admin=new pg.Pool({...config,max:1}),schema='persistent_'+randomUUID().replaceAll('-',''),instances=[];let pool;
 let dbDown=false,keyDown=false,policyDown=false,fault=false,gate,gateRelease,signalStart,gatePath=PATHS.info;const calls=[],key=randomBytes(32);
 try{
  await admin.query('SELECT pg_advisory_lock(724153,53)');await admin.query('CREATE SCHEMA '+schema);pool=new pg.Pool({...config,max:12,options:'-c search_path='+schema+',pg_catalog'});
  for(const file of (await readdir(new URL('../../database/migrations/',import.meta.url))).filter(n=>/^\d+_.*\.sql$/.test(n)).sort()){
   if(file==='009_persistent_monitoring.sql')await pool.query("INSERT INTO monitoring_audit(action,instance_id,enabled) VALUES('runtime_activate',$1,true)",[randomUUID()]);
   await pool.query(await readFile(new URL('../../database/migrations/'+file,import.meta.url),'utf8'));
  }
  await pool.query("INSERT INTO branches(number,name) VALUES(64,'FICTICIA persistencia 6.3.1')");
  const database={query(...args){if(dbDown)return Promise.reject(Error('PRIVATE_DB'));return pool.query(...args);},connect(...args){if(dbDown)return Promise.reject(Error('PRIVATE_DB'));return pool.connect(...args);}};
  const keyProvider=async()=>{if(keyDown)throw Error('PRIVATE_KEY');return key;};
  const securityCheck=createMonitoringSecurityCheck({keyProvider,targets:()=>[],discoveryTargets:()=>[],tokenHash:()=>policyDown?null:'a'.repeat(64)});
  const store=createCredentialStore(database,{keyProvider}),approved=['203.0.113.14','203.0.113.16'].map(ip=>({branch_number:64,ip,port:80,protocol:'http',allow_insecure_http:true}));
  const transportFactory=(target,credentials,{signal}={})=>({async get(path){
   assert.ok(approved.some(t=>t.ip===target.ip));assert.equal(credentials.password,'FAKE_631_ONLY');calls.push({id:target.deviceId,path});
   if(gate&&path===gatePath){signalStart?.(String(target.deviceId));await gate;}
   if(signal?.aborted)throw new DiagnosticError('timeout','Simulated cancellation');
   const count=target.ip.endsWith('.14')?4:16;
   if(path===PATHS.info)return {authenticated:true,body:JSON.stringify({DeviceInfo:{manufacturer:'Hikvision',model:count===4?'DS-7104HGHI-F1':'DS-7116HGHI-K1',firmwareVersion:'SIMULATED'}})};
   if(path===PATHS.channels)return {body:JSON.stringify({ChanStatus:Array.from({length:count},(_,i)=>({chanNo:i+1,online:1,signal:fault&&i===count-1?1:0,record:0}))})};
   if([PATHS.storage,PATHS.storageHdd,PATHS.hdd].includes(path))return {body:'<HDDList><hdd><id>1</id><status>normal</status><freeSpace>0</freeSpace></hdd></HDDList>'};
   assert.fail('Unexpected ISAPI query');
  },search(){assert.fail('Automatic recordings forbidden');}});
  const discovery=createDiscoveryService(database,{targets:()=>approved,credentialStore:store,keyProvider,transportFactory});
  const diagnostics=createDiagnosticService(database,{targets:()=>[],discoveryTargets:()=>[],credentialStore:store,transportFactory,securityCheck});
  const inventory=createInventoryService(database),actor='b'.repeat(64),devices=[];
  for(const spec of approved){const preview=await discovery.detect({confirm:'DETECT_DEVICE',branch_number:64,ip_address:spec.ip,port:80,protocol:'http',credentials:{username:'fake',password:'FAKE_631_ONLY'}},actor);devices.push((await discovery.confirm(preview.preview_id,{confirm:'REGISTER_DETECTED_DVR',name:'DVR FICTICIO '+spec.ip.split('.').at(-1)},actor)).device);}
  // These cases drive tick() explicitly. A one-second background timer can consume
  // the due job before the test's tick and make its pause barrier refer to another job.
  const create=(options={})=>{const service=createMonitoringService(database,{diagnosticService:diagnostics,securityCheck,startupDelayMs:0,dispatchSpacingMs:0,heartbeatMs:60000,...options});instances.push(service);return service;};
  const settings={confirm:'CONFIGURE_MONITORING',enabled:true},first=create(),second=create();
  const due=async(id,{dispatch=true}={})=>{await pool.query("UPDATE device_monitoring SET next_due_at=now()-interval '1 second' WHERE device_id=$1",[id]);if(dispatch)await pool.query("UPDATE monitoring_control SET next_dispatch_at=now()-interval '1 second' WHERE id=1");};
  const count=async(id)=>(await pool.query("SELECT count(*)::int n FROM checks WHERE device_id=$1 AND check_type='automatic_isapi' AND finished_at IS NOT NULL",[id])).rows[0].n;
  await t.test('009 no hereda antiguas activaciones ni habilita inventario; estado inicial Deshabilitado',async()=>{
   const row=(await pool.query('SELECT * FROM monitoring_control')).rows[0];assert.equal(row.enabled,false);assert.equal(row.activated_at,null);assert.equal(row.revision,'0');assert.ok((await pool.query('SELECT enabled FROM branches')).rows.every(b=>!b.enabled));assert.ok((await pool.query('SELECT enabled FROM devices')).rows.every(d=>!d.enabled));
   const before=calls.length;await first.start();assert.equal((await first.getRuntime()).status,'disabled');await first.tick();assert.equal(calls.length,before);
  });
  await first.configureBranch(64,settings);for(const d of devices)await first.configureDevice(d.id,{...settings,interval_seconds:900});
  await t.test('activar/persistir/reiniciar recupera consentimiento sin adelantar vencimientos',async()=>{
   await first.setRuntime(true);assert.equal((await pool.query('SELECT enabled FROM monitoring_control')).rows[0].enabled,true);await due(devices[0].id);await first.tick();assert.equal(await count(devices[0].id),1);
   const future=(await first.status(devices[0].id)).monitoring.next_due_at;await first.stop();await second.start();assert.equal((await second.getRuntime()).active,true);await second.tick();assert.equal(await count(devices[0].id),1);assert.deepEqual((await second.status(devices[0].id)).monitoring.next_due_at,future);
  });
  await t.test('pausa global persistente se observa entre instancias y después de reiniciar',async()=>{
   const third=create();await third.start();await third.setRuntime(false);assert.equal((await second.getRuntime()).status,'paused');await due(devices[0].id);const before=calls.length;await second.tick();assert.equal(calls.length,before);
   await third.stop();const fourth=create();await fourth.start();assert.equal((await fourth.getRuntime()).status,'paused');await fourth.tick();assert.equal(calls.length,before);await second.setRuntime(true);
  });
  await t.test('límite de despacho compartido y demora de inicio evitan ráfagas; solo un equipo por turno',async()=>{
   const limited=create({dispatchSpacingMs:10000}),peer=create({dispatchSpacingMs:10000});await limited.start();await peer.start();for(const d of devices)await due(d.id);const before=await count(devices[0].id)+await count(devices[1].id);
   await Promise.all([limited.tick(),peer.tick()]);assert.equal(await count(devices[0].id)+await count(devices[1].id),before+1);await Promise.all([limited.tick(),peer.tick()]);assert.equal(await count(devices[0].id)+await count(devices[1].id),before+1);
   const delayed=create({startupDelayMs:10000});await delayed.start();const n=calls.length;await delayed.tick();assert.equal(calls.length,n);await limited.stop();await peer.stop();await delayed.stop();
   for(const d of devices)await pool.query("UPDATE device_monitoring SET next_due_at=now()+interval '15 minutes' WHERE device_id=$1",[d.id]);
  });
  await t.test('revocar permiso, retirar dispositivo o deshabilitar sucursal bloquea consultas nuevas',async()=>{
   await pool.query('UPDATE device_manual_isapi_targets SET revoked_at=now() WHERE device_id=$1',[devices[0].id]);await due(devices[0].id);const n=calls.length;await second.tick();assert.equal(calls.length,n);assert.equal((await second.status(devices[0].id)).monitoring.last_error_category,'target_not_authorized');
   await pool.query('UPDATE device_manual_isapi_targets SET revoked_at=NULL WHERE device_id=$1',[devices[0].id]);await pool.query("UPDATE devices SET lifecycle_status='replaced',retired_at=now(),enabled=false WHERE id=$1",[devices[0].id]);await due(devices[0].id);await second.tick();assert.equal(calls.length,n);await pool.query("UPDATE devices SET lifecycle_status='active',retired_at=NULL,enabled=true WHERE id=$1",[devices[0].id]);
   await second.configureBranch(64,{...settings,enabled:false});await second.tick();assert.equal(calls.length,n);await second.configureBranch(64,settings);
  });
  await t.test('pausa remota y revisión invalidan una consulta en curso sin nuevos endpoints ni fallas físicas',async()=>{
   await pool.query("UPDATE device_monitoring SET next_due_at=now()+interval '15 minutes' WHERE device_id<>$1",[devices[0].id]);
   gate=new Promise(r=>gateRelease=r);const began=new Promise(r=>signalStart=r);await due(devices[0].id);const work=second.tick();assert.equal(await began,String(devices[0].id));const peer=create();await peer.start();await peer.setRuntime(false);const n=calls.length;gateRelease();await work;gate=null;signalStart=null;assert.equal(calls.length,n);
   const latest=(await diagnostics.history(devices[0].id)).checks[0];assert.equal(latest.details.category,'interrupted');assert.ok(latest.details.channels.every(c=>c.state==='unverified'));assert.equal((await pool.query("SELECT * FROM incidents WHERE status<>'resolved'")).rowCount,0);await peer.stop();await second.setRuntime(true);
  });
  await t.test('pausa durante la última petición no confirma resultados ni abre incidencias',async()=>{
   await pool.query("UPDATE device_monitoring SET next_due_at=now()+interval '15 minutes' WHERE device_id<>$1",[devices[0].id]);
   gatePath=PATHS.storage;gate=new Promise(r=>gateRelease=r);const began=new Promise(r=>signalStart=r);await due(devices[0].id);const work=second.tick();assert.equal(await began,String(devices[0].id));
   const peer=create();await peer.start();await peer.setRuntime(false);gateRelease();await work;gate=null;signalStart=null;gatePath=PATHS.info;
   const latest=(await diagnostics.history(devices[0].id)).checks[0];assert.equal(latest.details.category,'interrupted');assert.ok(latest.details.channels.every(c=>c.state==='unverified'));await peer.stop();await second.setRuntime(true);
  });
  await t.test('PostgreSQL caído impide nuevas consultas y recuperación conserva estado autorizado',async()=>{
   dbDown=true;const n=calls.length;await second.tick();assert.equal(second.runtime().reason,'database_unavailable');assert.equal((await second.getRuntime()).active,false);assert.doesNotMatch(JSON.stringify(second.runtime()),/PRIVATE/);assert.equal(calls.length,n);await assert.rejects(()=>second.setRuntime(false));
   dbDown=false;assert.equal((await pool.query('SELECT enabled FROM monitoring_control')).rows[0].enabled,true);await due(devices[0].id);await second.tick();assert.equal((await second.getRuntime()).active,true);assert.ok(calls.length>n);
  });
  await t.test('clave ausente/configuración insegura bloquean globalmente; no cambian el consentimiento',async()=>{
   for(const type of ['key','policy']){
    keyDown=type==='key';policyDown=type==='policy';await due(devices[0].id);const n=calls.length;await second.tick();const state=await second.getRuntime();assert.equal(state.status,'blocked');assert.equal(state.enabled,true);assert.equal(state.reason,type==='key'?'credentials_unavailable':'security_unavailable');assert.equal(calls.length,n);
    keyDown=false;policyDown=false;await second.tick();assert.equal((await second.getRuntime()).active,true);
   }
  });
  await t.test('envoltura cifrada inválida bloquea solo al DVR afectado; sin secretos ni consultas',async()=>{
   await pool.query("UPDATE device_credentials SET key_reference='UNAVAILABLE_TEST_KEY' WHERE device_id=$1",[devices[0].id]);await due(devices[0].id);const n=calls.length;await second.tick();assert.equal(calls.length,n);assert.equal((await second.status(devices[0].id)).monitoring.last_error_category,'security_unavailable');
   // Solo credencial ficticia de la base desechable; restaura el fixture para continuar.
   const reference='isapi-aes256:'+(await import('node:crypto')).createHash('sha256').update(key).digest('hex').slice(0,24);await pool.query('UPDATE device_credentials SET key_reference=$2 WHERE device_id=$1',[devices[0].id,reference]);
  });
  await t.test('incidencias 2/2 e historial sobreviven reinicios sin búsquedas de grabaciones',async()=>{
   fault=true;await due(devices[1].id);await second.tick();assert.equal((await pool.query("SELECT * FROM incidents WHERE device_id=$1 AND status<>'resolved'",[devices[1].id])).rowCount,0);
   await second.stop();const fresh=create();await fresh.start();assert.equal((await fresh.getRuntime()).active,true);await due(devices[1].id);await fresh.tick();const incident=(await pool.query("SELECT * FROM incidents WHERE device_id=$1 AND status='open'",[devices[1].id])).rows[0];assert.ok(incident);
   fault=false;await due(devices[1].id);await fresh.tick();await fresh.stop();const final=create();await final.start();await due(devices[1].id);await final.tick();assert.equal((await pool.query('SELECT status FROM incidents WHERE id=$1',[incident.id])).rows[0].status,'resolved');
   assert.ok(calls.every(c=>c.path!==PATHS.search&&c.path!==PATHS.time));
  });
  await t.test('auditoría, consentimiento y rechazos de escritura son atómicos',async()=>{
   const current=instances.at(-1);await pool.query("CREATE FUNCTION block_control() RETURNS trigger LANGUAGE plpgsql AS $$ BEGIN IF NEW.action='runtime_pause' THEN RAISE EXCEPTION 'SIMULATED'; END IF; RETURN NEW; END $$");await pool.query('CREATE TRIGGER fail_control BEFORE INSERT ON monitoring_audit FOR EACH ROW EXECUTE FUNCTION block_control()');
   await assert.rejects(()=>current.setRuntime(false));assert.equal((await pool.query('SELECT enabled FROM monitoring_control')).rows[0].enabled,true);await pool.query('DROP TRIGGER fail_control ON monitoring_audit');await current.setRuntime(false);
   const actions=(await pool.query('SELECT action,details FROM monitoring_audit')).rows;for(const action of ['runtime_activate','runtime_pause','runtime_restart','runtime_restore','runtime_stop','runtime_blocked','runtime_recovered','branch_config','device_config'])assert.ok(actions.some(e=>e.action===action),action);
   assert.doesNotMatch(JSON.stringify(actions),/FAKE_631_ONLY|PRIVATE|203\.0\.113/);assert.equal((await current.getRuntime()).status,'paused');
  });
 }finally{dbDown=false;keyDown=false;policyDown=false;gateRelease?.();for(const service of instances)await service.stop();await pool?.end();await admin.query('DROP SCHEMA IF EXISTS '+schema+' CASCADE');await admin.query('SELECT pg_advisory_unlock_all()');await admin.end();}
});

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
import {createIncidentService} from '../src/incidents/service.js';
import {evaluateAutomaticIncidents} from '../src/incidents/evaluate.js';
import {DiagnosticError} from '../src/diagnostics/errors.js';
import {PATHS} from '../src/adapters/recorders/hikvision/transport.js';

test('incidencias integrales: PostgreSQL independiente, diagnósticos y DVR exclusivamente simulados',{skip:process.env.TEST_REPLACEMENT_E2E!=='1',timeout:120000},async t=>{
 const config=getDatabaseConfig();runner.assertTestDatabase(config.database);assert.equal(config.database,process.env.REPLACEMENT_TEST_DATABASE);assert.equal(config.host,'127.0.0.1');
 const admin=new pg.Pool({...config,max:1}),schema='incidents_'+randomUUID().replaceAll('-','');let pool,scheduler,other;
 let deviceMode='normal',diskMode='normal',signals=new Set(),unknownSignals=false,calls=0;
 try{
  await admin.query('SELECT pg_advisory_lock(724153,53)');await admin.query('CREATE SCHEMA '+schema);pool=new pg.Pool({...config,max:12,options:'-c search_path='+schema+',pg_catalog'});
  let legacy;
  for(const file of (await readdir(new URL('../../database/migrations/',import.meta.url))).filter(n=>/^\d+_.*\.sql$/.test(n)).sort()){
   if(file==='008_automatic_incidents.sql'){
    const oldDevice=(await pool.query("INSERT INTO devices(branch_id,name,device_type,ip_address) SELECT id,'DVR histórico FICTICIO previo a 008','dvr','203.0.113.35'::inet FROM branches WHERE number=35 RETURNING id")).rows[0];
    legacy=(await pool.query("INSERT INTO incidents(device_id,title,severity,status,opened_at) VALUES($1,'Histórico FICTICIO previo a migración','warning','acknowledged','2020-01-01T12:00:00Z') RETURNING *",[oldDevice.id])).rows[0];
   }
   await pool.query(await readFile(new URL('../../database/migrations/'+file,import.meta.url),'utf8'));
  }
  await t.test('migración 008 conserva exactamente columnas, estado y fechas históricas anteriores',async()=>{
   const after=(await pool.query('SELECT * FROM incidents WHERE id=$1',[legacy.id])).rows[0];
   assert.deepEqual(Object.fromEntries(Object.keys(legacy).map(key=>[key,after[key]])),legacy);assert.equal(after.origin,'manual');assert.equal(after.last_detected_at,null);assert.equal((await pool.query('SELECT * FROM incident_events')).rowCount,0);
   assert.ok((await pool.query('SELECT enabled FROM branches')).rows.every(b=>!b.enabled));assert.ok((await pool.query('SELECT enabled FROM devices')).rows.every(d=>!d.enabled));
  });
  const branch=(await pool.query("INSERT INTO branches(number,name) VALUES(64,'FICTICIA etapa 6.2') RETURNING id")).rows[0].id;
  const inventory=createInventoryService(pool),device=await inventory.create({branch_number:64,name:'DVR FICTICIO 6.2',device_type:'dvr',manufacturer:'Hikvision',model:'DS-7104HGHI-F1',ip_address:'203.0.113.64',port:80,protocol:'http',channel_capacity:4});
  for(let number=1;number<=4;number++)await pool.query("INSERT INTO dvr_channels(device_id,branch_id,recorder_type,channel_number) VALUES($1,$2,'dvr',$3) ON CONFLICT DO NOTHING",[device.id,branch,number]);
  const oldManual=(await pool.query("INSERT INTO incidents(device_id,title,severity) VALUES($1,'Incidencia manual conservada','warning') RETURNING *",[device.id])).rows[0];
  const store=createCredentialStore(pool,{keyProvider:async()=>key}),key=randomBytes(32),entries=[{device_id:device.id,ip:'203.0.113.64',port:80,protocol:'http',allow_insecure_http:true}];
  const diagnostics=createDiagnosticService(pool,{securityCheck:async()=>{},targets:()=>entries,discoveryTargets:()=>[],credentialStore:store,transportFactory:(_target,_credentials,{signal})=>({async get(endpoint){
   calls++;if(signal.aborted)throw new DiagnosticError('timeout','Simulated abort');if(deviceMode==='offline')throw new DiagnosticError('no_connection','Simulated');if(deviceMode==='auth')throw new DiagnosticError('authentication','DO_NOT_EXPOSE');
   if(endpoint===PATHS.info)return {authenticated:true,body:'<DeviceInfo><model>DS-7104HGHI-F1</model></DeviceInfo>'};
   if(endpoint===PATHS.channels)throw new DiagnosticError('unsupported','Legacy fixture');
   if(endpoint===PATHS.legacyChannels)return {body:'<VideoInputChannelList>'+[1,2,3,4].map(n=>'<VideoInputChannel><id>'+n+'</id><resDesc>'+(unknownSignals?'PAL':signals.has(n)?'NO VIDEO':'HD720P25')+'</resDesc></VideoInputChannel>').join('')+'</VideoInputChannelList>'};
   if([PATHS.storage,PATHS.storageHdd,PATHS.hdd].includes(endpoint)){if(diskMode==='unsupported')throw new DiagnosticError('unsupported','Simulated');if(diskMode==='invalid')return {body:'not XML nor JSON'};return {body:'<HDDList><hdd><id>1</id><status>'+diskMode+'</status><freeSpace>0</freeSpace></hdd></HDDList>'};}
   assert.fail('Unexpected query '+endpoint);
  },search(){assert.fail('No recording searches');}})});
  await diagnostics.configureCredentials(device.id,{username:'fake',password:'FAKE_62_ONLY'});
  const service=createIncidentService(pool),configure={confirm:'CONFIGURE_MONITORING',enabled:true};scheduler=createMonitoringService(pool,{securityCheck:async()=>{},startupDelayMs:0,dispatchSpacingMs:0,diagnosticService:diagnostics});await scheduler.configureBranch(64,configure);await scheduler.configureDevice(device.id,{...configure,interval_seconds:900});await scheduler.setRuntime(true);
  const tick=async(s=scheduler)=>{await pool.query("UPDATE device_monitoring SET next_due_at=now()-interval '1 second' WHERE device_id=$1",[device.id]);await s.tick();};
  const incidents=async(status)=> (await service.list({origin:'automatic',...(status?{status}:{}),limit:100})).incidents;
  const checks=async()=> (await diagnostics.history(device.id,{limit:100})).checks;
  const step=async(name,work)=>{await t.test(name,work);};
  await step('solo automáticas consecutivas: dos manuales no abren ni alteran contadores',async()=>{
   signals=new Set([4]);await diagnostics.run(device.id);await diagnostics.run(device.id);assert.equal((await incidents()).length,0);await tick();assert.equal((await incidents()).length,0);
   await scheduler.stop();scheduler=createMonitoringService(pool,{securityCheck:async()=>{},startupDelayMs:0,dispatchSpacingMs:0,diagnosticService:diagnostics});assert.equal(scheduler.runtime().active,false);await scheduler.setRuntime(true);await tick();
   const rows=await incidents('open');assert.equal(rows.length,1);assert.equal(rows[0].problem_type,'signal');assert.equal(rows[0].channel_number,4);assert.ok(rows[0].first_detected_at<=rows[0].opened_at);assert.equal((await service.history(rows[0].id)).events[0].event_type,'opened');
  });
  await step('persistencia, relectura idempotente, competencia y restricción contra duplicados',async()=>{
   other=createMonitoringService(pool,{securityCheck:async()=>{},startupDelayMs:0,dispatchSpacingMs:0,diagnosticService:diagnostics});await other.setRuntime(true);const before=(await checks())[0],client=await pool.connect();try{await client.query('BEGIN');await evaluateAutomaticIncidents(client,before);await client.query('COMMIT');}finally{client.release();}
   await pool.query("UPDATE device_monitoring SET next_due_at=now()-interval '1 second' WHERE device_id=$1",[device.id]);await Promise.all([scheduler.tick(),other.tick()]);assert.equal((await incidents('open')).length,1);
   const incident=(await incidents('open'))[0];await assert.rejects(()=>pool.query("INSERT INTO incidents(device_id,channel_id,title,severity,origin,problem_type) VALUES($1,$2,'DUPLICADO','critical','automatic','signal')",[device.id,incident.channel_id]),e=>e.code==='23505');assert.equal((await incidents('open')).length,1);
  });
  await step('En seguimiento se audita y dos éxitos resuelven; desconocido corta recuperación',async()=>{
   const incident=(await incidents('open'))[0];await service.setState(incident.id,{status:'acknowledged',note:'Revisión simulada'});signals.clear();await tick();assert.equal((await service.get(incident.id)).incident.status,'acknowledged');
   unknownSignals=true;await tick();unknownSignals=false;await tick();assert.equal((await service.get(incident.id)).incident.status,'acknowledged');await tick();
   const recovered=(await service.get(incident.id)).incident;assert.equal(recovered.status,'resolved');assert.ok(recovered.resolved_at);const history=await service.history(incident.id);assert.ok(history.events.some(e=>e.event_type==='status_changed'&&e.actor==='administrator'));assert.ok(history.events.some(e=>e.event_type==='recovered'));
   assert.deepEqual((await pool.query('SELECT * FROM incidents WHERE id=$1',[oldManual.id])).rows[0],oldManual);
  });
  await step('autenticación y formatos incompatibles cortan confirmación y no abren HDD',async()=>{
   signals=new Set([1]);await tick();deviceMode='auth';await tick();deviceMode='normal';await tick();assert.equal((await incidents('open')).length,0);await tick();assert.equal((await incidents('open')).length,1);
   signals.clear();diskMode='error';await tick();diskMode='invalid';await tick();diskMode='error';await tick();assert.equal((await incidents('open')).filter(i=>i.problem_type==='hdd').length,0);diskMode='unsupported';await tick();diskMode='unknown';await tick();diskMode='normal';await tick();assert.equal((await incidents()).filter(i=>i.problem_type==='hdd').length,0);
  });
  await step('HDD falla explícita y conexión requieren dos; desconexión no crea cascada de cámaras',async()=>{
   diskMode='error';await tick();await tick();assert.equal((await incidents('open')).filter(i=>i.problem_type==='hdd').length,1);
   const channelsBefore=(await incidents()).filter(i=>i.problem_type==='signal').length;deviceMode='offline';await tick();assert.equal((await incidents('open')).filter(i=>i.problem_type==='connection').length,0);await tick();assert.equal((await incidents('open')).filter(i=>i.problem_type==='connection').length,1);assert.equal((await incidents()).filter(i=>i.problem_type==='signal').length,channelsBefore);
   deviceMode='normal';diskMode='normal';await tick();await tick();assert.equal((await incidents('open')).length,0);
  });
  await step('un intento sin permiso corta la secuencia aunque no llegue a crear un check',async()=>{
   signals=new Set([3]);await tick();const approved=entries.splice(0);try{await tick();assert.equal((await scheduler.status(device.id)).monitoring.last_outcome,'error');}finally{entries.push(...approved);}
   await tick();assert.equal((await incidents('open')).length,0);await tick();assert.equal((await incidents('open'))[0].channel_number,3);signals.clear();await tick();await tick();assert.equal((await incidents('open')).length,0);
  });
  await step('falla posterior crea episodio independiente; resolución manual reinicia confirmación',async()=>{
   signals=new Set([4]);await tick();await tick();const incident=(await incidents('open'))[0];assert.notEqual(incident.id,(await incidents()).find(i=>i.status==='resolved'&&i.channel_number===4).id);
   await service.setState(incident.id,{status:'resolved',note:'Cierre administrativo; no prueba recuperación'});await tick();assert.equal((await incidents('open')).length,0);await tick();assert.equal((await incidents('open')).length,1);await assert.rejects(()=>service.setState(incident.id,{status:'open'}),e=>e.status===409);
  });
  await step('rollback atómico: fallo al abrir no confirma check ni contador; reintento no duplica',async()=>{
   signals=new Set([2]);await tick();const client=await pool.connect();try{
    await client.query("CREATE FUNCTION block_incident() RETURNS trigger LANGUAGE plpgsql AS $$ BEGIN IF NEW.channel_id IS NOT NULL AND NEW.channel_id<>(SELECT id FROM dvr_channels WHERE device_id=NEW.device_id AND channel_number=4) THEN RAISE EXCEPTION 'SIMULATED'; END IF; RETURN NEW; END $$");await client.query('CREATE TRIGGER fail_incident BEFORE INSERT ON incidents FOR EACH ROW EXECUTE FUNCTION block_incident()');
   }finally{client.release();}
   await tick();assert.equal((await scheduler.status(device.id)).monitoring.last_outcome,'error');assert.equal((await incidents('open')).filter(i=>i.channel_number===2).length,0);const unfinished=(await checks())[0];assert.equal(unfinished.finished_at,null);
   await pool.query('DROP TRIGGER fail_incident ON incidents');await tick();assert.equal((await incidents('open')).filter(i=>i.channel_number===2).length,0);await tick();assert.equal((await incidents('open')).filter(i=>i.channel_number===2).length,1);
  });
  await step('reemplazado conserva incidencias y eventos, sin nuevas aperturas ni recuperaciones',async()=>{
   const snapshot=(await pool.query('SELECT * FROM incidents ORDER BY id')).rows,eventSnapshot=(await pool.query('SELECT * FROM incident_events ORDER BY id')).rows,n=calls;
   await pool.query("UPDATE devices SET lifecycle_status='replaced',retired_at=now(),enabled=false WHERE id=$1",[device.id]);await tick();assert.equal(calls,n);
   const last=(await checks()).find(c=>c.finished_at);const client=await pool.connect();try{await client.query('BEGIN');await evaluateAutomaticIncidents(client,last);await client.query('COMMIT');}finally{client.release();}
   assert.deepEqual((await pool.query('SELECT * FROM incidents ORDER BY id')).rows,snapshot);assert.deepEqual((await pool.query('SELECT * FROM incident_events ORDER BY id')).rows,eventSnapshot);
   const filtered=await service.list({branch_number:64,type:'signal',status:'open',origin:'automatic',limit:1,offset:0});assert.equal(filtered.incidents.length,1);assert.ok(filtered.total>=1);assert.equal(filtered.incidents[0].lifecycle_status,'replaced');assert.doesNotMatch(JSON.stringify(await service.history(filtered.incidents[0].id)),/FAKE_62_ONLY|DO_NOT_EXPOSE|203\.0\.113/);
  });
 }finally{await scheduler?.stop();await other?.stop();await pool?.end();await admin.query('DROP SCHEMA IF EXISTS '+schema+' CASCADE');await admin.query('SELECT pg_advisory_unlock_all()');await admin.end();}
});
import test from 'node:test';
import assert from 'node:assert/strict';
import {randomUUID} from 'node:crypto';
import {readFile,readdir} from 'node:fs/promises';
import pg from 'pg';
import runner from '../scripts/test-replacement.cjs';
import {getDatabaseConfig} from '../src/config/env.js';
import {createNotificationService,notificationFilters} from '../src/notifications/service.js';
import {createIncidentService} from '../src/incidents/service.js';
import {evaluateAutomaticIncidents} from '../src/incidents/evaluate.js';
test('notificaciones reales en PostgreSQL desechable: transacciones, concurrencia, persistencia y eventos 2/2',{skip:process.env.TEST_REPLACEMENT_E2E!=='1',timeout:120000},async t=>{
 const config=getDatabaseConfig();runner.assertTestDatabase(config.database);assert.equal(config.database,process.env.REPLACEMENT_TEST_DATABASE);assert.equal(config.host,'127.0.0.1');
 const schema='notifications_'+randomUUID().replaceAll('-',''),admin=new pg.Pool({...config,max:1});let pool,device,old;
 try{
  await admin.query('SELECT pg_advisory_lock(724153,53)');await admin.query('CREATE SCHEMA '+schema);pool=new pg.Pool({...config,max:12,options:'-c search_path='+schema+',pg_catalog'});
  for(const name of (await readdir(new URL('../../database/migrations/',import.meta.url))).filter(n=>/^\d+_.*\.sql$/.test(n)).sort()){
   if(name==='010_internal_notifications.sql'){
    await pool.query("INSERT INTO branches(number,name) VALUES(64,'FICTICIA avisos')");device=(await pool.query("INSERT INTO devices(branch_id,name,device_type,manufacturer,ip_address,channel_capacity) SELECT id,'DVR FICTICIO','dvr','Hikvision','203.0.113.64',4 FROM branches WHERE number=64 RETURNING *")).rows[0];
    old=(await pool.query("INSERT INTO incidents(device_id,title,severity,origin,problem_type) VALUES($1,'Automática anterior','critical','automatic','connection') RETURNING id",[device.id])).rows[0];
    await pool.query("INSERT INTO incident_events(incident_id,event_type,actor,status) VALUES($1,'opened','automatic','open')",[old.id]);
   }
   await pool.query(await readFile(new URL('../../database/migrations/'+name,import.meta.url),'utf8'));
  }
  const notifications=createNotificationService(pool),incidents=createIncidentService(pool);
  await t.test('010 no genera avisos históricos ni cambia habilitaciones; nuevas transiciones del histórico excluidas',async()=>{
   assert.equal((await notifications.list()).total,0);await incidents.setState(old.id,{status:'acknowledged'});await incidents.setState(old.id,{status:'resolved'});assert.equal((await notifications.list()).total,0);
   assert.ok((await pool.query('SELECT enabled FROM branches')).rows.every(r=>!r.enabled));assert.equal((await pool.query('SELECT enabled FROM monitoring_control')).rows[0].enabled,false);assert.equal(device.enabled,false);
   await pool.query("INSERT INTO incidents(device_id,title,severity) VALUES($1,'Manual posterior','warning')",[device.id]);const m=(await pool.query("SELECT id FROM incidents WHERE origin='manual'")).rows[0];await incidents.setState(m.id,{status:'acknowledged'});assert.equal((await notifications.list()).total,0);
  });
  for(let n=1;n<=4;n++)await pool.query("INSERT INTO dvr_channels(device_id,branch_id,recorder_type,channel_number) VALUES($1,$2,'dvr',$3)",[device.id,device.branch_id,n]);
  const healthy={source:'automatic',target_signature:'SIMULATED',status:'ok',device:{state:'normal',authenticated:true},storage:{state:'normal',disks:[{state:'normal',free_space:0}]},channels:[1,2,3,4].map(number=>({number,state:'signal_present'}))};
  const failing={...healthy,status:'critical',channels:healthy.channels.map(c=>({...c,state:c.number===4?'no_video':'signal_present'}))};
  let lastCheck;
  async function check(details){const client=await pool.connect();try{await client.query('BEGIN');const c=(await client.query("INSERT INTO checks(device_id,check_type,method,status,started_at,finished_at,details) VALUES($1,'automatic_isapi','simulated',$2,now(),now(),$3) RETURNING *",[device.id,details.status||'unknown',details])).rows[0];await evaluateAutomaticIncidents(client,c);await client.query('COMMIT');lastCheck=c;return c;}catch(e){await client.query('ROLLBACK');throw e;}finally{client.release();}}
  let signal;
  await t.test('solo apertura confirmada tras dos fallas crea aviso; repetir check y fallas no duplican',async()=>{
   await check(failing);assert.equal((await notifications.list()).total,0);await check(failing);const first=await notifications.list();assert.equal(first.total,1);assert.equal(first.unread_count,1);signal=first.notifications[0];assert.equal(signal.channel_number,4);assert.equal(signal.problem_type,'signal');assert.equal(signal.status,'open');assert.equal(signal.branch_number,64);
   const client=await pool.connect();try{await client.query('BEGIN');await evaluateAutomaticIncidents(client,lastCheck);await client.query('COMMIT');}finally{client.release();}
   await check(failing);await check(failing);assert.equal((await notifications.list()).total,1);
  });
  await t.test('dos administradores concurrentes generan un solo evento/aviso de seguimiento',async()=>{
   await Promise.all([incidents.setState(signal.incident_id,{status:'acknowledged'}),incidents.setState(signal.incident_id,{status:'acknowledged'})]);const data=await notifications.list();assert.equal(data.total,2);assert.equal(data.notifications[0].status,'acknowledged');assert.equal(data.notifications[0].event_type,'status_changed');
  });
  await t.test('recuperación exige dos verificaciones; lectura e historial independientes',async()=>{
   await check(healthy);assert.equal((await notifications.list()).total,2);await check(healthy);const data=await notifications.list();assert.equal(data.total,3);assert.equal(data.notifications[0].event_type,'recovered');assert.equal(data.notifications[0].status,'resolved');assert.equal((await incidents.get(signal.incident_id)).incident.status,'resolved');
   assert.equal((await notifications.list(notificationFilters({type:'signal',branch_number:'64',read:'unread'}))).total,3);
  });
  await t.test('conexión y HDD confirmados notifican; autenticación/estados desconocidos no avisan recuperación',async()=>{
   const offline={...healthy,status:'error',category:'no_connection',device:{state:'no_connection',category:'no_connection'}};await check(offline);await check(offline);assert.equal((await notifications.list(notificationFilters({type:'connection'}))).total,1);await check(healthy);await check(healthy);assert.equal((await notifications.list(notificationFilters({type:'connection'}))).total,2);
   const hdd={...healthy,status:'critical',storage:{state:'error',disks:[{state:'error'}]}};await check(hdd);await check(hdd);assert.equal((await notifications.list(notificationFilters({type:'hdd'}))).total,1);
   const n=(await notifications.list()).total;await check({...healthy,status:'error',category:'authentication',device:{state:'error',category:'authentication'}});await check({...healthy,status:'unknown',device:{state:'unverified'}});assert.equal((await notifications.list()).total,n);
  });
  await t.test('consulta solo lee y no expone destinos ni credenciales',async()=>{
   const before=(await pool.query('SELECT count(*)::int n FROM checks')).rows[0].n;const data=await notifications.list();assert.doesNotMatch(JSON.stringify(data),/203\.0\.113|password|ciphertext|playbackURI|target_signature/);assert.equal((await pool.query('SELECT count(*)::int n FROM notification_read_audit')).rows[0].n,0);assert.equal((await pool.query('SELECT count(*)::int n FROM checks')).rows[0].n,before);
   assert.equal((await notifications.list(notificationFilters({from:'2099-01-01T00:00:00Z'}))).total,0);
  });
  await t.test('lectura individual concurrente e idempotente; persiste al recrear el servicio',async()=>{
   const results=await Promise.all([notifications.read(signal.id),notifications.read(signal.id)]);assert.equal(results.reduce((n,r)=>n+r.marked_count,0),1);assert.equal((await pool.query('SELECT * FROM notification_read_audit WHERE notification_id=$1',[signal.id])).rowCount,1);
   const reloaded=createNotificationService(pool);const read=(await reloaded.list(notificationFilters({read:'read'}))).notifications;assert.equal(read.length,1);assert.equal(read[0].id,signal.id);assert.ok(read[0].read_at);await assert.rejects(()=>reloaded.read('999999999'),e=>e.status===404);
  });
  await t.test('fallo de auditoría revierte la lectura completa',async()=>{
   await pool.query("CREATE FUNCTION fail_read() RETURNS trigger LANGUAGE plpgsql AS $$ BEGIN RAISE EXCEPTION 'SIMULATED'; END $$");await pool.query('CREATE TRIGGER fail_read BEFORE INSERT ON notification_read_audit FOR EACH ROW EXECUTE FUNCTION fail_read()');const before=await notifications.list();await assert.rejects(()=>notifications.read());assert.equal((await notifications.list()).unread_count,before.unread_count);await pool.query('DROP TRIGGER fail_read ON notification_read_audit');
  });
  await t.test('marcar todas entre instancias no duplica auditoría ni altera incidencias/historial',async()=>{
   const snapshot=async()=>{const r={};for(const table of ['checks','incidents','incident_events','dvr_channels','monitoring_control'])r[table]=(await pool.query('SELECT to_jsonb(t) AS value FROM '+table+' t ORDER BY to_jsonb(t)::text')).rows;return r;};const before=await snapshot(),unread=(await notifications.list()).unread_count;
   const results=await Promise.all([notifications.read(),createNotificationService(pool).read()]);assert.equal(results.reduce((n,r)=>n+r.marked_count,0),unread);assert.equal((await notifications.list()).unread_count,0);assert.equal((await notifications.read()).marked_count,0);assert.deepEqual(await snapshot(),before);
   assert.equal((await pool.query('SELECT * FROM notification_read_audit')).rowCount,(await notifications.list()).total);
  });
  await t.test('paginación estable, filtros y avisos de resolución administrativa',async()=>{
   for(let n=0;n<24;n++){const i=(await pool.query("INSERT INTO incidents(device_id,title,severity,origin,problem_type,status,resolved_at) VALUES($1,'FICTICIA cerrada','warning','automatic','connection','resolved',now()) RETURNING id",[device.id])).rows[0];await pool.query("INSERT INTO incident_events(incident_id,event_type,actor,previous_status,status) VALUES($1,'status_changed','administrator','open','resolved')",[i.id]);}
   const data=await notifications.list({limit:20,offset:0}),next=await notifications.list({limit:20,offset:20});assert.equal(data.notifications.length,20);assert.equal(next.notifications.length,data.total-20);assert.ok(next.notifications.every(a=>!data.notifications.some(b=>b.id===a.id)));assert.equal((await notifications.list(notificationFilters({branch_number:'35'}))).total,0);assert.equal(data.notifications[0].event_type,'status_changed');
  });
  await t.test('rollback de eventos no deja notificaciones huérfanas',async()=>{
   const n=(await notifications.list()).total,client=await pool.connect();try{await client.query('BEGIN');const i=(await client.query("INSERT INTO incidents(device_id,title,severity,origin,problem_type,status,resolved_at) VALUES($1,'ROLLBACK','warning','automatic','connection','resolved',now()) RETURNING id",[device.id])).rows[0];await client.query("INSERT INTO incident_events(incident_id,event_type,actor,previous_status,status) VALUES($1,'recovered','automatic','open','resolved')",[i.id]);await client.query('ROLLBACK');}finally{client.release();}assert.equal((await notifications.list()).total,n);
  });
 }finally{await pool?.end();await admin.query('DROP SCHEMA IF EXISTS '+schema+' CASCADE');await admin.query('SELECT pg_advisory_unlock_all()');await admin.end();}
});
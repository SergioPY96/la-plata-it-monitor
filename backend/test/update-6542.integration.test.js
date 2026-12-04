import test from 'node:test';
import assert from 'node:assert/strict';
import crypto from 'node:crypto';
import fs from 'node:fs/promises';
import path from 'node:path';
import os from 'node:os';
import {spawnSync} from 'node:child_process';
import pg from 'pg';
import runner from '../scripts/test-replacement.cjs';
import {getDatabaseConfig} from '../src/config/env.js';
import updater from '../../deployment/linux/production-6542/updater.cjs';

const hash=value=>crypto.createHash('sha256').update(value).digest('hex');
const fixed={pilotPolicyHash:'a'.repeat(64),hostApprovalHash:'b'.repeat(64),toolingHash:'c'.repeat(64),unitHash:'d'.repeat(64),tlsHash:'e'.repeat(64),nftHash:'f'.repeat(64)};
const tableNames=['branches','devices','device_credentials','dvr_channels','checks','incidents','incident_events','notifications','device_monitoring','monitoring_control'];

test('6542 upgrade: PostgreSQL aislado, backup/restore real, 018→019 y rollback de código',{skip:process.env.TEST_REPLACEMENT_E2E!=='1',timeout:180000},async t=>{
 const cfg=getDatabaseConfig();runner.assertTestDatabase(cfg.database);assert.equal(cfg.host,'127.0.0.1');
 const admin=new pg.Pool({...cfg,max:1}),schema='upg6542_'+crypto.randomUUID().replaceAll('-',''),restoreDb='laplata_restore_6542_'+crypto.randomBytes(6).toString('hex');
 const pkgRoot=new URL('../../deployment/linux/production-6542/package-r3/',import.meta.url),manifest=JSON.parse(await fs.readFile(new URL('MANIFEST.json',pkgRoot),'utf8'));
 let pool,restorePool,createdRestore=false;const tempRoot=path.resolve(process.env.REPLACEMENT_ARTIFACTS_DIR||os.tmpdir());
 await fs.mkdir(tempRoot,{recursive:true});const dumpFile=path.join(tempRoot,'backup-6542-'+crypto.randomBytes(8).toString('hex')+'.dump');
 const bin=process.env.TEST_POSTGRES_BIN;if(!bin)throw new Error('TEST_POSTGRES_BIN is required for isolated restore rehearsal.');
 const pgEnv={...process.env,PGHOST:cfg.host,PGPORT:String(cfg.port),PGUSER:cfg.user,PGPASSWORD:cfg.password,PGSSLMODE:'disable'};
 function pgCommand(name,args){const r=spawnSync(path.join(bin,name),args,{env:pgEnv,encoding:'utf8',windowsHide:true,timeout:60000,maxBuffer:2_000_000});if(r.error||r.status!==0){const detail=String(r.stderr||r.error?.message||'').replace(/[\r\n]+/g,' ').slice(0,240);throw new Error(name+'_failed:'+detail);}return r;}
 async function makeSchema(name){
  await admin.query('CREATE SCHEMA '+name);const p=new pg.Pool({...cfg,max:5,options:'-c search_path='+name+',pg_catalog'});await p.query('CREATE TABLE schema_migrations(name text PRIMARY KEY,checksum char(64) NOT NULL,applied_at timestamptz NOT NULL DEFAULT now())');
  for(const file of (await fs.readdir(new URL('../../database/migrations/',import.meta.url))).filter(f=>/^\d+_[a-z0-9_]+\.sql$/.test(f)&&!f.startsWith('019_')).sort()){
   const sql=await fs.readFile(new URL('../../database/migrations/'+file,import.meta.url),'utf8');await p.query('BEGIN');try{await p.query(sql);await p.query('INSERT INTO schema_migrations(name,checksum) VALUES($1,$2)',[file,hash(sql)]);await p.query('COMMIT');}catch(e){await p.query('ROLLBACK');throw e;}
  }
  const b=(await p.query("INSERT INTO branches(number,name,enabled) VALUES(8,'Sucursal ficticia 08',true) RETURNING id")).rows[0];
  const d=(await p.query("INSERT INTO devices(branch_id,name,device_type,ip_address,port,protocol,enabled,status,manufacturer,model,channel_capacity) VALUES($1,'DVR ficticio','dvr','203.0.113.8',443,'https',true,'online','Hikvision','FAKE-6542',4) RETURNING id",[b.id])).rows[0];
  const ch=(await p.query("INSERT INTO dvr_channels(device_id,branch_id,recorder_type,channel_number,name,status) VALUES($1,$2,'dvr',1,'Canal ficticio','online') RETURNING id",[d.id,b.id])).rows[0];
  const c=(await p.query("INSERT INTO checks(device_id,channel_id,check_type,method,status,finished_at,details) VALUES($1,$2,'hdd','isapi','warning',now(),'{\"storage\":{\"status\":\"normal\"}}') RETURNING id",[d.id,ch.id])).rows[0];
  await p.query("INSERT INTO device_credentials(device_id,ciphertext,nonce,auth_tag,key_reference) VALUES($1,$2,$3,$4,'fake-test-key')",[d.id,Buffer.alloc(16,1),Buffer.alloc(12,2),Buffer.alloc(16,3)]);
  const incident=(await p.query("INSERT INTO incidents(device_id,source_check_id,title,description,severity,status,origin,problem_type,first_detected_at,last_detected_at,updated_at) VALUES($1,$2,'Falla HDD ficticia','Solo fixture de prueba','critical','open','automatic','hdd',now(),now(),now()) RETURNING id",[d.id,c.id])).rows[0];
  await p.query("INSERT INTO incident_events(incident_id,source_check_id,event_type,actor,status) VALUES($1,$2,'opened','automatic','open')",[incident.id,c.id]);
  await p.query("INSERT INTO device_monitoring(device_id,interval_seconds,last_outcome) VALUES($1,900,'completed')",[d.id]);
  await p.query("UPDATE monitoring_control SET enabled=true,revision=1,activated_at=now() WHERE id=1");
  return p;
 }
 async function rows(p,table,order){return (await p.query('SELECT * FROM '+table+(order?' ORDER BY '+order:''))).rows;}
 async function snapshot(p,profileStage='6.5.18'){
  const migrations=(await p.query('SELECT name,checksum FROM schema_migrations ORDER BY name')).rows;
  const values={};for(const table of tableNames)values[table]=await rows(p,table,table==='branches'||table==='devices'||table==='dvr_channels'||table==='checks'||table==='incidents'||table==='incident_events'||table==='notifications'?'id':table==='device_credentials'||table==='device_monitoring'?'device_id':'id');
  const inv=values.branches.concat(values.devices,values.dvr_channels),mon=values.monitoring_control.concat(values.device_monitoring);
  return {...fixed,profileStage,migrations,branchEnabledCount:values.branches.filter(x=>x.enabled).length,enabledDeviceCount:values.devices.filter(x=>x.enabled).length,deviceCount:values.devices.length,channelCount:values.dvr_channels.length,checkCount:values.checks.length,incidentCount:values.incidents.length,incidentEventCount:values.incident_events.length,notificationCount:values.notifications.length,credentialCount:values.device_credentials.length,monitoringEnabled:values.monitoring_control[0].enabled,inventoryHash:hash(JSON.stringify(inv)),monitoringStateHash:hash(JSON.stringify(mon)),dataFingerprint:hash(JSON.stringify(values))};
 }
 try{
  await admin.query('SELECT pg_advisory_lock(724153,53)');pool=await makeSchema(schema);
  const before=await snapshot(pool);assert.equal(before.migrations.length,18);assert.equal(before.migrations.at(-1).name,'018_dvr_timezone_alerts.sql');
  const plan=updater.buildPlan(before,manifest);
  const dumpArgs=['--host',cfg.host,'--port',String(cfg.port),'--username',cfg.user,'--dbname',cfg.database,'--format=custom','--no-owner','--no-acl','--schema='+schema,'--file',dumpFile];pgCommand('pg_dump.exe',dumpArgs);
  const stat=await fs.stat(dumpFile);assert.ok(stat.size>0);
  await admin.query('CREATE DATABASE '+restoreDb);createdRestore=true;
  const restoreArgs=['--host',cfg.host,'--port',String(cfg.port),'--username',cfg.user,'--dbname',restoreDb,'--format=custom','--no-owner','--no-acl','--exit-on-error','--single-transaction',dumpFile];pgCommand('pg_restore.exe',restoreArgs);
  restorePool=new pg.Pool({...cfg,database:restoreDb,max:4,options:'-c search_path='+schema+',pg_catalog'});
  const restored=await snapshot(restorePool);assert.equal(restored.dataFingerprint,before.dataFingerprint);assert.equal(restored.migrations.length,18);
  await t.test('respaldo PostgreSQL real se restaura en DB temporal y conserva inventario, credenciales cifradas e historial',()=>{assert.equal(restored.dataFingerprint,before.dataFingerprint);assert.equal(restored.credentialCount,1);assert.equal(restored.incidentCount,1);assert.equal(restored.incidentEventCount,1);assert.equal(restored.monitoringEnabled,true);});
  async function applyMigration(p,name,sha){
   assert.equal(name,updater.EXPECTED_TO);const sql=await fs.readFile(new URL('../../database/migrations/'+name,import.meta.url),'utf8');assert.equal(hash(sql),sha);
   const client=await p.connect();try{await client.query('BEGIN');await client.query('SELECT pg_advisory_xact_lock(724103501)');await client.query(sql);await client.query('INSERT INTO schema_migrations(name,checksum) VALUES($1,$2)',[name,sha]);await client.query('COMMIT');}catch(e){await client.query('ROLLBACK');throw e;}finally{client.release();}
   return {name,checksum:sha};
  }
  await t.test('actualización: migración 019 única, cambio de release atómico, sin alterar identidad del monitoreo',async()=>{
   let current='release-6518',running=true;const ops={snapshot:()=>snapshot(pool),verifyBackupAndRestore:async()=>({verified:true,sourceFingerprint:before.dataFingerprint,restoredFingerprint:restored.dataFingerprint}),stopService:async()=>{assert.equal(running,true);running=false;},applyMigration:(n,s)=>applyMigration(pool,n,s),switchReleaseAtomically:async()=>{assert.equal(running,false);current='release-6542';},startService:async()=>{running=true;},healthCheck:async()=>{assert.equal(current,'release-6542');const s=await snapshot(pool);assert.equal(s.migrations.length,19);assert.equal(s.monitoringEnabled,true);}};
   const result=await updater.execute(plan,ops);const after=await snapshot(pool);assert.equal(result.updated,true);assert.equal(current,'release-6542');assert.equal(running,true);assert.equal(after.dataFingerprint,before.dataFingerprint);assert.equal(after.migrations.at(-1).checksum,updater.EXPECTED_TO_SHA);
  });
  const rollbackSchema='upg6542rb_'+crypto.randomUUID().replaceAll('-','');const rollbackPool=await makeSchema(rollbackSchema);let current='release-6518',running=true,migrationName='018_dvr_timezone_alerts.sql';
  const rollbackBefore=await snapshot(rollbackPool);const rollbackPlan=updater.buildPlan(rollbackBefore,manifest);
  await t.test('rollback: fallo de readiness restaura release 6518 y conserva migration 019 sin borrar datos',async()=>{
   const ops={snapshot:async()=>{const s=await snapshot(rollbackPool);return migrationName==='019_dvr_hdd_event_evidence.sql'?s:{...s,migrations:s.migrations.filter(m=>m.name!=='019_dvr_hdd_event_evidence.sql')};},verifyBackupAndRestore:async()=>({verified:true,sourceFingerprint:rollbackBefore.dataFingerprint,restoredFingerprint:rollbackBefore.dataFingerprint}),stopService:async()=>{running=false;},applyMigration:async(n,s)=>{await applyMigration(rollbackPool,n,s);migrationName=n;return {name:n,checksum:s};},switchReleaseAtomically:async()=>{current='release-6542';},startService:async()=>{running=true;},healthCheck:async()=>{if(current==='release-6542')throw Error('simulated_readiness_failure');},restorePreviousReleaseAtomically:async()=>{current='release-6518';}};
   await assert.rejects(()=>updater.execute(rollbackPlan,ops),/upgrade_failed:simulated_readiness_failure/);const after=await snapshot(rollbackPool);assert.equal(current,'release-6518');assert.equal(running,true);assert.equal(after.dataFingerprint,rollbackBefore.dataFingerprint);assert.equal(after.migrations.length,19);
  });
  await rollbackPool.end();await admin.query('DROP SCHEMA '+rollbackSchema+' CASCADE');
 }finally{
  if(restorePool)await restorePool.end();if(pool)await pool.end();
  if(createdRestore)await admin.query('DROP DATABASE '+restoreDb);
  await admin.query('DROP SCHEMA IF EXISTS '+schema+' CASCADE');await admin.query('SELECT pg_advisory_unlock(724153,53)').catch(()=>{});
  await fs.rm(dumpFile,{force:true});await admin.end();
 }
});

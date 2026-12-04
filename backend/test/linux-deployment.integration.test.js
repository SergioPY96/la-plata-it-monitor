import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import os from 'node:os';
import {fileURLToPath} from 'node:url';
import {randomUUID,randomBytes,createHash} from 'node:crypto';
import pg from 'pg';
import runner from '../scripts/test-replacement.cjs';
import {getDatabaseConfig} from '../src/config/env.js';
import {createInventoryService} from '../src/inventory/service.js';
import {createCredentialStore} from '../src/diagnostics/credentials.js';
import {createDiagnosticService} from '../src/diagnostics/service.js';
import {createMonitoringService} from '../src/monitoring/service.js';
import {DiagnosticError} from '../src/diagnostics/errors.js';
import {authorizeTarget} from '../src/diagnostics/targets.js';
import {PATHS} from '../src/adapters/recorders/hikvision/transport.js';
import backups from '../../deployment/linux/backup.cjs';
const hash=b=>createHash('sha256').update(b).digest('hex');
test('Linux: política SQL real + DVR simulado + backup CMS/restore en PostgreSQL independiente',{skip:process.env.TEST_REPLACEMENT_E2E!=='1',timeout:120000},async t=>{
 const config=getDatabaseConfig();runner.assertTestDatabase(config.database);assert.equal(config.database,process.env.REPLACEMENT_TEST_DATABASE);assert.equal(config.host,'127.0.0.1');
 const id=randomUUID().replaceAll('-','').slice(0,16),schema='linux655_'+id,prefix='l655_'+id+'_',restoreName='laplata_monitor_restore_'+randomBytes(6).toString('hex');
 const admin=new pg.Pool({...config,max:1}),temp=fs.mkdtempSync(path.join(os.tmpdir(),'laplata-linux655-db-'));let db,restored,monitor,created=false,rolesCreated=false,fault=true;const calls=[];
 const roles=['owner','migrator','admin','runtime','backup'].map(n=>prefix+n),password=randomBytes(32).toString('hex'),key=randomBytes(32);
 const bin=process.env.TEST_POSTGRES_BIN||(process.platform==='win32'?'C:/Program Files/PostgreSQL/18/bin':'/usr/lib/postgresql/16/bin'),openssl=process.env.TEST_OPENSSL_BIN||(process.platform==='win32'?'C:/Program Files/Git/usr/bin/openssl.exe':'/usr/bin/openssl');
 const executable=name=>path.join(bin,name+(process.platform==='win32'?'.exe':''));
 try{
  const data=(await admin.query("SELECT current_setting('data_directory') AS dir")).rows[0].dir;assert.match(data,/laplata-replacement-514-/);assert.ok(fs.existsSync(executable('pg_dump')));assert.ok(fs.existsSync(openssl));
  const bootstrap=fs.readFileSync(new URL('../../deployment/linux/postgresql/01-create.sql',import.meta.url),'utf8').match(/BEGIN;\n([\s\S]*?)COMMIT;/)[1].replaceAll('lp_monitor_',prefix);await admin.query(bootstrap);rolesCreated=true;
  await admin.query('CREATE SCHEMA '+schema+' AUTHORIZATION '+roles[0]);
  await admin.query('SET ROLE '+roles[0]);await admin.query('SET search_path='+schema+',pg_catalog');
  await admin.query('CREATE TABLE schema_migrations(name text PRIMARY KEY,checksum char(64) NOT NULL,applied_at timestamptz NOT NULL DEFAULT now())');
  for(const file of fs.readdirSync(new URL('../../database/migrations/',import.meta.url)).filter(f=>/^\d+_.*\.sql$/.test(f)).sort()){const sql=fs.readFileSync(new URL('../../database/migrations/'+file,import.meta.url),'utf8');await admin.query(sql);await admin.query('INSERT INTO schema_migrations(name,checksum) VALUES($1,$2)',[file,hash(sql)]);}
  const policy=fs.readFileSync(new URL('../../deployment/linux/postgresql/02-policy.sql',import.meta.url),'utf8').replaceAll('laplata_monitor_prod',config.database).replaceAll('lp_monitor_',prefix).replaceAll('public',schema);await admin.query(policy);await admin.query('RESET ROLE');
  for(const r of [roles[3],roles[4]])await admin.query('ALTER ROLE '+r+" PASSWORD '"+password+"'");
  db=new pg.Pool({...config,user:roles[3],password,max:6,options:'-c search_path='+schema+',pg_catalog'});
  await t.test('runtime sin superusuario/DDL/DELETE/migraciones; backup separado de escritura',async()=>{
   const role=(await db.query('SELECT rolsuper,rolcreatedb,rolcreaterole,rolreplication FROM pg_roles WHERE rolname=current_user')).rows[0];assert.ok(Object.values(role).every(v=>!v));
   await assert.rejects(()=>db.query('CREATE TABLE forbidden_linux(id int)'),e=>e.code==='42501');await assert.rejects(()=>db.query('DELETE FROM checks WHERE false'),e=>e.code==='42501');await assert.rejects(()=>db.query('SELECT * FROM schema_migrations'),e=>e.code==='42501');
   const backup=new pg.Client({...config,user:roles[4],password,options:'-c search_path='+schema+',pg_catalog'});try{await backup.connect();await backup.query('SELECT count(*) FROM checks');await assert.rejects(()=>backup.query('UPDATE checks SET status=status WHERE false'),e=>e.code==='42501');}finally{await backup.end();}
  });
  await db.query("INSERT INTO branches(number,name) VALUES(64,'FICTICIA Linux 655')");const inventory=createInventoryService(db),device=await inventory.create({branch_number:64,name:'DVR FICTICIO Linux',device_type:'dvr',manufacturer:'Hikvision',ip_address:'203.0.113.64',port:80,protocol:'http',channel_capacity:16});
  const target={device_id:device.id,ip:'203.0.113.64',port:80,protocol:'http',allow_insecure_http:true},store=createCredentialStore(db,{keyProvider:async()=>key}),securityCheck=async()=>{};
  const diagnostics=createDiagnosticService(db,{securityCheck,targets:()=>[target],discoveryTargets:()=>[],credentialStore:store,transportFactory:()=>({async get(p){calls.push(p);if(p===PATHS.info)return {authenticated:true,body:'<DeviceInfo><model>SIMULATED-16</model></DeviceInfo>'};if(p===PATHS.channels)throw new DiagnosticError('unsupported','Simulado');if(p===PATHS.legacyChannels)return {body:'<VideoInputChannelList>'+Array.from({length:16},(_,i)=>'<VideoInputChannel><id>'+(i+1)+'</id><resDesc>'+(fault&&i===7?'NO VIDEO':'HD720P25')+'</resDesc></VideoInputChannel>').join('')+'</VideoInputChannelList>'};if(p===PATHS.storage)return {body:'<HDDList><hdd><id>1</id><status>normal</status></hdd></HDDList>'};assert.fail('Consulta no simulada');},search(){assert.fail('Búsquedas automáticas prohibidas');}})});
  await diagnostics.configureCredentials(device.id,{username:'FAKE_LINUX',password:'FAKE_LINUX_ONLY'});
  monitor=createMonitoringService(db,{diagnosticService:diagnostics,securityCheck,startupDelayMs:0,dispatchSpacingMs:0});await monitor.start();
  const due=()=>db.query("UPDATE device_monitoring SET next_due_at=now()-interval '1 second' WHERE device_id=$1",[device.id]);
  await t.test('inicio deshabilitado; 16 canales simulados, incidencia tras 2 fallas y recuperación tras 2 éxitos',async()=>{
   await monitor.tick();assert.equal(calls.length,0);assert.equal((await monitor.getRuntime()).status,'disabled');
   await monitor.configureBranch(64,{confirm:'CONFIGURE_MONITORING',enabled:true});await monitor.configureDevice(device.id,{confirm:'CONFIGURE_MONITORING',enabled:true,interval_seconds:900});await monitor.setRuntime(true);
   for(let i=0;i<2;i++){await due();await monitor.tick();}assert.equal((await db.query("SELECT count(*)::int n FROM incidents WHERE status='open'")).rows[0].n,1);
   fault=false;for(let i=0;i<2;i++){await due();await monitor.tick();}assert.equal((await db.query("SELECT count(*)::int n FROM incidents WHERE status='resolved'")).rows[0].n,1);assert.equal((await db.query('SELECT count(*)::int n FROM dvr_channels')).rows[0].n,16);assert.ok(calls.length>0);assert.ok(calls.every(p=>p!==PATHS.search));
   await monitor.setRuntime(false);await monitor.stop();monitor=null;
  });
  await t.test('pg_dump + cifrado CMS + restore vacío conserva historia y credenciales cifradas',async()=>{
   const ca=fileURLToPath(new URL('./fixtures/service-test-cert.pem',import.meta.url)),certKey=fileURLToPath(new URL('./fixtures/service-test-key.pem',import.meta.url));const encrypted=path.join(temp,'fake.dump.cms');
   const baseEnv={PATH:process.env.PATH,SystemRoot:process.env.SystemRoot,PGHOST:'127.0.0.1',PGPORT:String(config.port),PGDATABASE:config.database,PGUSER:roles[4],PGPASSWORD:password};
   await backups.pipeline([executable('pg_dump'),'-Fc','--no-owner','--no-acl','--schema='+schema],[openssl,'cms','-encrypt','-binary','-aes256','-outform','DER','-out',encrypted,ca],baseEnv);assert.ok(fs.statSync(encrypted).size>0);assert.equal(fs.readFileSync(encrypted).includes(Buffer.from('FAKE_LINUX_ONLY')),false);
   assert.match(restoreName,/^laplata_monitor_restore_[a-f0-9]{12}$/);await admin.query('CREATE DATABASE '+restoreName);created=true;
   await backups.pipeline([openssl,'cms','-decrypt','-binary','-inform','DER','-in',encrypted,'-inkey',certKey],[executable('pg_restore'),'--single-transaction','--exit-on-error','--no-owner','--no-privileges','--dbname='+restoreName],{...baseEnv,PGDATABASE:restoreName,PGUSER:config.user,PGPASSWORD:config.password});
   restored=new pg.Pool({...config,database:restoreName,options:'-c search_path='+schema+',pg_catalog'});
   for(const table of ['checks','incidents','incident_events','notifications','dvr_channels','schema_migrations']){
    const source=await admin.query('SELECT count(*)::int n FROM '+schema+'.'+table);const target=await restored.query('SELECT count(*)::int n FROM '+table);assert.deepEqual(target.rows,source.rows,table);
   }
   assert.equal((await restored.query('SELECT enabled FROM monitoring_control WHERE id=1')).rows[0].enabled,false);
   assert.equal((await createCredentialStore(restored,{keyProvider:async()=>key}).read(device,authorizeTarget(device,[target]))).password,'FAKE_LINUX_ONLY');
   await assert.rejects(()=>createCredentialStore(restored,{keyProvider:async()=>randomBytes(32)}).read(device,authorizeTarget(device,[target])));
   const original=await db.query('SELECT ciphertext FROM device_credentials WHERE device_id=$1',[device.id]),copy=await restored.query('SELECT ciphertext FROM device_credentials WHERE device_id=$1',[device.id]);assert.equal(hash(original.rows[0].ciphertext),hash(copy.rows[0].ciphertext));
  });
 }finally{
  await monitor?.stop();await restored?.end();await db?.end();await admin.query('RESET ROLE');if(created){assert.match(restoreName,/^laplata_monitor_restore_[a-f0-9]{12}$/);await admin.query('DROP DATABASE '+restoreName);}await admin.query('DROP SCHEMA IF EXISTS '+schema+' CASCADE');if(rolesCreated)for(const role of roles.slice().reverse())await admin.query('DROP ROLE '+role);await admin.end();assert.equal(path.dirname(path.resolve(temp)),path.resolve(os.tmpdir()));assert.match(path.basename(temp),/^laplata-linux655-db-/);fs.rmSync(temp,{recursive:true,force:true});
 }
});

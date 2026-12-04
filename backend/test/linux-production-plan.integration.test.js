import test from 'node:test';
import assert from 'node:assert/strict';
import {randomBytes} from 'node:crypto';
import {readFile,readdir} from 'node:fs/promises';
import pg from 'pg';
import runner from '../scripts/test-replacement.cjs';
import {getDatabaseConfig} from '../src/config/env.js';
test('658: roles, límites y smoke readonly en base nueva de clúster temporal',{skip:process.env.TEST_REPLACEMENT_E2E!=='1',timeout:120000},async t=>{
 const config=getDatabaseConfig();runner.assertTestDatabase(config.database);assert.equal(config.database,process.env.REPLACEMENT_TEST_DATABASE);assert.equal(config.host,'127.0.0.1');
 const id=randomBytes(6).toString('hex'),database='laplata_monitor_limits_'+id,prefix='p658_'+id+'_',names=['owner','migrator','admin','runtime','backup'].map(n=>prefix+n),password=randomBytes(32).toString('hex');
 const root=new pg.Client(config),clients=[],createdRoles=[];let created=false;
 try{
  await root.connect();assert.match((await root.query("SELECT current_setting('data_directory') dir")).rows[0].dir,/laplata-replacement-514-/);
  for(const [i,name] of names.entries()){await root.query('CREATE ROLE '+name+(i===0?' NOLOGIN':' LOGIN')+" NOINHERIT NOSUPERUSER NOCREATEDB NOCREATEROLE NOREPLICATION"+(i===0?'':" PASSWORD '"+password+"'"));createdRoles.push(name);}
  assert.match(database,/^laplata_monitor_limits_[a-f0-9]{12}$/);await root.query('CREATE DATABASE '+database+' OWNER '+names[0]);created=true;
  const admin=new pg.Client({...config,database});clients.push(admin);await admin.connect();await admin.query('SET ROLE '+names[0]);
  await admin.query('CREATE TABLE schema_migrations(name text PRIMARY KEY,checksum char(64),applied_at timestamptz DEFAULT now())');
  for(const file of (await readdir(new URL('../../database/migrations/',import.meta.url))).filter(n=>/^\d+_.*\.sql$/.test(n)).sort())await admin.query(await readFile(new URL('../../database/migrations/'+file,import.meta.url),'utf8'));
  const replace=sql=>sql.replaceAll('laplata_monitor_prod',database).replaceAll('lp_monitor_',prefix);
  await admin.query(replace(await readFile(new URL('../../deployment/linux/postgresql/02-policy.sql',import.meta.url),'utf8')));await admin.query('RESET ROLE');
  await admin.query(replace((await readFile(new URL('../../deployment/linux/production-658/postgresql/03-role-limits.sql',import.meta.url),'utf8')).split('\n').filter(line=>!line.startsWith('\\')).join('\n')));
  await t.test('límites se aplican al rol nuevo y al nombre de base exclusivo',async()=>{
   const rows=(await admin.query('SELECT rolname,rolconnlimit FROM pg_roles WHERE rolname=ANY($1)',[names.slice(1)])).rows;
   assert.equal(rows.find(r=>r.rolname===names[3]).rolconnlimit,5);assert.equal(rows.find(r=>r.rolname===names[4]).rolconnlimit,1);
   assert.equal((await admin.query('SELECT datconnlimit FROM pg_database WHERE datname=$1',[database])).rows[0].datconnlimit,12);
   const backup=new pg.Client({...config,database,user:names[4],password});clients.push(backup);await backup.connect();assert.equal((await backup.query("SELECT current_setting('default_transaction_read_only') v")).rows[0].v,'on');
   await assert.rejects(()=>backup.query('UPDATE public.checks SET status=status WHERE false'),e=>['25006','42501'].includes(e.code));
  });
  await t.test('runtime ejecuta smoke sin escrituras, con global apagado e inventario vacío',async()=>{
   const runtime=new pg.Client({...config,database,user:names[3],password});clients.push(runtime);await runtime.connect();
   const sql=replace((await readFile(new URL('../../deployment/linux/production-658/postgresql/04-smoke-runtime.sql',import.meta.url),'utf8')).split('\n').filter(line=>!line.startsWith('\\')).join('\n'));
   const results=await runtime.query(sql),rows=results.flatMap(r=>r.rows||[]);
   for(const row of rows)for(const value of Object.values(row))if(typeof value==='boolean')assert.equal(value,true);
   const settings=rows.find(r=>Object.hasOwn(r,'statement_timeout'));assert.equal(settings.statement_timeout,'10s');assert.equal(settings.lock_timeout,'2s');assert.equal(settings.temp_file_limit,'64MB');assert.equal(settings.work_mem,'4MB');
  });
 }finally{
  for(const client of clients.reverse())await client.end();
  if(created){assert.match(database,/^laplata_monitor_limits_[a-f0-9]{12}$/);await root.query('DROP DATABASE '+database);}
  for(const name of createdRoles.reverse()){assert.ok(name.startsWith(prefix));await root.query('DROP ROLE '+name);}await root.end();
 }
});

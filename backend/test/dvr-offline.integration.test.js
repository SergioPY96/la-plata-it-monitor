import test from 'node:test';import assert from 'node:assert/strict';import {randomUUID,createHash} from 'node:crypto';import {readFile,readdir} from 'node:fs/promises';import pg from 'pg';
import runner from '../scripts/test-replacement.cjs';import {getDatabaseConfig} from '../src/config/env.js';import {evaluateAutomaticIncidents} from '../src/incidents/evaluate.js';import {createDashboardService} from '../src/dashboard/service.js';
test('isolated PostgreSQL: two failures confirm offline, authentication is distinct and two successes recover without deleting history',{skip:process.env.TEST_REPLACEMENT_E2E!=='1'},async()=>{
 const config=getDatabaseConfig();runner.assertTestDatabase(config.database);assert.equal(config.host,'127.0.0.1');const admin=new pg.Pool(config),schema='offline_'+randomUUID().replaceAll('-','');let pool;
 try{await admin.query('CREATE SCHEMA '+schema);pool=new pg.Pool({...config,options:'-c search_path='+schema+',pg_catalog'});
  for(const f of (await readdir(new URL('../../database/migrations/',import.meta.url))).filter(n=>/^\d+_.*\.sql$/.test(n)).sort())await pool.query(await readFile(new URL('../../database/migrations/'+f,import.meta.url),'utf8'));
  const branch=(await pool.query("INSERT INTO branches(number,name,enabled) VALUES(7,'SUCURSAL SIMULADA',true) RETURNING id")).rows[0];
  const d=(await pool.query("INSERT INTO devices(branch_id,name,device_type,manufacturer,ip_address,port,protocol,enabled) VALUES($1,'DVR FICTICIO','dvr','Hikvision','203.0.113.7',80,'http',true) RETURNING id",[branch.id])).rows[0];
  await pool.query("INSERT INTO device_monitoring(device_id,interval_seconds,last_outcome) VALUES($1,300,'completed')",[d.id]);let tick=Date.parse('2026-11-12T12:00:00Z');
  const target_signature=createHash('sha256').update(JSON.stringify([String(d.id),'203.0.113.7','http',80])).digest('hex'),dashboard=createDashboardService(pool,{runtime:()=>({active:true}),now:()=>new Date(tick+1000)});
  async function observe(kind){tick+=300000;const failure=kind==='failure',auth=kind==='authentication',details={source:'automatic',target_signature,category:failure?'timeout':auth?'authentication':'normal',device:{state:failure?'no_connection':auth?'error':'normal',category:failure?'timeout':auth?'authentication':'normal',authenticated:!failure&&!auth},storage:{state:'unverified',disks:[]},channels:[]};
   const c=await pool.connect();try{await c.query('BEGIN');const check=(await c.query("INSERT INTO checks(device_id,check_type,method,status,started_at,finished_at,details) VALUES($1,'automatic_isapi','hikvision_isapi',$2,$3,$3,$4) RETURNING *",[d.id,failure||auth?'error':'warning',new Date(tick),details])).rows[0];await evaluateAutomaticIncidents(c,check);await c.query('COMMIT');}catch(e){await c.query('ROLLBACK');throw e;}finally{c.release();}
   return (await dashboard.devices(7)).devices[0].connection;
  }
  assert.equal((await observe('failure')).state,'pending');assert.equal((await pool.query("SELECT count(*)::int n FROM incidents WHERE problem_type='connection'")).rows[0].n,0);
  assert.equal((await observe('failure')).state,'offline');assert.equal((await observe('authentication')).state,'error');
  assert.equal((await observe('failure')).state,'pending');assert.equal((await observe('failure')).state,'offline');
  assert.equal((await pool.query("SELECT count(*)::int n FROM incidents WHERE problem_type='connection'")).rows[0].n,1);
  assert.equal((await observe('normal')).state,'recovering');assert.equal((await observe('normal')).state,'online');
  const incidents=(await pool.query("SELECT * FROM incidents WHERE problem_type='connection'")).rows;assert.equal(incidents.length,1);assert.equal(incidents[0].status,'resolved');assert.ok((await pool.query('SELECT count(*)::int n FROM incident_events')).rows[0].n>=4);assert.equal((await pool.query('SELECT count(*)::int n FROM checks')).rows[0].n,7);
 }finally{if(pool)await pool.end();await admin.query('DROP SCHEMA IF EXISTS '+schema+' CASCADE');await admin.end();}
});

import assert from 'node:assert/strict';
import {randomUUID,createHash} from 'node:crypto';
import {readFile,readdir} from 'node:fs/promises';
import pg from 'pg';
import runner from '../../scripts/test-replacement.cjs';
import {getDatabaseConfig} from '../../src/config/env.js';
import {createInventoryService} from '../../src/inventory/service.js';
import {targetIdentity} from '../../src/diagnostics/targets.js';
export async function dvrInventoryFixture({now=new Date()}={}) {
 const config=getDatabaseConfig();runner.assertTestDatabase(config.database);assert.equal(config.database,process.env.REPLACEMENT_TEST_DATABASE);assert.equal(config.host,'127.0.0.1');
 const admin=new pg.Pool({...config,max:1}),schema='dvr_inventory_'+randomUUID().replaceAll('-','');let pool;
 const close=async()=>{await pool?.end();await admin.query('DROP SCHEMA IF EXISTS '+schema+' CASCADE');await admin.end();};
 try{
  await admin.query('CREATE SCHEMA '+schema);pool=new pg.Pool({...config,max:5,options:'-c search_path='+schema+',pg_catalog'});
  for(const f of(await readdir(new URL('../../../database/migrations/',import.meta.url))).filter(f=>/^\d+_.*\.sql$/.test(f)).sort())await pool.query(await readFile(new URL('../../../database/migrations/'+f,import.meta.url),'utf8'));
  await pool.query("INSERT INTO branches(number,name) SELECT n,'SUCURSAL SIMULADA '||n FROM generate_series(1,65)n ON CONFLICT(number)DO NOTHING");
  const inventory=createInventoryService(pool);
  async function make(branch,ip,enabled=true){const d=await inventory.create({branch_number:branch,device_type:'dvr',name:'DVR FICTICIO '+branch,manufacturer:'Hikvision',model:'SIMULADO',ip_address:ip,port:80,protocol:'http',channel_capacity:4});await pool.query('UPDATE branches SET enabled=true WHERE number=$1',[branch]);await pool.query('UPDATE devices SET enabled=$2 WHERE id=$1',[d.id,enabled]);await pool.query('INSERT INTO device_monitoring(device_id,interval_seconds,next_due_at)VALUES($1,900,now()+interval \'15 minutes\')',[d.id]);return d;}
  async function save(d,change={},date=new Date(+now-60000)){const details={source:'automatic',target_signature:createHash('sha256').update(targetIdentity({deviceId:String(d.id),ip:d.ip_address,port:80,protocol:'http'})).digest('hex'),category:'normal',device:{state:'normal',authenticated:true},...change};return(await pool.query("INSERT INTO checks(device_id,check_type,method,status,started_at,finished_at,details)VALUES($1,'automatic_isapi','hikvision_isapi',$2,$3,$3,$4)RETURNING id",[d.id,change.category==='authentication'?'error':change.category==='timeout'?'error':'ok',date,details])).rows[0].id;}
  const good=await make(1,'192.0.2.1'),second=await make(1,'192.0.2.101',false),auth=await make(2,'192.0.2.2'),offline=await make(3,'192.0.2.3'),stale=await make(4,'192.0.2.4'),replaced=await make(5,'192.0.2.5',false);
  await save(good);await save(auth,{category:'authentication',device:{state:'error',category:'authentication',authenticated:false}});
  const lost={category:'timeout',device:{state:'no_connection',category:'timeout',authenticated:false}};
  await save(offline,lost,new Date(+now-960000));const lostId=await save(offline,lost);
  await pool.query("INSERT INTO incidents(device_id,source_check_id,title,severity,status,origin,problem_type)VALUES($1,$2,'FICTICIO sin comunicación','critical','open','automatic','connection')",[offline.id,lostId]);
  await pool.query("INSERT INTO incident_rules_state(device_id,problem_type,failure_streak,last_check_id)VALUES($1,'connection',2,$2)",[offline.id,lostId]);
  await save(stale,{},new Date(+now-172800000));await save(replaced);
  await pool.query("UPDATE devices SET lifecycle_status='replaced',retired_at=now(),enabled=false WHERE id=$1",[replaced.id]);
  const snapshot=async()=>({counts:(await pool.query("SELECT (SELECT count(*) FROM devices)::int devices,(SELECT count(*) FROM checks)::int checks,(SELECT count(*) FROM incidents)::int incidents,(SELECT count(*) FROM monitoring_audit)::int audit,(SELECT count(*) FROM device_target_requests)::int requests")).rows[0],
   schedules:(await pool.query('SELECT device_id,interval_seconds FROM device_monitoring ORDER BY device_id')).rows,
   enabled:(await pool.query('SELECT id,enabled,lifecycle_status FROM devices ORDER BY id')).rows,
   branches:(await pool.query('SELECT number,enabled FROM branches ORDER BY number')).rows});
  return {pool,inventory,devices:{good,second,auth,offline,stale,replaced},now,snapshot,close};
 }catch(error){await close();throw error;}
}

import test from 'node:test';
import assert from 'node:assert/strict';
import {randomUUID} from 'node:crypto';
import {readFile,readdir} from 'node:fs/promises';
import pg from 'pg';
import runner from '../scripts/test-replacement.cjs';
import {getDatabaseConfig} from '../src/config/env.js';
import {createInventoryService} from '../src/inventory/service.js';
import {createCredentialStore} from '../src/diagnostics/credentials.js';
import {createDiagnosticService} from '../src/diagnostics/service.js';
import {createMonitoringService} from '../src/monitoring/service.js';
import {DiagnosticError} from '../src/diagnostics/errors.js';
import {observeDatabase,withTransaction} from '../src/db/observability.js';
import {PATHS} from '../src/adapters/recorders/hikvision/transport.js';

test('phase 1: real isolated SQL, authentication deadlines, durable claims, outages and pool recovery',
 {skip:process.env.TEST_REPLACEMENT_E2E!=='1',timeout:120000},async t=>{
 const cfg=getDatabaseConfig();runner.assertTestDatabase(cfg.database);assert.equal(cfg.host,'127.0.0.1');assert.equal(cfg.database,process.env.REPLACEMENT_TEST_DATABASE);
 const admin=new pg.Pool({...cfg,max:1}),schema='engine_'+randomUUID().replaceAll('-',''),services=[];let pool,down=false;
 try{
  await admin.query('CREATE SCHEMA '+schema);pool=new pg.Pool({...cfg,max:4,options:'-c search_path='+schema+',pg_catalog'});
  for(const name of(await readdir(new URL('../../database/migrations/',import.meta.url))).filter(n=>/^\d+.*\.sql$/.test(n)).sort())await pool.query(await readFile(new URL('../../database/migrations/'+name,import.meta.url),'utf8'));
  const database={query(...args){return down?Promise.reject(Error('PRIVATE_DB')):pool.query(...args);},connect(...args){if(!down)return pool.connect(...args);const e=Object.assign(Error('PRIVATE_DB'),{code:'53300'});if(typeof args[0]==='function'){queueMicrotask(()=>args[0](e));return;}return Promise.reject(e);}};
  const events=[],metrics=observeDatabase(database,{onEvent:e=>events.push(e)});
  const inventory=createInventoryService(pool);await inventory.registerBranches();const devices=[],targets=[];
  const store=createCredentialStore(pool,{keyProvider:async()=>Buffer.alloc(32,17)});
  for(let n=1;n<=3;n++){
   const d=await inventory.create({branch_number:n,name:'FICTITIOUS '+n,device_type:'dvr',manufacturer:'Hikvision',ip_address:'203.0.113.'+n,port:80,protocol:'http',channel_capacity:1});devices.push(d);targets.push({device_id:d.id,ip:d.ip_address,port:80,protocol:'http',allow_insecure_http:true});
   await store.save(d,{deviceId:String(d.id),ip:d.ip_address,port:80,protocol:'http'},{username:'FAKE',password:'FAKE_ONLY'});
   await pool.query('UPDATE devices SET enabled=true WHERE id=$1',[d.id]);await pool.query("INSERT INTO device_monitoring(device_id,next_due_at) VALUES($1,now()+interval '1 hour')",[d.id]);await pool.query("INSERT INTO device_clock_monitoring(device_id,next_due_at) VALUES($1,now()+interval '1 hour') ON CONFLICT(device_id) DO UPDATE SET next_due_at=EXCLUDED.next_due_at",[d.id]);
  }
  await pool.query('UPDATE branches SET enabled=true');await pool.query('UPDATE monitoring_control SET enabled=true,revision=1,activated_at=now()');
  let fault=null,calls=0,gate=null,active=0,maxActive=0;const perDevice=new Map(),maximumPerDevice=new Map();
  const diagnostics=createDiagnosticService(database,{targets:()=>targets,discoveryTargets:()=>[],credentialStore:store,securityCheck:async()=>{},clockReference:async()=>({synchronized:true,checked_at:new Date().toISOString(),source:'fixture'}),transportFactory:(target,_credentials,{onRequest}={})=>({async get(path){
   assert.ok(targets.some(x=>x.ip===target.ip));calls++;onRequest?.();active++;maxActive=Math.max(maxActive,active);const n=(perDevice.get(target.deviceId)||0)+1;perDevice.set(target.deviceId,n);maximumPerDevice.set(target.deviceId,Math.max(maximumPerDevice.get(target.deviceId)||0,n));
   try{if(gate)await gate;if(fault)throw new DiagnosticError(fault,'PRIVATE_FAKE_SECRET');if(path===PATHS.time)return {authenticated:true,body:JSON.stringify({Time:{localTime:new Date().toISOString(),timeType:'UTC',timeZone:'CST+3:00:00'}})};return {authenticated:true,body:'<DeviceInfo><model>SIMULATED</model></DeviceInfo>'};}
   finally{active--;perDevice.set(target.deviceId,n-1);}
  }}),runAdapter:async({transport})=>{try{const reply=await transport.get(PATHS.info);return {version:1,source:'automatic',status:'ok',category:'normal',device:{state:'normal',authenticated:reply.authenticated},channels:[],storage:{state:'normal',disks:[]},attempts:[]};}catch(error){return {version:1,source:'automatic',status:'error',category:error.category,device:{state:error.category==='no_connection'?'no_connection':'error',authenticated:false,category:error.category},channels:[],storage:{state:'unverified',disks:[]},attempts:[]};}}});
  const make=(extra={})=>{const s=createMonitoringService(database,{diagnosticService:diagnostics,securityCheck:async()=>{},startupDelayMs:0,dispatchSpacingMs:0,heartbeatMs:60000,...extra});services.push(s);return s;};
  const scheduler=make(),d=devices[0];
  const clockDue=async()=>{await pool.query('UPDATE device_clock_monitoring SET next_due_at=now() WHERE device_id=$1',[d.id]);await scheduler.tick();return(await pool.query("SELECT * FROM checks WHERE device_id=$1 AND check_type='automatic_clock' ORDER BY id DESC LIMIT 1",[d.id])).rows[0];};
  const state=async()=>(await pool.query('SELECT * FROM device_clock_monitoring WHERE device_id=$1',[d.id])).rows[0];
  await t.test('fresh clock only updates last valid; skipped attempts do not renew real rejection deadline',async()=>{
   const first=await clockDue();assert.equal(first.details.state,'verified');assert.equal(first.details.real_device_query,true);const valid=(await state()).last_valid_observed_at.toISOString();
   fault='authentication';await clockDue();const before=calls,blocked=await clockDue();assert.equal(blocked.details.reason,'authentication_cooldown');assert.equal(blocked.details.real_device_query,false);assert.equal(blocked.details.request_count,0);assert.equal((await state()).last_valid_observed_at.toISOString(),valid);
   for(let n=0;n<4;n++){const skipped=await clockDue();assert.equal(skipped.details.blocked_until,blocked.details.blocked_until);assert.equal(skipped.details.status,'unknown');}assert.equal(calls,before);
   await pool.query("INSERT INTO checks(device_id,check_type,method,status,started_at,finished_at,details) VALUES($1,'automatic_clock','hikvision_isapi','ok',now(),now(),$2)",[d.id,{state:'verified',authentication_binding:blocked.details.authentication_binding,authenticated_response:false,real_device_query:true}]);
   assert.equal((await clockDue()).details.reason,'authentication_cooldown');assert.equal(calls,before);
   await pool.query("UPDATE checks SET started_at=now()-interval '16 minutes',finished_at=now()-interval '16 minutes' WHERE device_id=$1 AND check_type='automatic_clock' AND details->>'reason'='authentication'",[d.id]);fault=null;const recovered=await clockDue();assert.equal(recovered.details.state,'verified');assert.equal(calls,before+1);assert.notEqual((await state()).last_valid_observed_at.toISOString(),valid);
  });
  await t.test('a fresh general authenticated success retires cooldown but is not itself a clock read',async()=>{
   fault='authentication';await clockDue();fault=null;const previous=(await state()).last_valid_check_id;
   await pool.query('UPDATE device_monitoring SET next_due_at=now() WHERE device_id=$1',[d.id]);await scheduler.tick();assert.equal((await state()).last_valid_check_id,previous);const r=await clockDue();assert.equal(r.details.state,'verified');
  });
  await t.test('a credential revision has its own binding and does not inherit a previous rejection',async()=>{
   fault='authentication';await clockDue();const before=calls;await store.save(d,{deviceId:String(d.id),ip:d.ip_address,port:80,protocol:'http'},{username:'FAKE',password:'FAKE_ROTATED_ONLY'});fault=null;const check=await clockDue();assert.equal(calls,before+1);assert.equal(check.details.state,'verified');
  });
  await t.test('concurrent dispatch claims once per device and never exceeds two global slots',async()=>{
   const beforeId=(await pool.query('SELECT coalesce(max(claimed_at),now()-interval \'1 day\') at FROM monitoring_executions')).rows[0].at;
   await pool.query("UPDATE device_clock_monitoring SET next_due_at=now()+interval '1 hour'");await pool.query('UPDATE device_monitoring SET next_due_at=now()');let release;gate=new Promise(r=>release=r);const second=make();const pending=Promise.all([scheduler.tick(),second.tick()]);
   try{for(let n=0;n<200&&active<2;n++)await new Promise(r=>setTimeout(r,5));assert.equal(active,2);assert.equal(Number((await pool.query('SELECT count(*) n FROM device_monitoring WHERE lease_until>now()')).rows[0].n),2);}finally{release();gate=null;}await pending;await scheduler.tick();
   assert.equal(maxActive,2);assert.ok([...maximumPerDevice.values()].every(n=>n<=1));const rows=(await pool.query("SELECT device_id,count(*)::int n FROM monitoring_executions WHERE kind='diagnostic' AND claimed_at>$1 GROUP BY device_id",[beforeId])).rows;assert.equal(rows.length,3);assert.ok(rows.every(x=>x.n===1));assert.equal((await pool.query("SELECT count(*)::int n FROM monitoring_executions WHERE finished_at IS NULL")).rows[0].n,0);
  });
  await t.test('busy before I/O retries in five seconds instead of consuming fifteen minutes, with durable trace',async()=>{
   const busy=make({diagnosticService:{run:async()=>{throw new DiagnosticError('busy','PRIVATE');}}});await pool.query('UPDATE device_monitoring SET next_due_at=now() WHERE device_id=$1',[d.id]);await busy.tick();const row=(await pool.query("SELECT extract(epoch FROM(next_due_at-now())) gap FROM device_monitoring WHERE device_id=$1",[d.id])).rows[0];assert.ok(Number(row.gap)<=5&&Number(row.gap)>0);
   const trace=(await pool.query('SELECT * FROM monitoring_executions WHERE device_id=$1 ORDER BY claimed_at DESC LIMIT 1',[d.id])).rows[0];assert.equal(trace.outcome,'not_started');assert.equal(trace.reason,'busy');assert.equal(trace.real_device_query,false);assert.ok(trace.scheduled_at&&trace.claimed_at&&trace.started_at&&trace.finished_at);assert.ok(trace.scheduler_delay_ms>=0);
  });
  await t.test('DB outage blocks I/O; recovery releases clients and resumes without enabling anything new',async()=>{
   const before=calls;down=true;await scheduler.tick();assert.equal(calls,before);assert.equal(scheduler.runtime().active,false);await assert.rejects(()=>database.connect());down=false;await scheduler.tick();assert.equal(scheduler.runtime().active,true);assert.equal(metrics().pending,0);assert.ok(events.some(e=>e.reason==='connection_limit'));assert.doesNotMatch(JSON.stringify(events),/PRIVATE/);
  });
  await t.test('statement timeout rollback releases a real client for subsequent work',async()=>{
   await assert.rejects(()=>withTransaction(database,async c=>{await c.query("SET LOCAL statement_timeout='20ms'");await c.query('SELECT pg_sleep(0.1)');}),e=>e.code==='57014');assert.equal((await database.query('SELECT 1 AS value')).rows[0].value,1);assert.equal(metrics().pending,0);
  });
  await t.test('native pg-pool query, callback and transaction paths account for every release once',async()=>{
   const observed=new pg.Pool({...cfg,max:1,options:'-c search_path='+schema+',pg_catalog'}),stats=observeDatabase(observed);
   try{
    for(let i=0;i<5;i++)assert.equal((await observed.query('SELECT 1 AS value')).rows[0].value,1);
    assert.equal(stats().acquired,5);assert.equal(stats().released,5);
    await assert.rejects(()=>observed.query('SELECT 1/0'),e=>e.code==='22012');
    await withTransaction(observed,c=>c.query('SELECT 1'));
    await new Promise((resolve,reject)=>observed.connect((error,client,release)=>{if(error){reject(error);return;}client.release();release();resolve();}));
    assert.equal(stats().acquired,8);assert.equal(stats().released,8);assert.equal(stats().pending,0);assert.equal(observed.idleCount,1);
   }finally{await observed.end();}
  });
  await t.test('real connection limit rejection is classified without increasing server limits',async()=>{
   const role='phase1_'+randomUUID().replaceAll('-',''),secret=randomUUID();let first,limited;
   try{await admin.query(`CREATE ROLE ${role} LOGIN CONNECTION LIMIT 1 PASSWORD '${secret}'`);first=new pg.Client({...cfg,user:role,password:secret});await first.connect();limited=new pg.Pool({...cfg,user:role,password:secret,max:1});const notices=[];observeDatabase(limited,{onEvent:e=>notices.push(e)});await assert.rejects(()=>limited.connect(),e=>e.code==='53300');assert.ok(notices.some(e=>e.reason==='connection_limit'));assert.doesNotMatch(JSON.stringify(notices),new RegExp(secret));await first.end();first=null;const available=await limited.connect();available.release();}finally{await first?.end();await limited?.end();await admin.query('DROP ROLE IF EXISTS '+role);}
  });
  await t.test('expired claims without evidence are abandoned and retried; committed evidence is reconciled once',async()=>{
   await pool.query('UPDATE device_monitoring SET next_due_at=now() WHERE device_id=$1',[devices[1].id]);const token=randomUUID();await pool.query("UPDATE device_monitoring SET claim_token=$2,claimed_revision=1,lease_until=now()-interval '1 second' WHERE device_id=$1",[devices[1].id,token]);
   await pool.query("INSERT INTO monitoring_executions(claim_token,device_id,instance_id,kind,scheduled_at) VALUES($1,$2,$3,'diagnostic',now()-interval '60 seconds')",[token,devices[1].id,randomUUID()]);await scheduler.tick();assert.equal((await pool.query('SELECT outcome FROM monitoring_executions WHERE claim_token=$1',[token])).rows[0].outcome,'abandoned');
   const token2=randomUUID(),id=devices[2].id;await pool.query("UPDATE device_monitoring SET claim_token=$2,claimed_revision=1,lease_until=now()-interval '1 second',next_due_at=now()+interval '15 minutes' WHERE device_id=$1",[id,token2]);
   await pool.query("INSERT INTO monitoring_executions(claim_token,device_id,instance_id,kind,scheduled_at) VALUES($1,$2,$3,'diagnostic',now()-interval '60 seconds')",[token2,id,randomUUID()]);
   await pool.query("INSERT INTO checks(device_id,check_type,method,status,started_at,finished_at,details) VALUES($1,'automatic_isapi','hikvision_isapi','unknown',now(),now(),$2)",[id,{monitoring_claim_token:token2}]);const before=calls;await scheduler.tick();assert.equal((await pool.query('SELECT outcome FROM monitoring_executions WHERE claim_token=$1',[token2])).rows[0].outcome,'completed');assert.equal(calls,before);
  });
  await t.test('no intervals changed; unknown traces are never exposed as successful reads',async()=>{
   assert.ok((await pool.query('SELECT interval_seconds FROM device_monitoring')).rows.every(x=>x.interval_seconds===900));assert.ok((await pool.query("SELECT details FROM checks WHERE details->>'reason'='authentication_cooldown'")).rows.every(x=>x.details.state==='unverifiable'&&x.details.real_device_query===false));
   assert.equal((await pool.query('SELECT count(*)::int n FROM incidents')).rows[0].n,0);
  });
  await t.test('batch support preserves the one-second SQL admission default and oldest-due fairness',async()=>{
   await pool.query("UPDATE device_clock_monitoring SET next_due_at=now()+interval '1 hour'");await pool.query("UPDATE device_monitoring SET next_due_at=now()-interval '1 second'");await pool.query('UPDATE monitoring_control SET next_dispatch_at=now()');
   const normal=make({dispatchSpacingMs:1000});const before=calls;await normal.tick();assert.equal(calls,before+1);await normal.tick();assert.equal(calls,before+1);assert.equal(normal.runtime().dispatch_spacing_seconds,1);assert.equal(normal.runtime().max_claims_per_dispatch,2);
   // Clock is oldest, so it wins the next admitted slot over general jobs.
   await pool.query("UPDATE device_clock_monitoring SET next_due_at=now()-interval '1 minute' WHERE device_id=$1",[d.id]);await pool.query('UPDATE monitoring_control SET next_dispatch_at=now()');await normal.tick();const last=(await pool.query('SELECT kind FROM monitoring_executions ORDER BY claimed_at DESC LIMIT 1')).rows[0];assert.equal(last.kind,'clock');
  });
  await t.test('simultaneous simulated disconnects retain double confirmation, recovery and history',async()=>{
   const round=async()=>{await pool.query("UPDATE device_clock_monitoring SET next_due_at=now()+interval '1 hour'");await pool.query('UPDATE device_monitoring SET next_due_at=now()');await pool.query('UPDATE monitoring_control SET next_dispatch_at=now()');await scheduler.tick();await scheduler.tick();};
   const open=async()=>Number((await pool.query("SELECT count(*) n FROM incidents WHERE status<>'resolved'")).rows[0].n);
   fault='no_connection';await round();assert.equal(await open(),0);await round();assert.equal(await open(),3);fault=null;await round();assert.equal(await open(),3);await round();assert.equal(await open(),0);assert.equal((await pool.query("SELECT count(*)::int n FROM incidents WHERE status='resolved'")).rows[0].n,3);
  });
 }finally{down=false;for(const s of services)await s.stop();await pool?.end();await admin.query('DROP SCHEMA IF EXISTS '+schema+' CASCADE');await admin.end();}
});

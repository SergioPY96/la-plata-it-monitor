import test from 'node:test';
import assert from 'node:assert/strict';
import {randomUUID,createHash} from 'node:crypto';
import {readFile,readdir} from 'node:fs/promises';
import pg from 'pg';
import runner from '../scripts/test-replacement.cjs';
import {getDatabaseConfig} from '../src/config/env.js';
import {createIncidentService} from '../src/incidents/service.js';
import {evaluateAutomaticIncidents} from '../src/incidents/evaluate.js';
import {targetIdentity} from '../src/diagnostics/targets.js';
import {recordingPolicySignature} from '../src/diagnostics/recording-health.js';
test('6533: alert overview and lifecycle with isolated PostgreSQL; no DVR network',{skip:process.env.TEST_REPLACEMENT_E2E!=='1',timeout:90000},async t=>{
 const config=getDatabaseConfig();runner.assertTestDatabase(config.database);assert.equal(config.database,process.env.REPLACEMENT_TEST_DATABASE);assert.equal(config.host,'127.0.0.1');
 const admin=new pg.Pool({...config,max:1}),schema='alerts_'+randomUUID().replaceAll('-','');let pool;let tick=Date.now()-120000;
 try{
  await admin.query('CREATE SCHEMA '+schema);pool=new pg.Pool({...config,max:4,options:'-c search_path='+schema+',pg_catalog'});
  for(const file of (await readdir(new URL('../../database/migrations/',import.meta.url))).filter(n=>/^\d+_.*\.sql$/.test(n)).sort())await pool.query(await readFile(new URL('../../database/migrations/'+file,import.meta.url),'utf8'));
  const make=async number=>{
   const b=(await pool.query("INSERT INTO branches(number,name,enabled) VALUES($1,'Sucursal simulada',true) ON CONFLICT(number) DO UPDATE SET enabled=true RETURNING id",[number])).rows[0];
   const d=(await pool.query("INSERT INTO devices(branch_id,name,device_type,manufacturer,ip_address,port,protocol,enabled) VALUES($1,$2,'dvr','Hikvision',$3,443,'https',true) RETURNING *",[b.id,'DVR simulado '+number,'203.0.113.'+number])).rows[0];
   const c=(await pool.query("INSERT INTO dvr_channels(device_id,branch_id,recorder_type,channel_number) VALUES($1,$2,'dvr',4) RETURNING *",[d.id,b.id])).rows[0];
   await pool.query("INSERT INTO device_monitoring(device_id,interval_seconds,last_outcome) VALUES($1,900,'completed')",[d.id]);
   return {...d,channel:c,ip:'203.0.113.'+number};
  };
  const eight=await make(8),sixtyFive=await make(65),service=createIncidentService(pool);
  const signature=d=>createHash('sha256').update(targetIdentity({deviceId:String(d.id),ip:d.ip,port:443,protocol:'https'})).digest('hex');
  const observe=async(d,{signal='signal_present',disk='normal',offline=false,recording=false,motion=false,hddEvents}={})=>{
   const details=recording?{kind:'recordings',source:'automatic',category:'normal',target_signature:signature(d),policy_signature:'fixture-policy',channels:[{number:4,recording_health:{state:motion?'no_recording_found':'gap_confirmed',absence_is_failure:!motion}}]}:
    {source:'automatic',category:offline?'no_connection':'normal',target_signature:signature(d),device:offline?{state:'no_connection',category:'no_connection'}:{state:'normal',authenticated:true},storage:{state:disk,disks:[{id:1,state:disk}],...(hddEvents?{hdd_events:{state:'verified',complete:true,events:hddEvents}}:{})},channels:[{number:4,state:signal}]};
   const at=new Date(tick+=1000),row=(await pool.query("INSERT INTO checks(device_id,check_type,method,status,started_at,finished_at,details) VALUES($1,$2,'hikvision_isapi','critical',$3,$3,$4) RETURNING *",[d.id,recording?'automatic_recordings':'automatic_isapi',at,details])).rows[0];
   const client=await pool.connect();try{await client.query('BEGIN');await evaluateAutomaticIncidents(client,row);await client.query('COMMIT');}finally{client.release();}return row;
  };
  await t.test('two observations open one scoped alert; summary identifies branch and IP',async()=>{
   await observe(sixtyFive);await observe(sixtyFive);await observe(eight,{signal:'no_video'});assert.equal((await service.overview()).summary.active_incidents,0);
   await observe(eight,{signal:'no_video'});const list=await service.list({status:'active'});assert.equal(list.total,1);assert.equal(list.incidents[0].ip_address,'203.0.113.8');assert.equal(list.incidents[0].tracking_state,'new');assert.equal(list.incidents[0].channel_number,4);
   const s=(await service.overview()).summary;assert.equal(s.branches_affected,1);assert.equal(s.cameras_no_signal,1);assert.equal(s.dvrs_offline,0);
  });
  let incident;
  await t.test('repeated checks and replay keep one persistent incident and no duplicate notification',async()=>{
   await observe(eight,{signal:'no_video'});incident=(await service.list({status:'active'})).incidents[0];assert.equal(incident.tracking_state,'persistent');assert.equal((await service.list({status:'active'})).total,1);
   assert.equal((await pool.query("SELECT count(*)::int n FROM notifications WHERE event_type='opened'")).rows[0].n,1);
   const check=(await pool.query('SELECT * FROM checks ORDER BY id DESC LIMIT 1')).rows[0],client=await pool.connect();try{await client.query('BEGIN');await evaluateAutomaticIncidents(client,check);await client.query('COMMIT');}finally{client.release();}
   assert.equal((await pool.query("SELECT count(*)::int n FROM notifications WHERE event_type='opened'")).rows[0].n,1);
  });
  await t.test('acknowledgment is audited; only two successful automatic observations recover',async()=>{
   await service.setState(incident.id,{status:'acknowledged',note:'Revisión simulada'});assert.equal((await service.get(incident.id)).incident.tracking_state,'acknowledged');
   await observe(eight);assert.equal((await service.overview()).summary.active_incidents,1);await observe(eight);
   const recovered=(await service.get(incident.id)).incident;assert.equal(recovered.tracking_state,'recovered');assert.ok(recovered.resolved_at);assert.ok(Number(recovered.duration_seconds)>=0);assert.equal((await service.overview()).summary.active_incidents,0);
   assert.ok((await service.history(incident.id)).events.some(e=>e.event_type==='recovered'));assert.equal((await pool.query("SELECT count(*)::int n FROM notifications WHERE event_type='recovered'")).rows[0].n,1);
  });
  await t.test('connection and HDD outrank signal, independent of branch; duration/history survive',async()=>{
   await observe(sixtyFive,{offline:true});await observe(sixtyFive,{offline:true});
   await observe(eight,{disk:'error',signal:'no_video'});await observe(eight,{disk:'error',signal:'no_video'});
   const rows=(await service.list({status:'active'})).incidents;assert.deepEqual(rows.map(i=>i.problem_type),['connection','hdd','signal']);assert.equal(rows[0].branch_number,65);
   const s=(await service.overview()).summary;assert.equal(s.branches_affected,2);assert.equal(s.dvrs_offline,1);assert.equal(s.hdd_errors,1);assert.equal(s.cameras_no_signal,1);
  });
  await t.test('recording absence in motion policy is not an incident; confirmed continuous gap is',async()=>{
   await observe(eight,{recording:true,motion:true});await observe(eight,{recording:true,motion:true});assert.equal((await service.overview()).summary.recording_problems,0);
   await observe(eight,{recording:true});await observe(eight,{recording:true});assert.equal((await service.overview()).summary.recording_problems,1);
  });
  await t.test('intermittent HDD log evidence opens once despite status=ok and resolves only after a correlated recovery plus two healthy reads',async()=>{
   const d=await make(26),failure={code:'read_write_error',state:'failure',event_at:'2026-11-10T17:10:00.000Z',disk_id:'1',channel_id:null,fingerprint:'a'.repeat(64)};
   await observe(d,{disk:'normal',hddEvents:[failure]});
   let listed=(await service.list({status:'active'})).incidents.find(i=>String(i.device_id)===String(d.id));assert.ok(listed);assert.equal(listed.problem_type,'hdd');assert.match(listed.title,/lectura\/escritura/);
   const incidentId=listed.id;
   await observe(d,{disk:'normal',hddEvents:[failure]});
   assert.equal((await pool.query("SELECT count(*)::int n FROM dvr_hdd_event_evidence WHERE device_id=$1 AND transition='failure'",[d.id])).rows[0].n,1);
   assert.equal((await pool.query("SELECT count(*)::int n FROM notifications WHERE incident_id=$1 AND event_type='opened'",[incidentId])).rows[0].n,1);
   await observe(d,{disk:'normal'});assert.equal((await service.get(incidentId)).incident.tracking_state,'new');
   const recovery={...failure,state:'recovery',event_at:'2026-11-10T17:12:00.000Z',fingerprint:'b'.repeat(64)};
   await observe(d,{disk:'normal',hddEvents:[recovery]});assert.equal((await service.get(incidentId)).incident.tracking_state,'new');
   assert.equal((await pool.query("SELECT count(*)::int n FROM incident_events WHERE incident_id=$1 AND event_type='recovery_pending'",[incidentId])).rows[0].n,1);
   await observe(d,{disk:'normal'});assert.equal((await service.get(incidentId)).incident.tracking_state,'recovered');
   const evidence=(await pool.query('SELECT transition,evidence_state,incident_id FROM dvr_hdd_event_evidence WHERE device_id=$1 ORDER BY event_at',[d.id])).rows;
   assert.deepEqual(evidence.map(x=>x.evidence_state),['recovered','recovered']);assert.ok(evidence.every(x=>String(x.incident_id)===String(incidentId)));
   assert.equal((await pool.query("SELECT count(*)::int n FROM notifications WHERE incident_id=$1 AND event_type='recovered'",[incidentId])).rows[0].n,1);
  });
  await t.test('overview reads are repeatable and side-effect free; partial evidence is explicit',async()=>{
   await pool.query("INSERT INTO device_recording_monitoring(device_id,enabled,interval_seconds,period,mode,gap_minutes) VALUES($1,true,3600,'24h','unknown',60)",[eight.id]);
   const policy={time_basis:'protocol',time_basis_reference:null,mode:'unknown',gap_minutes:60,overrides:[]};
   await pool.query("UPDATE checks SET finished_at=now(),details=$2 WHERE id=(SELECT max(id) FROM checks WHERE device_id=$1 AND check_type='automatic_recordings')",[eight.id,{kind:'recordings',source:'automatic',category:'query_limit',target_signature:signature(eight),policy_signature:recordingPolicySignature(policy),secret:'FAKE_NOT_PUBLIC',channels:[{number:4,search_complete:false,recording_health:{state:'unverified',mode:'unknown'}}]}]);
   const before=(await pool.query('SELECT count(*)::int n FROM checks')).rows[0].n;const r=await service.overview();assert.equal(r.recording_verifications.find(x=>String(x.device_id)===String(eight.id)).state,'partial');assert.equal(JSON.stringify(r).includes('FAKE_NOT_PUBLIC'),false);
   await service.overview();assert.equal((await pool.query('SELECT count(*)::int n FROM checks')).rows[0].n,before);assert.equal(r.read_only,true);assert.equal(r.network_requests,0);
  });
 }finally{await pool?.end();await admin.query('DROP SCHEMA IF EXISTS '+schema+' CASCADE');await admin.end();}
});

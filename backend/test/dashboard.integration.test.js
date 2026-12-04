import test from 'node:test';
import assert from 'node:assert/strict';
import {randomUUID,createHash} from 'node:crypto';
import {readFile,readdir} from 'node:fs/promises';
import pg from 'pg';
import runner from '../scripts/test-replacement.cjs';
import {getDatabaseConfig} from '../src/config/env.js';
import {createDashboardService} from '../src/dashboard/service.js';
import {createIncidentService,incidentFilters} from '../src/incidents/service.js';

test('panel PostgreSQL independiente: lectura coherente, métricas, paginación, antigüedad e historial intacto',{skip:process.env.TEST_REPLACEMENT_E2E!=='1',timeout:120000},async t=>{
 const config=getDatabaseConfig();runner.assertTestDatabase(config.database);assert.equal(config.database,process.env.REPLACEMENT_TEST_DATABASE);assert.equal(config.host,'127.0.0.1');
 const admin=new pg.Pool({...config,max:1}),schema='dashboard_'+randomUUID().replaceAll('-','');let pool;
 const now=new Date('2026-10-28T12:00:00Z');let active=true;
 try{
  await admin.query('CREATE SCHEMA '+schema);pool=new pg.Pool({...config,max:5,options:'-c search_path='+schema+',pg_catalog'});
  for(const file of (await readdir(new URL('../../database/migrations/',import.meta.url))).filter(n=>/^\d+_.*\.sql$/.test(n)).sort())await pool.query(await readFile(new URL('../../database/migrations/'+file,import.meta.url),'utf8'));
  await pool.query("INSERT INTO branches(number,name) SELECT n,'SUCURSAL FICTICIA '||n FROM generate_series(1,65)n WHERE NOT EXISTS(SELECT 1 FROM branches WHERE number=n)");
  const healthy={version:1,source:'automatic',category:'normal',device:{state:'normal',authenticated:true},storage:{state:'normal',disks:[{id:1,state:'normal',free_space:0}]},channels:[1,2,3,4].map(number=>({number,state:'signal_present',record:null}))};
  async function makeDevice(number,name,enabled=true,retired=false,port=80){
   const row=(await pool.query("INSERT INTO devices(branch_id,name,device_type,manufacturer,model,ip_address,port,protocol,enabled,lifecycle_status,retired_at) SELECT id,$2,'dvr','Hikvision','SIMULADO',('203.0.113.'||$3::text)::inet,$6::int,'http',$4,$5,CASE WHEN $5='replaced' THEN now() ELSE NULL END FROM branches WHERE number=$1 RETURNING id,host(ip_address) AS ip_address",[number,name,port===80?number:100+port-8080,enabled,retired?'replaced':'active',port])).rows[0];
   if(enabled){await pool.query('UPDATE branches SET enabled=true WHERE number=$1',[number]);await pool.query('INSERT INTO device_monitoring(device_id) VALUES($1)',[row.id]);}return {...row,number};
  }
  async function save(device,details=healthy,{date='2026-10-28T11:55:00Z',type='automatic_isapi',finished=true}={}){
   const body={...details,target_signature:createHash('sha256').update(JSON.stringify([String(device.id),device.ip_address,'http',80])).digest('hex')};
   return (await pool.query('INSERT INTO checks(device_id,check_type,method,status,started_at,finished_at,details) VALUES($1,$2,\'hikvision_isapi\',$3,$4,$5,$6) RETURNING id',[device.id,type,details===healthy?'ok':'critical',date,finished?date:null,body])).rows[0].id;
  }
  const a=await makeDevice(35,'NORMAL CON INCIDENCIA HISTÓRICA'),b=await makeDevice(26,'FALLAS OBSERVADAS'),c=await makeDevice(65,'ANTIGUO'),d=await makeDevice(64,'DESHABILITADO',false),normal=await makeDevice(34,'NORMAL'),retired=await makeDevice(35,'REEMPLAZADO',false,true);
  const fault={...healthy,channels:[...healthy.channels.slice(0,3),{number:4,state:'no_video'}],storage:{state:'error',disks:[{id:1,state:'error',free_space:0}]}};
  await save(a);const root=await save(b,fault);await save(c,healthy,{date:'2026-10-25T12:00:00Z'});await save(d,{...fault,source:'manual'});await save(normal);await save(retired,fault);
  await pool.query("INSERT INTO incidents(device_id,title,severity,status) VALUES($1,'Histórica del reemplazado','warning','open'),($2,'Falla pendiente','critical','acknowledged')",[retired.id,b.id]);
  await pool.query("INSERT INTO incidents(device_id,title,severity,status,resolved_at) VALUES($1,'Resuelta anterior','warning','resolved',now())",[a.id]);
  for(let n=0;n<21;n++)await makeDevice(26,'DVR ADICIONAL '+n,false,false,8080+n);
  const service=createDashboardService(pool,{runtime:()=>({active}),now:()=>now});
  await t.test('métricas generales sin duplicar checks, incidentes ni dispositivos reemplazados',async()=>{
   const report=await service.report();assert.deepEqual(report.summary,{registered_branches:65,active_devices:26,monitored_devices:4,active_dvrs:26,monitored_dvrs:4,effective_dvrs:4,active_incidents:2,cameras_no_signal:2,hdd_failures:2});assert.equal(report.total,65);assert.equal(report.branches.length,20);assert.equal(report.branches[0].number,1);
   assert.doesNotMatch(JSON.stringify(report),/203\.0\.113|target_signature|password|ciphertext/);
  });
  await t.test('cuatro estados, filtros compuestos, sucursales sin DVR e incidencias históricas visibles',async()=>{
   assert.deepEqual((await service.report({state:'normal'})).branches.map(b=>b.number),[34]);assert.deepEqual((await service.report({state:'issues'})).branches.map(b=>b.number),[26,35]);assert.deepEqual((await service.report({state:'unverified'})).branches.map(b=>b.number),[65]);
   const filtered=await service.report({branch_number:35,incidents:'active',state:'issues'});assert.equal(filtered.total,1);assert.equal(filtered.branches[0].active_incidents,1);assert.equal(filtered.branches[0].dvr_count,1);assert.equal(filtered.summary.registered_branches,65);
   const empty=(await service.report({branch_number:1})).branches[0];assert.equal(empty.dvr_count,0);assert.equal(empty.state,'disabled');assert.equal(empty.last_checked_at,null);
   assert.equal((await service.report({limit:20,offset:60})).branches.length,5);
  });
  await t.test('paginación DVR, fechas, fuente y observaciones antiguas/deshabilitadas explícitas',async()=>{
   assert.equal((await service.devices(26,{limit:20})).devices.length,20);assert.equal((await service.devices(26,{limit:20,offset:20})).devices.length,2);
   const off=(await service.devices(64)).devices[0];assert.equal(off.state,'disabled');assert.equal(off.observed_state,'issues');assert.equal(off.source,'manual');assert.equal(off.age_seconds,300);
   const old=(await service.devices(65)).devices[0];assert.equal(old.state,'unverified');assert.equal(old.observation_reason,'stale');assert.equal(old.last_checked_at,'2026-10-25T12:00:00.000Z');assert.equal(old.cameras_no_signal,0);
   await assert.rejects(()=>service.devices(66),e=>e.status===404);
  });
  await t.test('programador pausado no se confunde con configuración habilitada',async()=>{
   active=false;const data=await service.report();assert.equal(data.summary.monitored_dvrs,4);assert.equal(data.summary.effective_dvrs,0);assert.ok(data.branches.every(b=>b.state==='disabled'));assert.equal(data.runtime.active,false);active=true;
  });
  await t.test('grabaciones no reemplazan diagnóstico; último incompleto o autenticación no conserva Normal anterior',async()=>{
   await save(normal,{kind:'recordings',source:'manual'},{date:'2026-10-28T11:59:00Z',type:'manual_recordings'});assert.equal((await service.devices(34)).devices[0].state,'normal');
   await save(normal,healthy,{date:'2026-10-28T11:59:30Z',finished:false});const incomplete=(await service.devices(34)).devices[0];assert.equal(incomplete.state,'unverified');assert.equal(incomplete.incomplete,true);assert.equal(incomplete.last_checked_at,null);
   await save(b,{...fault,category:'authentication',device:{state:'error',category:'authentication'}},{date:'2026-10-28T11:59:40Z'});const auth=(await service.devices(26)).devices.find(x=>x.id===b.id);assert.equal(auth.observed_state,'unverified');assert.equal(auth.cameras_no_signal,0);assert.equal(auth.hdd_failures,0);assert.equal(auth.active_incidents,1);
  });
  await t.test('consultar repetidamente solo lee: snapshots idénticos y filtro de incidencias por DVR exacto',async()=>{
   const tables=['branches','devices','checks','incidents','incident_events','device_monitoring','monitoring_audit','device_credentials'];
   async function snapshot(){const result={};for(const table of tables)result[table]=(await pool.query('SELECT to_jsonb(t) AS value FROM '+table+' t ORDER BY to_jsonb(t)::text')).rows;return result;}
   const before=await snapshot();for(let n=0;n<3;n++){await service.report({state:'issues'});await service.devices(26,{limit:5});}assert.deepEqual(await snapshot(),before);
   const incidentService=createIncidentService(pool),page=await incidentService.list(incidentFilters({device_id:b.id}));assert.equal(page.total,1);assert.equal(page.incidents[0].device_id,b.id);assert.equal(page.incidents[0].source_check_id,null);
  });
 }finally{await pool?.end();await admin.query('DROP SCHEMA IF EXISTS '+schema+' CASCADE');await admin.end();}
});
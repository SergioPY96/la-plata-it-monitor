import test from 'node:test';
import assert from 'node:assert/strict';
import {randomUUID,createHash} from 'node:crypto';
import {readFile} from 'node:fs/promises';
import pg from 'pg';
import {createPool} from '../src/db/pool.js';
import {getDatabaseConfig} from '../src/config/env.js';
import {createInventoryService} from '../src/inventory/service.js';
import {createDiagnosticService} from '../src/diagnostics/service.js';
import {createCredentialStore} from '../src/diagnostics/credentials.js';
import {createApp} from '../src/app.js';
import {createInventoryAdmin} from '../src/inventory/admin.js';
import {parsePayload} from '../src/adapters/recorders/hikvision/parse.js';
import {PATHS} from '../src/adapters/recorders/hikvision/transport.js';
import {DiagnosticError} from '../src/diagnostics/errors.js';

test('grabaciones con PostgreSQL temporal: modelos 26/35/65, API segura e historial independiente',{skip:process.env.TEST_DIAGNOSTICS_POSTGRES!=='1'},async t=>{
 const schema='recordings_test_'+randomUUID().replaceAll('-',''),admin=createPool();let pool,server;
 try{
  await admin.query('SELECT pg_advisory_lock(724153,53)');
  await admin.query('CREATE SCHEMA '+schema);pool=new pg.Pool({...getDatabaseConfig(),max:10,options:'-c search_path='+schema+',pg_catalog'});
  for(const file of ['001_initial_schema.sql','002_pilot_branches.sql','003_device_inventory.sql','004_channel_signal_present.sql','005_device_replacements.sql','006_manual_isapi_targets.sql'])await pool.query(await readFile(new URL('../../database/migrations/'+file,import.meta.url),'utf8'));
  const devices=(await createInventoryService(pool).seedPilots()).devices;
  const branch=(await pool.query("INSERT INTO branches(number,name) VALUES(26,'Sucursal simulada 26') RETURNING id")).rows[0];
  const dvr=(await pool.query("INSERT INTO devices(branch_id,device_type,name,manufacturer,model,ip_address,port,protocol,channel_capacity) VALUES($1,'dvr','K1 simulado','Hikvision','DS-7116HGHI-K1','172.168.126.8',80,'http',16) RETURNING id,branch_id,host(ip_address) AS ip_address",[branch.id])).rows[0];devices.push(dvr);
  await pool.query("INSERT INTO dvr_channels(device_id,branch_id,recorder_type,channel_number) SELECT $1,$2,'dvr',generate_series(1,16)",[dvr.id,branch.id]);await pool.query("UPDATE devices SET port=80,protocol='http'");
  await pool.query("UPDATE dvr_channels SET video_state=CASE WHEN channel_number=1 THEN 'no_video' ELSE 'signal_present' END,last_checked_at='2020-01-01'");
  const originalChannels=(await pool.query('SELECT * FROM dvr_channels ORDER BY id')).rows;
  const originalDevices=(await pool.query('SELECT * FROM devices ORDER BY id')).rows;
  const old=(await pool.query("INSERT INTO checks(device_id,check_type,method,status,started_at,finished_at,details) VALUES($1,'manual_isapi','hikvision_isapi','ok','2020-01-01','2020-01-01',$2) RETURNING *",[dvr.id,{source:'manual',channels:[{number:1,state:'normal',record:1}],storage:{state:'normal'}}])).rows[0];
  const store=createCredentialStore(pool,{keyProvider:async()=>Buffer.alloc(32,54)}),targets=devices.map(d=>({device_id:d.id,ip:d.ip_address,port:80,protocol:'http',allow_insecure_http:true}));
  let gate,onStart,authFailure=false;const calls=[];
  const options={targets:()=>targets,credentialStore:store,transportFactory:target=>({async get(path){calls.push({id:target.deviceId,path});assert.equal(path,PATHS.time);if(gate){onStart();await gate;}if(authFailure)throw new DiagnosticError('authentication','PRIVATE_SECRET');return {authenticated:true,body:'<Time><localTime>2026-10-26T00:05:00</localTime><timeZone>CST+03:00:00</timeZone></Time>'};},async search(body){const query=parsePayload(body).CMSearchDescription,track=Number(query.trackList?.trackID??query.trackIDList?.trackID);calls.push({id:target.deviceId,path:PATHS.search,track});if(track===301||track===1201)throw new DiagnosticError('unsupported','fixture');const missing=track===201||track===801;return {authenticated:true,body:'<CMSearchResult><searchID>'+query.searchID+'</searchID><responseStatus>'+(!missing)+'</responseStatus><responseStatusStrg>'+(missing?'NO MATCHES':'OK')+'</responseStatusStrg><numOfMatches>'+(missing?0:1)+'</numOfMatches>'+(missing?'':'<matchList><searchMatchItem><trackID>'+track+'</trackID><timeSpan><startTime>2026-10-26T02:59:00Z</startTime><endTime>2026-10-26T03:01:00Z</endTime></timeSpan><mediaSegmentDescriptor><contenType>video</contenType><playbackURI>rtsp://PRIVATE_SECRET@internal/video</playbackURI></mediaSegmentDescriptor></searchMatchItem></matchList>')+'</CMSearchResult>'};}})};
  const service=createDiagnosticService(pool,options),other=createDiagnosticService(pool,options);
  const token='r'.repeat(43),inventoryAdmin=createInventoryAdmin({tokenHash:createHash('sha256').update(token).digest('hex'),production:false});
  server=createApp({database:pool,diagnosticService:service,inventoryAdmin,allowedOrigins:['http://tauri.localhost']}).listen(0,'127.0.0.1');await new Promise(r=>server.once('listening',r));
  const base='http://127.0.0.1:'+server.address().port;
  async function request(id,path,method='GET',body){return fetch(base+'/api/devices/'+id+'/'+path,{method,headers:{Origin:'http://tauri.localhost',Authorization:'Bearer '+token,...(body?{'Content-Type':'application/json'}:{})},body:body?JSON.stringify(body):undefined});}
  await t.test('inicio no contacta equipos y credenciales quedan cifradas únicamente en esquema temporal',async()=>{
   assert.equal(calls.length,0);for(const d of devices)await service.configureCredentials(d.id,{username:'fixture',password:'SIMULATED_ONLY'});assert.equal(calls.length,0);assert.ok((await pool.query('SELECT ciphertext FROM device_credentials')).rows.every(c=>!c.ciphertext.toString().includes('SIMULATED_ONLY')));
  });
  const first=[];
  await t.test('API persiste resultados de 4/16 canales e intervalos sin cambiar señal, HDD o habilitación',async()=>{
   for(const d of devices){const response=await request(d.id,'recordings','POST',{confirm:'RUN_MANUAL_RECORDINGS'});assert.equal(response.status,200);const data=await response.json(),check=data.check;first.push(check);assert.equal(check.details.kind,'recordings');assert.equal(check.details.channels.length,d.id===dvr.id?16:4);assert.equal(check.details.channels[0].state,'found');assert.equal(check.details.channels[1].state,'not_found');assert.equal(check.details.channels[2].state,'unverified');assert.equal(check.details.channels.at(-1).track_id,d.id===dvr.id?1601:401);assert.equal(Date.parse(check.details.window.end)-Date.parse(check.details.window.start),900000);assert.doesNotMatch(JSON.stringify(data),/SIMULATED_ONLY|PRIVATE_SECRET|playbackURI|ciphertext/);}
   assert.deepEqual((await pool.query('SELECT * FROM dvr_channels ORDER BY id')).rows,originalChannels);assert.deepEqual((await pool.query('SELECT * FROM devices ORDER BY id')).rows,originalDevices);
   const rows=(await pool.query("SELECT c.channel_number,k.details FROM checks k JOIN dvr_channels c ON c.id=k.channel_id WHERE k.device_id=$1 AND k.check_type='isapi_recording' ORDER BY c.channel_number",[dvr.id])).rows;assert.equal(rows.length,16);assert.equal(rows[15].details.track_id,1601);assert.equal(rows[7].details.state,'not_found');assert.equal(rows[0].details.window.local_end,'2026-10-26T00:05:00-03:00');
  });
  await t.test('nueva consulta agrega historial; diagnóstico previo y primera búsqueda no se reescriben',async()=>{
   const before=(await pool.query('SELECT * FROM checks WHERE id=$1',[first[2].id])).rows[0];await service.runRecordings(dvr.id);assert.deepEqual((await pool.query('SELECT * FROM checks WHERE id=$1',[before.id])).rows[0],before);assert.deepEqual((await pool.query('SELECT * FROM checks WHERE id=$1',[old.id])).rows[0],old);
   const history=await (await request(dvr.id,'recording-checks?limit=1&offset=1')).json();assert.equal(history.total,2);assert.equal(history.checks.length,1);assert.equal(history.checks[0].id,first[2].id);assert.equal(history.checks[0].observation_is_current,false);
   assert.equal((await service.history(dvr.id)).total,1);assert.equal((await service.recordingHistory(dvr.id)).total,2);
  });
  await t.test('períodos largos persisten en resultado e historial por canal sin modificar señal ni HDD',async()=>{
   for(const [d,period,minutes]of [[devices[0],'24h',1440],[dvr,'7d',10080]]){
    const check=(await service.runRecordings(d.id,{period})).check;assert.equal(check.details.period,period);assert.equal(check.details.window.duration_minutes,minutes);assert.equal(check.details.channels[0].latest_verified,true);assert.ok(check.details.channels[0].last_recording_at);
    const children=(await pool.query("SELECT details FROM checks WHERE check_type='isapi_recording' AND details->>'parent_check_id'=$1",[check.id])).rows;assert.ok(children.every(c=>c.details.period===period&&c.details.window.period===period));
   }
   const neutral=createDiagnosticService(pool,{...options,transportFactory:target=>({...options.transportFactory(target),async search(body){const query=parsePayload(body).CMSearchDescription;return {body:JSON.stringify({CMSearchResult:{searchID:query.searchID,responseStatus:false,responseStatusStrg:'NO MATCHES',numOfMatches:0}})};}})});
   const check=(await neutral.runRecordings(dvr.id,{period:'7d'})).check;assert.equal(check.status,'ok');assert.equal(check.details.search_queries,112);assert.ok(check.details.channels.every(c=>c.state==='not_found'&&c.search_complete));
   const children=(await pool.query("SELECT status FROM checks WHERE check_type='isapi_recording' AND details->>'parent_check_id'=$1",[check.id])).rows;assert.ok(children.every(c=>c.status==='ok'));
   assert.deepEqual((await pool.query('SELECT * FROM dvr_channels ORDER BY id')).rows,originalChannels);assert.deepEqual((await pool.query('SELECT * FROM checks WHERE id=$1',[old.id])).rows[0],old);
  });
  await t.test('motivo técnico se guarda en resultado, canal, intentos e historial sin datos crudos',async()=>{
   const diagnostic=createDiagnosticService(pool,{...options,transportFactory:target=>({...options.transportFactory(target),async search(body){
    const query=parsePayload(body).CMSearchDescription,track=Number(query.trackList?.trackID??query.trackIDList?.trackID);
    if(track!==101)return options.transportFactory(target).search(body);
    return {http_status:200,body:'<CMSearchResult><searchID>'+query.searchID+'</searchID><responseStatus>true</responseStatus><responseStatusStrg>OK</responseStatusStrg><numOfMatches>1</numOfMatches><matchList><searchMatchItem><trackID>101</trackID><timeSpan><startTime>PRIVATE_SECRET 172.168.126.8</startTime><endTime>2026-10-26T03:00:00Z</endTime></timeSpan><mediaSegmentDescriptor><contentType>video</contentType><playbackURI>rtsp://admin:PRIVATE_SECRET@172.168.126.8/file</playbackURI></mediaSegmentDescriptor></searchMatchItem></matchList></CMSearchResult>'};
   }})});
   const check=(await diagnostic.runRecordings(dvr.id,{period:'24h'})).check;assert.equal(check.details.channels[0].state,'unverified');assert.equal(check.details.channels[0].technical.reason,'date_format_invalid');assert.equal(check.details.channels[0].technical.issues[0].field,'start_time');
   const endpoints=check.details.attempts.filter(a=>a.channel_number===1);assert.ok(endpoints.every(a=>a.technical.http_status===200&&a.technical.format==='xml'));
   const child=(await pool.query("SELECT details FROM checks WHERE check_type='isapi_recording' AND details->>'parent_check_id'=$1 AND details->>'number'='1'",[check.id])).rows[0];assert.equal(child.details.technical.reason,'date_format_invalid');
   const history=await service.recordingHistory(dvr.id);assert.equal(history.checks.find(c=>c.id===check.id).details.channels[0].technical.reason,'date_format_invalid');assert.doesNotMatch(JSON.stringify(check),/PRIVATE_SECRET|172\.168|playbackURI/);
   assert.deepEqual((await pool.query('SELECT * FROM dvr_channels ORDER BY id')).rows,originalChannels);assert.deepEqual((await pool.query('SELECT * FROM checks WHERE id=$1',[old.id])).rows[0],old);
  });
  await t.test('293 resultados persisten con última confirmada y cobertura parcial sin reescribir historial',async()=>{
   const positions=[];
   const paginated=createDiagnosticService(pool,{...options,transportFactory:target=>({...options.transportFactory(target),async search(body){
    const q=parsePayload(body).CMSearchDescription,track=Number(q.trackList?.trackID??q.trackIDList?.trackID),position=Number(q.searchResultPosition??q.searchResultPostion);
    if(track!==101)return options.transportFactory(target).search(body);
    positions.push(position);
    const records=Array.from({length:Math.min(40,293-position)},(_,i)=>({trackID:track,timeSpan:{startTime:new Date(Date.parse('2026-10-26T02:50:00Z')+(position+i)*1000).toISOString(),endTime:new Date(Date.parse('2026-10-26T02:50:01Z')+(position+i)*1000).toISOString()},mediaSegmentDescriptor:{contentType:'video'}}));
    return {body:JSON.stringify({CMSearchResult:{searchID:q.searchID,responseStatus:true,responseStatusStrg:position+records.length<293?'MORE':'OK',numOfMatches:293,searchResultPosition:position,matchList:{searchMatchItem:records}}})};
   }})});
   const check=(await paginated.runRecordings(dvr.id,{period:'24h'})).check,channel=check.details.channels[0];
   assert.deepEqual(positions,[0,40,80,120,160,200,240,280]);assert.equal(channel.latest_verified,true);assert.equal(channel.search_complete,false);assert.equal(channel.coverage_status,'latest_confirmed');assert.equal(channel.pending_intervals.length,3);assert.equal(channel.last_recording_at,'2026-10-26T02:54:52.000Z');
   const child=(await pool.query("SELECT details FROM checks WHERE check_type='isapi_recording' AND details->>'parent_check_id'=$1 AND details->>'number'='1'",[check.id])).rows[0];assert.equal(child.details.latest_verified,true);assert.equal(child.details.intervals[0].pages,8);
   const endpoints=(await pool.query("SELECT details FROM checks WHERE check_type='isapi_endpoint' AND details->>'parent_check_id'=$1 AND details->>'channel_number'='1' ORDER BY (details->>'position')::int",[check.id])).rows;assert.equal(endpoints.length,8);assert.equal(endpoints[0].details.technical.declared_count,293);assert.equal(endpoints[0].details.technical.received_count,40);assert.equal(endpoints[0].details.technical.reason,'ok');
   assert.equal((await paginated.recordingHistory(dvr.id)).checks.find(c=>c.id===check.id).details.channels[0].latest_verified,true);
   assert.deepEqual((await pool.query('SELECT * FROM checks WHERE id=$1',[old.id])).rows[0],old);assert.deepEqual((await pool.query('SELECT * FROM dvr_channels ORDER BY id')).rows,originalChannels);
  });
  await t.test('subdivisión de intervalo denso conserva pendientes e historial de padres e hijos',async()=>{
   const dense=createDiagnosticService(pool,{...options,transportFactory:target=>({...options.transportFactory(target),async search(body){
    const q=parsePayload(body).CMSearchDescription,track=Number(q.trackList?.trackID??q.trackIDList?.trackID);
    if(track!==101)return options.transportFactory(target).search(body);
    const span=q.timeSpanList.timeSpan,position=Number(q.searchResultPosition??q.searchResultPostion),end=Date.parse('2026-10-26T03:05:00Z');
    const all=Array.from({length:1000},(_,i)=>end-(i+1)*21000).filter(ms=>ms<Date.parse(span.endTime)&&ms+1000>Date.parse(span.startTime));
    const slice=all.slice(position,position+40).map(ms=>({trackID:track,timeSpan:{startTime:new Date(ms).toISOString(),endTime:new Date(ms+1000).toISOString()},mediaSegmentDescriptor:{contentType:'video'}}));
    return {body:JSON.stringify({CMSearchResult:{searchID:q.searchID,responseStatus:true,responseStatusStrg:position+slice.length<all.length?'MORE':'OK',numOfMatches:all.length,searchResultPosition:position,matchList:{searchMatchItem:slice}}})};
   }})});
   const check=(await dense.runRecordings(dvr.id,{period:'24h'})).check,c=check.details.channels[0];assert.equal(c.state,'found');assert.equal(c.latest_verified,true);assert.equal(c.search_complete,false);assert.ok(c.intervals.some(i=>i.superseded));assert.ok(c.pending_intervals.length);assert.ok(c.search_queries<=16);
   const child=(await pool.query("SELECT details FROM checks WHERE check_type='isapi_recording' AND details->>'parent_check_id'=$1 AND details->>'number'='1'",[check.id])).rows[0];assert.deepEqual(child.details.pending_intervals,c.pending_intervals);assert.equal(child.details.coverage_status,'latest_confirmed');
   const historical=(await dense.recordingHistory(dvr.id)).checks.find(v=>v.id===check.id);assert.equal(historical.observation_is_current,false);assert.deepEqual(historical.details.channels[0].intervals,c.intervals);
   assert.deepEqual((await pool.query('SELECT * FROM checks WHERE id=$1',[old.id])).rows[0],old);assert.deepEqual((await pool.query('SELECT * FROM dvr_channels ORDER BY id')).rows,originalChannels);assert.deepEqual((await pool.query('SELECT * FROM devices ORDER BY id')).rows,originalDevices);
  });
  await t.test('bloqueo compartido con diagnóstico y credenciales impide operaciones duplicadas',async()=>{
   let release,start;gate=new Promise(r=>release=r);const started=new Promise(r=>start=r);onStart=start;const running=service.runRecordings(dvr.id);await started;
   try{await assert.rejects(()=>other.runRecordings(dvr.id),e=>e.status===409);await assert.rejects(()=>other.run(dvr.id),e=>e.status===409);await assert.rejects(()=>other.configureCredentials(dvr.id,{username:'fixture',password:'not-saved'}),e=>e.status===409);}finally{gate=null;release();await running;}
  });
  await t.test('autenticación fallida se conserva como Sin verificar, nunca como ausencia',async()=>{
   authFailure=true;const result=(await service.runRecordings(dvr.id)).check;authFailure=false;assert.equal(result.details.category,'authentication');assert.equal(result.status,'error');assert.ok(result.details.channels.every(c=>c.state==='unverified'));assert.equal(result.details.window,null);assert.doesNotMatch(JSON.stringify(result),/PRIVATE_SECRET/);
  });
  await t.test('destino no autorizado no ejecuta búsquedas; cambio de destino en curso no aplica resultados',async()=>{
   const denied=createDiagnosticService(pool,{...options,targets:()=>[]}),before=calls.length;await assert.rejects(()=>denied.runRecordings(dvr.id),e=>e.status===403);assert.equal(calls.length,before);
   let release,start;gate=new Promise(r=>release=r);const started=new Promise(r=>start=r);onStart=start;const running=service.runRecordings(dvr.id);await started;await pool.query('UPDATE devices SET port=8081 WHERE id=$1',[dvr.id]);gate=null;release();const check=(await running).check;assert.equal(check.details.category,'configuration_changed');assert.ok(check.details.channels.every(c=>c.state==='unverified'));assert.equal((await pool.query("SELECT count(*)::int n FROM checks WHERE check_type='isapi_recording' AND details->>'parent_check_id'=$1",[check.id])).rows[0].n,0);await pool.query('UPDATE devices SET port=80 WHERE id=$1',[dvr.id]);
  });
  assert.deepEqual((await pool.query('SELECT * FROM dvr_channels ORDER BY id')).rows,originalChannels);assert.ok((await pool.query('SELECT enabled FROM branches')).rows.every(b=>!b.enabled));assert.equal((await pool.query('SELECT count(*)::int n FROM incidents')).rows[0].n,0);assert.ok(calls.every(c=>[PATHS.time,PATHS.search].includes(c.path)));
 }finally{if(server)await new Promise(r=>server.close(r));if(pool)await pool.end();await admin.query('DROP SCHEMA IF EXISTS '+schema+' CASCADE');await admin.query('SELECT pg_advisory_unlock(724153,53)');await admin.end();}
});
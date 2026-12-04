import test from 'node:test';
import assert from 'node:assert/strict';
import {randomUUID} from 'node:crypto';
import {readFile} from 'node:fs/promises';
import http from 'node:http';
import pg from 'pg';
import {createPool} from '../src/db/pool.js';
import {getDatabaseConfig} from '../src/config/env.js';
import {createDiscoveryService} from '../src/inventory/discovery.js';
import {createCredentialStore} from '../src/diagnostics/credentials.js';
import {createIsapiTransport,PATHS,STREAMING_CHANNELS_PATH} from '../src/adapters/recorders/hikvision/transport.js';

test('isolated PostgreSQL: Digest + Streaming registers four cameras, optional HDD timeout and idempotent confirmation',{skip:process.env.TEST_DIAGNOSTICS_POSTGRES!=='1'},async()=>{
 const schema='streaming_test_'+randomUUID().replaceAll('-',''),admin=createPool();let pool,server;
 try{
  await admin.query('CREATE SCHEMA '+schema);pool=new pg.Pool({...getDatabaseConfig(),max:5,options:'-c search_path='+schema+',pg_catalog'});
  for(const file of ['001_initial_schema.sql','002_pilot_branches.sql','003_device_inventory.sql','004_channel_signal_present.sql','005_device_replacements.sql','006_manual_isapi_targets.sql'])await pool.query(await readFile(new URL('../../database/migrations/'+file,import.meta.url),'utf8'));
  await pool.query("INSERT INTO branches(number,name) VALUES(38,'Sucursal simulada 38')");
  const calls=[];
  server=http.createServer((req,res)=>{
   calls.push(req.url);
   if(!req.headers.authorization){res.writeHead(401,{'WWW-Authenticate':'Digest realm="simulated", nonce="nonce", qop="auth"'});res.end();return;}
   if(req.url===PATHS.info){res.end('<DeviceInfo><model>DS-7104HGHI-F1</model><firmwareVersion>V3.4.88</firmwareVersion></DeviceInfo>');return;}
   if(req.url===STREAMING_CHANNELS_PATH){res.end('<StreamingChannelList>'+Array.from({length:4},(_,i)=>[1,2].map(s=>'<StreamingChannel><id>'+((i+1)*100+s)+'</id><Video><videoInputChannelID>'+(i+1)+'</videoInputChannelID></Video></StreamingChannel>').join('')).join('')+'</StreamingChannelList>');return;}
   if(req.url===PATHS.storage)return;
   res.writeHead(404);res.end();
  });await new Promise(r=>server.listen(0,'127.0.0.1',r));
  const key=Buffer.alloc(32,38),store=createCredentialStore(pool,{keyProvider:async()=>key});
  // Exercise real Digest/HTTP with scheduling margin on emulated Linux. The
  // production discovery budget remains 2400ms; the hung optional HDD endpoint
  // must still time out and must not prevent registration.
  const service=createDiscoveryService(pool,{targets:()=>[{branch_number:38,ip:'172.168.138.8',port:80,protocol:'http',allow_insecure_http:true}],keyProvider:async()=>key,credentialStore:store,transportFactory:(target,credentials,options)=>{assert.equal(options.logicalTimeoutMs,2400);assert.equal(target.ip,'172.168.138.8');return createIsapiTransport({...target,ip:'127.0.0.1',port:server.address().port},credentials,{...options,logicalTimeoutMs:1000});}});
  const actor='3'.repeat(64),input=()=>({branch_number:38,ip_address:'172.168.138.8',port:80,protocol:'http',confirm:'DETECT_DEVICE',credentials:{username:'fixture',password:'SIMULATED_ONLY'}});
  const preview=await service.detect(input(),actor);assert.equal(preview.detected.channel_count,4);assert.equal(preview.detected.channels_method,'streaming_channels');assert.equal(preview.detected.storage.state,'unverified');assert.equal(preview.detected.storage.category,'timeout');assert.equal(preview.detected.attempts.find(a=>a.path===PATHS.legacyChannels).http_status,404);
  const body={name:'DVR 38 simulado',confirm:'REGISTER_DETECTED_DVR'},saved=await service.confirm(preview.preview_id,body,actor),again=await service.confirm(preview.preview_id,body,actor);assert.equal(saved.device.id,again.device.id);
  const rows=(await pool.query('SELECT * FROM dvr_channels WHERE device_id=$1 ORDER BY channel_number',[saved.device.id])).rows;assert.deepEqual(rows.map(r=>r.channel_number),[1,2,3,4]);assert.ok(rows.every(r=>r.video_state==='unverified'&&r.camera_device_id===null&&r.last_checked_at===null));
  assert.equal(saved.device.enabled,false);assert.equal((await pool.query('SELECT count(*)::int n FROM devices')).rows[0].n,1);assert.equal((await pool.query('SELECT count(*)::int n FROM checks')).rows[0].n,1);
  const credential=(await pool.query('SELECT ciphertext FROM device_credentials')).rows[0];assert.ok(!credential.ciphertext.toString().includes('SIMULATED_ONLY'));assert.doesNotMatch(JSON.stringify({preview,saved}),/SIMULATED_ONLY|ciphertext/);
  const duplicate=await service.detect(input(),actor);await assert.rejects(()=>service.confirm(duplicate.preview_id,body,actor),e=>e.code==='23505');assert.equal((await pool.query('SELECT count(*)::int n FROM devices')).rows[0].n,1);assert.ok(calls.every(p=>[PATHS.info,PATHS.channels,PATHS.legacyChannels,STREAMING_CHANNELS_PATH,PATHS.storage].includes(p)));
 }finally{if(server){server.closeAllConnections();await new Promise(r=>server.close(r));}if(pool)await pool.end();await admin.query('DROP SCHEMA IF EXISTS '+schema+' CASCADE');await admin.end();}
});

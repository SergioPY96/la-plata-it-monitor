import test from 'node:test';import assert from 'node:assert/strict';import {createHash} from 'node:crypto';
import {observedDevice} from '../src/dashboard/service.js';
const now=new Date('2026-11-12T12:00:00Z'),base={device_id:'7',number:7,device_type:'dvr',ip_address:'203.0.113.7',port:80,protocol:'http',manufacturer:'Hikvision',branch_enabled:true,device_enabled:true,schedule_configured:true,interval_seconds:300,check_id:'10',connection_check_id:'10',finished_at:'2026-11-12T11:59:00Z',source:'automatic',target_signature:createHash('sha256').update(JSON.stringify(['7','203.0.113.7','http',80])).digest('hex'),device_state:'no_connection',device_category:'timeout',category:'timeout',channel_count:0,active_incidents:1,connection_incidents:1,connection_failures:2};
test('one failed automatic observation is pending; only the existing confirmed rule can declare DVR offline',()=>{
 const view=r=>observedDevice({...base,...r},now,{active:true}).connection;
 assert.equal(view({connection_failures:1,connection_incidents:0}).state,'pending');assert.equal(view({}).label,'DVR fuera de línea');assert.equal(view({}).cause,'undetermined');assert.equal(view({}).confirmed,true);
 for(const changed of [{source:'manual'},{connection_check_id:'9'},{connection_incidents:0},{connection_failures:1}])assert.notEqual(view(changed).state,'offline');
});
test('authentication, TLS, stale, changed target and disabled monitoring cannot masquerade as confirmed offline',()=>{
 for(const category of ['authentication','tls','configuration','interrupted'])assert.notEqual(observedDevice({...base,category,device_category:category},now,{active:true}).connection.state,'offline');
 for(const changed of [{finished_at:'2026-11-11T12:00:00Z'},{ip_address:'203.0.113.8'},{device_enabled:false}])assert.equal(observedDevice({...base,...changed},now,{active:true}).connection.state,'unverified');
 assert.equal(observedDevice(base,now,{active:false}).connection.state,'unverified');assert.equal(observedDevice({...base,device_type:'computer',check_kind:'connectivity'},now,{active:true}).connection,null);
});
test('first successful observation keeps recovery pending; resolved incident permits online without attributing a cause',()=>{
 const good={...base,device_state:'normal',device_category:'normal',category:'normal',authenticated:true};
 assert.equal(observedDevice(good,now,{active:true}).connection.state,'recovering');assert.equal(observedDevice({...good,connection_incidents:0},now,{active:true}).connection.state,'online');
});

import test from 'node:test';
import assert from 'node:assert/strict';
import {createHash} from 'node:crypto';
import {recordingVerification} from '../src/incidents/overview.js';
import {recordingPolicySignature} from '../src/diagnostics/recording-health.js';
import {targetIdentity} from '../src/diagnostics/targets.js';
import {incidentFilters,incidentStateInput} from '../src/incidents/service.js';
import {createApp} from '../src/app.js';
import {createInventoryAdmin} from '../src/inventory/admin.js';
const at=new Date('2026-11-09T15:00:00Z');
function row(){
 const r={device_id:'1',device_name:'DVR de prueba',branch_number:8,ip_address:'203.0.113.8',port:443,protocol:'https',enabled:true,interval_seconds:3600,mode:'motion',gap_minutes:60,time_basis:'protocol',time_basis_reference:null,overrides:[],check_id:'42',finished_at:at};
 const policy={time_basis:'protocol',time_basis_reference:null,mode:'motion',gap_minutes:60,overrides:[]};
 r.details={category:'normal',target_signature:createHash('sha256').update(targetIdentity({deviceId:'1',ip:r.ip_address,port:443,protocol:'https'})).digest('hex'),policy_signature:recordingPolicySignature(policy),channels:[{number:1,state:'not_found',search_complete:true,recording_health:{state:'no_recording_found',mode:'motion',absence_is_failure:false}}]};
 return r;
}
test('motion/unknown absence remains evidence, not a confirmed recording fault',()=>{const r=row(),v=recordingVerification(r,at);assert.equal(v.state,'verified');assert.equal(v.channels[0].absence_is_failure,false);assert.equal(v.channels[0].state,'no_recording_found');});
test('partial searches and nonverifiable categories are explicit',()=>{for(const category of ['query_limit','authentication','tls','invalid_response','unsupported']){const r=row();r.details.category=category;const v=recordingVerification(r,at);assert.equal(v.state,category==='query_limit'?'partial':'unverified');assert.equal(v.channels[0].absence_is_failure,false);}});
test('stale, future, incomplete, disabled and changed configuration never claim current verification',()=>{for(const [change,state]of [[r=>r.finished_at=new Date(at-8000000),'stale'],[r=>r.finished_at=new Date(+at+1000),'stale'],[r=>r.finished_at=null,'incomplete'],[r=>r.enabled=false,'disabled'],[r=>r.port=8443,'configuration_changed'],[r=>r.mode='continuous','configuration_changed']]){const r=row();change(r);assert.equal(recordingVerification(r,at).state,state);}const r=row();r.details.channels=[];assert.equal(recordingVerification(r,at).state,'unverified');});
test('per-channel policy signature is independent of JSONB property order',()=>{const r=row();r.overrides=[{mode:'continuous',gap_minutes:30,number:1}];r.details.policy_signature=recordingPolicySignature({time_basis:'protocol',time_basis_reference:null,mode:'motion',gap_minutes:60,overrides:[{number:1,mode:'continuous',gap_minutes:30}]});assert.equal(recordingVerification(r,at).configuration_matches,true);});
test('safe response omits arbitrary raw data and enforces a channel bound',()=>{const r=row();r.details.secret='FAKE_DO_NOT_RETURN';r.details.channels=Array.from({length:1100},(_,i)=>({...r.details.channels[0],number:i+1,password:'FAKE'}));const v=recordingVerification(r,at);assert.equal(v.channels.length,1024);assert.equal(JSON.stringify(v).includes('FAKE'),false);});
test('active is a read filter, never a writable incident state',()=>{assert.equal(incidentFilters({status:'active'}).status,'active');assert.throws(()=>incidentStateInput({confirm:'UPDATE_INCIDENT_STATE',status:'active'}));});
test('overview API preserves auth and CORS, rejects arbitrary filters, and only reads',async()=>{
 const token='a'.repeat(43);let reads=0;
 const server=createApp({database:{},allowedOrigins:['http://tauri.localhost'],inventoryAdmin:createInventoryAdmin({tokenHash:createHash('sha256').update(token).digest('hex'),production:false}),incidentService:{overview:async()=>{reads++;return {summary:{active_incidents:1},read_only:true};}}}).listen(0,'127.0.0.1');await new Promise(r=>server.once('listening',r));
 const call=(query='',auth=token,origin='http://tauri.localhost')=>fetch('http://127.0.0.1:'+server.address().port+'/api/incidents/overview'+query,{headers:{Origin:origin,...(auth?{Authorization:'Bearer '+auth}:{})}});
 try{assert.equal((await call('','')).status,401);assert.equal((await call('',token,'https://evil.example')).status,403);assert.equal((await call('?ip=203.0.113.8')).status,400);assert.equal(reads,0);const response=await call();assert.equal(response.status,200);assert.equal((await response.json()).read_only,true);assert.equal(reads,1);}finally{await new Promise(r=>server.close(r));}
});

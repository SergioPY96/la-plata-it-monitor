// Development fixtures only. No transport, SQL, credentials, .env or production APIs.
// Run from project root: node deployment/linux/recording-interruption-dev-20261128/replay.mjs
import assert from 'node:assert/strict';
import {performance} from 'node:perf_hooks';
import {recordingFrame} from '../../../backend/test/fixtures/recording-interruption.js';
import {createRecordingInterruptionShadow} from '../../../backend/src/monitoring/recording-interruption-shadow.js';

function replay(name,frames){
 let time=Date.parse(frames[0].finishedAt);
 const shadow=createRecordingInterruptionShadow({enabled:true,deviceIds:[...new Set(frames.map(f=>f.deviceId))],authorize:f=>f.fixture===true,expiresAt:time+86400000,now:()=>time});
 const observations=frames.map(f=>{time=Date.parse(f.finishedAt);const x=shadow.observe(f);assert.equal(x.accepted,true);return {checkId:f.checkId,state:x.assessment.state,reason:x.assessment.reason,transition:x.transition?.type??null,open:x.state.open};});
 const log=shadow.export();shadow.revoke();assert.equal(shadow.status().channels,0);
 return {name,observations,retained:log.records.length,incidentWrites:log.incidentWrites,networkRequests:log.networkRequests};
}
const f=recordingFrame,positive=o=>f({...o,segments:[[-600,-10]]});
const healthy=replay('65: fictional motion schedule; recent clips, then no known activity',[
 positive({id:1,hour:13,mode:'motion'}),positive({id:2,hour:14,mode:'motion'}),f({id:3,hour:15,mode:'motion'})]);
assert.deepEqual(healthy.observations.map(x=>x.state),['recording_confirmed','recording_confirmed','unverified']);
const continuous=replay('65: hypothetical continuous schedule, interruption and recovery',[
 f({id:1,hour:13}),f({id:2,hour:14}),positive({id:3,hour:15}),positive({id:4,hour:16})]);
assert.deepEqual(continuous.observations.map(x=>x.transition),[null,'would_open',null,'would_resolve']);
const timeout=replay('08: simulated timeout; no interruption inferred',[
 f({deviceId:'91008',id:1,hour:13,error:'timeout'}),f({deviceId:'91008',id:2,hour:14,error:'timeout'})]);
assert.ok(timeout.observations.every(x=>x.state==='unverified'&&!x.open));
const badProfile=positive({deviceId:'91009',id:1,hour:13});badProfile.evidence.timeProfileId='unapproved-profile';
const profile=replay('09: profile mismatch then fictitious independently validated local profile',[
 badProfile,positive({deviceId:'91009',id:2,hour:14})]);
assert.equal(profile.observations[0].state,'unverified');assert.equal(profile.observations[1].state,'recording_confirmed');
const eventFrames=[];
for(const [id,hour] of [[1,13],[2,14],[3,15],[4,16]]){
 const x=id<3?f({id,hour,mode:'event'}):positive({id,hour,mode:'event'}),end=Date.parse(x.finishedAt);
 x.evidence.triggers=[{id:'fixture-'+id,verified:true,linkVerified:true,channelId:x.channelId,mode:'event',expectedStart:new Date(end-420000).toISOString(),expectedEnd:new Date(end-300000).toISOString()}];eventFrames.push(x);
}
const events=replay('Fictitious linked events: two misses, two new covered obligations',eventFrames);
assert.deepEqual(events.observations.map(x=>x.transition),[null,'would_open',null,'would_resolve']);

let time=Date.parse(f().finishedAt);const devices=Array.from({length:65},(_,i)=>String(92000+i));
const shadow=createRecordingInterruptionShadow({enabled:true,deviceIds:devices,authorize:x=>x.fixture===true,expiresAt:time+86400000,now:()=>time});
const started=performance.now(),heapBefore=process.memoryUsage().heapUsed;
let observations=0,opens=0,recoveries=0;const uniqueTransitions=new Set();
for(let epoch=0;epoch<4;epoch++){
 time=Date.parse(f({hour:13+epoch}).finishedAt);
 for(let device=0;device<65;device++)for(let channel=1;channel<=(device<44?5:4);channel++){
  const args={deviceId:devices[device],channelId:String(channel),id:epoch+1,hour:13+epoch};
  const result=shadow.observe(epoch<2?f(args):positive(args));assert.equal(result.accepted,true);observations++;
  if(result.transition){const key=result.transition.identity+':'+result.transition.type;assert.ok(!uniqueTransitions.has(key));uniqueTransitions.add(key);if(result.transition.type==='would_open')opens++;else recoveries++;}
 }
}
const bounded=shadow.status(),exported=shadow.export();
assert.equal(observations,1216);assert.equal(opens,304);assert.equal(recoveries,304);assert.equal(bounded.channels,304);assert.equal(bounded.records,256);assert.ok(bounded.bytes<=1048576);
time+=86400000;assert.equal(shadow.status().enabled,false);assert.equal(shadow.status().channels,0);assert.equal(shadow.export().records.length,0);
const dimensioning={synthetic:true,dvr:65,channels:304,virtualCycles:4,observations,opens,recoveries,duplicates:0,retainedRecords:bounded.records,retainedRecordBytes:bounded.bytes,stateChannels:bounded.channels,incidentWrites:exported.incidentWrites,networkRequests:exported.networkRequests,elapsedMs:Math.round((performance.now()-started)*100)/100,heapDeltaBytes:process.memoryUsage().heapUsed-heapBefore,expiredAndCleared:true};
console.log(JSON.stringify({schema:'recording-interruption-shadow-replay-v1',simulationsOnly:true,node:process.version,cases:[healthy,continuous,timeout,profile,events],dimensioning,limitations:['Fictitious schedules and authoritative segment semantics; not verified on real DVRs.','CPU/RAM figures describe a local pure-function replay, not native Ubuntu or ISAPI capacity.','No production integration or real-pilot activation is implemented.']},null,2));

import test from 'node:test';import assert from 'node:assert/strict';
import {parseClock,clockLevel,clockTransition,observeClock,clockView,clockTargetSignature,assessClock,CLOCK_POLICY} from '../src/diagnostics/clock.js';
import {DiagnosticError} from '../src/diagnostics/errors.js';
const instant='2026-11-09T20:00:00Z',ms=Date.parse(instant),signature='fixture',observation=seconds=>({state:'verified',difference_seconds:seconds,observed_level:clockLevel(seconds),dvr_time:new Date(ms+seconds*1000).toISOString(),server_time:instant});
const advance=(state,seconds,minute)=>clockTransition(state,observation(seconds),new Date(ms+minute*60000).toISOString(),signature);
test('thresholds are strict, symmetric and use seconds rather than timezone offsets',()=>{for(const [s,l]of [[0,'normal'],[30,'normal'],[-31,'normal'],[120,'normal'],[-121,'normal'],[3599.999,'normal'],[3600,'normal'],[-3600,'normal'],[3600.001,'critical'],[-3600.001,'critical']])assert.equal(clockLevel(s),l);assert.equal(parseClock({Time:{localTime:'2026-11-09T17:00:00-03:00',timeZone:'CST+3:00:00'}},ms).difference_seconds,0);assert.equal(parseClock({Time:{localTime:'2026-11-09T17:00:00',timeZone:'CST+3:00:00'}},ms).difference_seconds,0);assert.equal(parseClock({Time:{localTime:instant,timeType:'UTC'}},ms).difference_seconds,0);assert.equal(parseClock({Time:{localTime:'2026-11-09T17:00:00',timeZone:'UNKNOWN'}},ms).zone_state,'unverifiable');assert.throws(()=>parseClock({Time:{localTime:'2026-11-31T17:00:00Z'}},ms));});
test('two critical readings and two allowed readings recover without warning severity',()=>{let s=advance({},4000,0);assert.equal(s.confirmed_level,'normal');s=advance(s,4000,15);assert.equal(s.confirmed_level,'critical');s=advance(s,3600,30);assert.equal(s.confirmed_level,'critical');s=advance(s,-3600,45);assert.equal(s.confirmed_level,'normal');assert.equal(s.normal_streak,2);});

test('unknown observations and missed periods break confirmation without resolving active incidents',()=>{let s=advance({},4000,0);s=clockTransition(s,{state:'unverifiable'},new Date(ms+15*60000).toISOString(),signature);s=advance(s,4000,30);assert.equal(s.confirmed_level,'normal');s=advance(s,4000,45);assert.equal(s.confirmed_level,'critical');const previous=s.confirmed_observation;s=clockTransition(s,{state:'unverifiable'},new Date(ms+60*60000).toISOString(),signature);assert.equal(s.confirmed_level,'critical');assert.deepEqual(s.confirmed_observation,previous);s=advance(s,0,75);assert.equal(s.confirmed_level,'critical');assert.equal(advance(advance({},60,0),60,30).confirmed_level,'normal');assert.equal(clockTransition(advance({},60,0),observation(60),new Date(ms+900000).toISOString(),'different_target').confirmed_level,'normal');});
test('unsynchronized or old server reference causes no DVR request',async()=>{for(const ref of [{synchronized:false,checked_at:instant},{synchronized:true,checked_at:new Date(ms-61000).toISOString()}]){let calls=0;const r=await observeClock({now:()=>ms,reference:async()=>ref,getTime:async()=>{calls++}});assert.equal(calls,0);assert.equal(r.state,'unverifiable');}});
test('midpoint comparison corrects latency and rejects server clock steps',async()=>{let ticks=0,mono=0;const options={reference:async()=>({synchronized:true,checked_at:instant}),now:()=>ms+(ticks++<2?0:100),monotonic:()=>mono++?100:0,getTime:async()=>({body:JSON.stringify({Time:{localTime:instant,timeType:'UTC'}})})};const r=await observeClock(options);assert.equal(r.state,'verified');assert.equal(r.difference_seconds,-0.05);assert.equal(r.round_trip_ms,100);ticks=0;const stepped=await observeClock({...options,now:()=>ms+(ticks++<2?0:2000),monotonic:()=>0});assert.equal(stepped.state,'unverifiable');});
test('authentication is tried once; malformed clock and network errors are never drift',async()=>{for(const kind of ['authentication','timeout','invalid']){let calls=0;const r=await observeClock({reference:async()=>({synchronized:true,checked_at:instant}),now:()=>ms,monotonic:()=>0,getTime:async()=>{calls++;if(kind!=='invalid')throw new DiagnosticError(kind,'PRIVATE_SECRET');return{body:'<Time><localTime>PRIVATE_SECRET</localTime></Time>'}}});assert.equal(calls,1);assert.equal(r.state,'unverifiable');assert.doesNotMatch(JSON.stringify(r),/PRIVATE_SECRET/);}});
test('stale or disabled clock views are not verifiable; target changes suppress old confirmations',()=>{const row={device_id:'3',ip_address:'203.0.113.3',protocol:'http',port:80,manufacturer:'Hikvision',adapter_key:'hikvision',device_enabled:true,branch_enabled:true,global_enabled:true,checked_at:instant,rule_state:{confirmed_level:'critical'},details:{...observation(4000),target_signature:''}};row.details.target_signature=clockTargetSignature(row);assert.equal(clockView(row,new Date(ms)).label,'Alerta confirmada');assert.equal(clockView({...row,device_enabled:false},new Date(ms)).state,'unverifiable');assert.equal(clockView(row,new Date(ms+1351000)).state,'unverifiable');assert.equal(clockView({...row,ip_address:'203.0.113.4'},new Date(ms)).state,'unverifiable');});
test('different Paraguay day, month or year is critical even when time difference is below one hour',()=>{
 for(const [server,dvr]of [['2026-11-10T03:05:00Z','2026-11-10T02:55:00Z'],['2026-12-01T03:05:00Z','2026-12-01T02:55:00Z'],['2027-01-01T02:55:00Z','2027-01-01T03:05:00Z']]){const r=assessClock(dvr,server);assert.equal(r.observed_level,'critical');assert.equal(r.alert_reason,'incorrect_date');assert.equal(r.date_mismatch,true);assert.ok(Math.abs(r.difference_seconds)<3600);}
});
test('UTC midnight is not Paraguay midnight, exactly one hour is allowed only on same local date',()=>{
 assert.equal(assessClock('2026-11-11T00:05:00Z','2026-11-10T23:55:00Z').observed_level,'normal');
 assert.equal(assessClock('2026-11-10T03:30:00Z','2026-11-10T02:30:00Z').observed_level,'critical');
 assert.equal(assessClock('2026-11-10T13:00:00Z','2026-11-10T12:00:00Z').observed_level,'normal');
 assert.equal(assessClock('2026-11-10T13:00:00.001Z','2026-11-10T12:00:00Z').alert_reason,'incorrect_time');
});
test('model timezone offsets remain authoritative and recording local-Z profile cannot change the clock',()=>{
 const r=parseClock({Time:{localTime:'2026-11-09T17:00:00-03:00',timeZone:'CST+3:00:00DST+1:00:00,M10.1.0/0,M3.4.0/0'}},ms);assert.equal(r.observed_level,'normal');assert.equal(r.dvr_date_paraguay,'2026-11-09');
 assert.equal(parseClock({Time:{localTime:'2026-11-09T17:00:00+08:00',timeZone:'CST-8:00:00'}},ms).observed_level,'normal');
 assert.equal(parseClock({Time:{localTime:'2026-11-09T17:00:00',timeZone:'America/Asuncion'}},ms).difference_seconds,0);
});
test('old policy streaks cannot confirm a new alarm or recovery in one reading',()=>{
 const old={...advance(advance({},4000,0),4000,15),clock_policy:'old',normal_streak:1};
 const recovered=advance(old,60,30);assert.equal(recovered.confirmed_level,'critical');assert.equal(recovered.normal_streak,1);
 assert.equal(advance(recovered,60,45).confirmed_level,'normal');
 const pending=advance({...old,confirmed_level:'normal',critical_streak:1},4000,30);assert.equal(pending.confirmed_level,'normal');assert.equal(pending.critical_streak,1);assert.equal(pending.clock_policy,CLOCK_POLICY);
});

test('real 04,05,26 local clocks are correct independently of their wrong UTC offsets',()=>{
 const ref=Date.parse('2026-11-10T13:32:00Z');
 for(const [localTime,zone,configured]of [['2026-11-10T10:31:59+08:00','CST-8:00:00','UTC+08:00'],['2026-11-10T10:31:59-04:30','CST+4:30:00','UTC-04:30']]){const o=parseClock({Time:{localTime,timeZone:zone}},ref);assert.equal(o.difference_seconds,-1);assert.equal(o.observed_level,'normal');assert.equal(o.date_mismatch,false);assert.equal(o.zone_observed_level,'critical');assert.equal(o.configured_zone,configured);assert.equal(o.expected_zone,'UTC-03:00');assert.notEqual(o.instant_difference_seconds,o.difference_seconds);}
});
test('visible wrong date and clock drift still alarm even with wrong timezone; correct clocks do not mask zone errors',()=>{
 const ref=Date.parse('2026-11-10T13:00:00Z');
 for(const [stamp,reason]of [['2026-11-09T10:00:00+08:00','incorrect_date'],['2026-11-10T11:00:01+08:00','incorrect_time']]){const o=parseClock({Time:{localTime:stamp,timeZone:'CST-8:00:00'}},ref);assert.equal(o.observed_level,'critical');assert.equal(o.alert_reason,reason);assert.equal(o.zone_observed_level,'critical');}
 const boundary=parseClock({Time:{localTime:'2026-11-10T11:00:00+08:00',timeZone:'CST-8:00:00'}},ref);assert.equal(boundary.observed_level,'normal');
});
test('zone and clock require independent double confirmation and recovery; failed reads preserve both confirmations',()=>{
 const bad={...parseClock({Time:{localTime:'2026-11-09T17:00:00+08:00',timeZone:'CST-8:00:00'}},ms),state:'verified'};
 let s=clockTransition({},bad,instant,signature);assert.equal(s.timezone.confirmed_level,'normal');s=clockTransition(s,bad,new Date(ms+900000).toISOString(),signature);assert.equal(s.confirmed_level,'normal');assert.equal(s.timezone.confirmed_level,'critical');
 s=clockTransition(s,{state:'unverifiable'},new Date(ms+1800000).toISOString(),signature);assert.equal(s.timezone.confirmed_level,'critical');assert.equal(s.timezone.normal_streak,0);
 const good={...parseClock({Time:{localTime:'2026-11-09T17:00:00-03:00',timeZone:'CST+3:00:00'}},ms),state:'verified'};s=clockTransition(s,good,new Date(ms+2700000).toISOString(),signature);assert.equal(s.timezone.confirmed_level,'critical');s=clockTransition(s,good,new Date(ms+3600000).toISOString(),signature);assert.equal(s.timezone.confirmed_level,'normal');
});
test('UTC representation is converted for visible clock; explicit local offsets override legacy DST metadata for active timezone',()=>{
 const utc=parseClock({Time:{localTime:instant,timeType:'UTC',timeZone:'CST+3:00:00'}},ms);assert.equal(utc.difference_seconds,0);assert.equal(utc.zone_observed_level,'normal');
 const legacy=parseClock({Time:{localTime:'2026-11-09T17:00:00-03:00',timeZone:'CST+3:00:00DST+1:00:00,M10.1.0/0,M3.4.0/0'}},ms);assert.equal(legacy.zone_observed_level,'normal');assert.equal(legacy.configured_zone,'UTC-03:00');
 const unknown=parseClock({Time:{localTime:'2026-11-09T17:00:00',timeZone:'UNKNOWN'}},ms);assert.equal(unknown.observed_level,'normal');assert.equal(unknown.zone_state,'unverifiable');
});

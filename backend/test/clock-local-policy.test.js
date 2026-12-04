import test from 'node:test';import assert from 'node:assert/strict';
import {parseClock,clockTransition,observeClock,CLOCK_POLICY} from '../src/diagnostics/clock.js';
const ref=Date.parse('2026-11-14T13:00:00Z');
test('local clock remains authoritative across validated offsets and missing/unknown timezone metadata',()=>{
 for(const [suffix,zone]of [['-03:00','CST+3:00:00'],['-04:00','CST+4:00:00'],['-05:00','CST+5:00:00'],['+08:00','CST-8:00:00'],['','UNKNOWN']]){
  const o=parseClock({Time:{localTime:'2026-11-14T10:00:00'+suffix,timeZone:zone}},ref);
  assert.equal(o.observed_level,'normal');assert.equal(o.difference_seconds,0);assert.equal(o.date_mismatch,false);assert.notEqual(o.zone_observed_level,'critical');
 }
});
test('wrong date/year and 15-minute drift compare the actual local fields, without historical DST distortion',()=>{
 for(const [stamp,reason]of [['2026-11-13T10:00:00+08:00','incorrect_date'],['2004-07-01T10:00:00-04:00','incorrect_date'],['2026-11-14T10:15:02+08:00','incorrect_time'],['2026-11-14T09:44:58-05:00','incorrect_time']]){
  const o=parseClock({Time:{localTime:stamp}},ref);assert.equal(o.observed_level,'critical');assert.equal(o.alert_reason,reason);assert.equal(o.clock_wall_time,stamp.slice(0,19));
 }
 assert.equal(parseClock({Time:{localTime:'2026-11-14T10:15:00+08:00'}},ref).observed_level,'normal');
});
test('UTC is explicit, contradictory or unknown representations remain invalid rather than guessed',()=>{
 assert.equal(parseClock({Time:{localTime:'2026-11-14T13:00:00Z',timeType:'UTC'}},ref).difference_seconds,0);
 for(const time of [{localTime:'2026-11-14T13:00:00+08:00',timeType:'UTC'},{localTime:'2026-11-14T10:00:00Z',timeType:'UNKNOWN'}])assert.throws(()=>parseClock({Time:time},ref));
});
test('midnight and threshold ambiguity from network latency/second precision do not confirm a fault',async()=>{
 async function observe(server,reported){const base=Date.parse(server);let ticks=0,mono=0;return observeClock({reference:async()=>({synchronized:true,checked_at:server}),now:()=>base+(ticks++<2?0:200),monotonic:()=>mono++?200:0,getTime:async()=>({body:JSON.stringify({Time:{localTime:reported}})})});}
 assert.equal((await observe('2026-11-15T03:00:00Z','2026-11-14T23:59:59-03:00')).state,'unverifiable');
 const threshold=await observe('2026-11-14T13:00:00Z','2026-11-14T09:45:00-03:00');assert.equal(threshold.state,'unverifiable');assert.equal(threshold.reason,'measurement_boundary');
 const real=await observe('2026-11-15T03:00:00Z','2026-11-13T23:59:59-03:00');assert.equal(real.state,'verified');assert.equal(real.alert_reason,'incorrect_date');
});
test('disconnection after power loss breaks confirmation; two new wrong/normal readings open/recover, timezone-only legacy retires after two real readings',()=>{
 const bad={...parseClock({Time:{localTime:'2026-11-13T10:00:00-03:00'}},ref),state:'verified'},good={...parseClock({Time:{localTime:'2026-11-14T10:00:00+08:00'}},ref),state:'verified'};
 const at=n=>new Date(ref+n*300000).toISOString();let s=clockTransition({},bad,at(0),'same');s=clockTransition(s,{state:'unverifiable'},at(1),'same');s=clockTransition(s,bad,at(2),'same');assert.equal(s.confirmed_level,'normal');s=clockTransition(s,bad,at(3),'same');assert.equal(s.confirmed_level,'critical');s=clockTransition(s,good,at(4),'same');assert.equal(s.confirmed_level,'critical');s=clockTransition(s,good,at(5),'same');assert.equal(s.confirmed_level,'normal');
 const old={clock_policy:'old',target_signature:'same',confirmed_level:'critical'};s=clockTransition({timezone:old},good,at(0),'same');assert.equal(s.timezone.confirmed_level,'critical');s=clockTransition(s,good,at(1),'same');assert.equal(s.timezone.confirmed_level,'normal');assert.equal(s.clock_policy,CLOCK_POLICY);
});
test('XML/JSON response variants are interpreted by the same protected read-only time query',async()=>{
 for(const body of ['<Time xmlns="http://www.hikvision.com/ver20/XMLSchema"><localTime>2026-11-14T10:00:00+08:00</localTime><timeZone>CST-8:00:00</timeZone></Time>',JSON.stringify({Time:{localTime:'2026-11-14T10:00:00-05:00',timeZone:'CST+5:00:00'}})]){
  let calls=0;const o=await observeClock({reference:async()=>({synchronized:true,checked_at:new Date(ref).toISOString()}),now:()=>ref,monotonic:()=>0,getTime:async path=>{calls++;assert.equal(path,'/ISAPI/System/time');return{body};}});assert.equal(o.state,'verified');assert.equal(o.observed_level,'normal');assert.equal(calls,1);
 }
});

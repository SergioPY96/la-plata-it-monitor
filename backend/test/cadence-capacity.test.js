import test from 'node:test';import assert from 'node:assert/strict';import {createRequire} from 'node:module';import {readFileSync} from 'node:fs';
const require=createRequire(import.meta.url),{assess,INTERVALS}=require('../../deployment/linux/monitoring-cadence-review/admission.cjs');
const mean={connectivity:.010,diagnostic:.340,clock:.103,recordings:2.406},p95={connectivity:.0425,diagnostic:1.231,clock:.188,recordings:4.6133};
test('proposed independent cadences require 3120 jobs/hour for 65 DVR and exceed dispatch capacity with one other device per branch',()=>{
 const one=assess({durations:mean});assert.equal(one.jobsPerHour,3120);assert.equal(one.withinHardCapacity,true);assert.equal(one.within20PercentReserve,false);
 const branch=assess({otherDevices:65,durations:p95});assert.equal(branch.jobsPerHour,4420);assert.ok(branch.dispatchUtilization>1);assert.equal(branch.withinHardCapacity,false);
 assert.deepEqual(INTERVALS,{connectivity:180,diagnostic:300,clock:300,recordings:900,visual:30});
});
test('serial recording lane cannot sustain 65 long searches every 15 minutes under the existing 45 second bound',()=>{
 const bound=assess({durations:{connectivity:1.5,diagnostic:20,clock:10,recordings:45}});assert.equal(bound.recordingLaneUtilization,3.25);assert.ok(bound.workerUtilization>1);assert.equal(bound.withinHardCapacity,false);
});
test('capacity review rejects invalid inventories and missing data rather than approving unknown capacity',()=>{
 for(const input of [{dvrs:-1,durations:mean},{dvrs:65,recordingDvrs:66,durations:mean},{durations:{diagnostic:1}},{durations:mean,concurrency:3}])assert.throws(()=>assess(input));
});
test('source audit: existing DVR scheduler cannot express independent 3-minute connectivity and 5-minute deep checks by configuration alone',()=>{
 const service=readFileSync(new URL('../src/monitoring/service.js',import.meta.url),'utf8'),routes=readFileSync(new URL('../src/routes/monitoring.js',import.meta.url),'utf8');
 assert.match(service,/maxConcurrentChecks=2/);assert.match(service,/dispatchSpacingMs=1000/);assert.match(service,/next_due_at=now\(\)\+make_interval\(secs=>\$2::int\)/);assert.match(service,/check_method.*isapi/);
 // Existing configuration has one check_method per device; no claim that changing its interval changes clock cadence.
 assert.doesNotMatch(routes,/connectivity_interval_seconds|clock_interval_seconds/);
});

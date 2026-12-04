import test from 'node:test';import assert from 'node:assert/strict';import {createRequire} from 'node:module';
const require=createRequire(import.meta.url),{validateInventory}=require('../../deployment/linux/dvr-administration-review/retry-20261114/verify-api.cjs');
test('deployment compares the captured inventory rather than hard-coded 48 DVR and preserves every interval',()=>{
 const baseline=Array.from({length:57},(_,i)=>({id:String(i+1),branch_number:i+1,enabled:true,lifecycle_status:'active',ip_address:'192.0.2.'+(i+1),port:80,protocol:'http',manufacturer:'Hikvision'}));
 const settings={branches:Array.from({length:65},(_,i)=>({number:i+1,enabled:true})),monitoring:baseline.map((d,i)=>({device_id:d.id,interval_seconds:i<3?300:900,check_method:'isapi'}))};
 const all={read_only:true,network_requests:0,total:65,summary:{registered_dvrs:57,current_dvrs:57,enabled_dvrs:57,pending_branches:8},branches:settings.branches.map(b=>({number:b.number,devices:baseline.filter(d=>d.branch_number===b.number).map(d=>({...d,monitoring:{interval_seconds:settings.monitoring.find(m=>m.device_id===d.id).interval_seconds}}))}))};
 const pending={read_only:true,network_requests:0,total:8,branches:all.branches.filter(b=>!b.devices.length)};
 assert.deepEqual(validateInventory(all,pending,baseline,settings).intervals,{'300':3,'900':54});
 const clone=()=>JSON.parse(JSON.stringify(all));let bad=clone();bad.branches[0].devices=[];assert.throws(()=>validateInventory(bad,pending,baseline,settings));
 bad=clone();bad.branches[0].devices[0].monitoring.interval_seconds=900;assert.throws(()=>validateInventory(bad,pending,baseline,settings));
 bad=clone();bad.branches[0].devices[0].ip_address='192.0.2.250';assert.throws(()=>validateInventory(bad,pending,baseline,settings));
 assert.throws(()=>validateInventory(all,{...pending,network_requests:1},baseline,settings));
 assert.throws(()=>validateInventory(all,{...pending,branches:pending.branches.slice(1)},baseline,settings));
});

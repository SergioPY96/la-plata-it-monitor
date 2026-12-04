import test from 'node:test';import assert from 'node:assert/strict';import fs from 'node:fs';import {createHash}from'node:crypto';import{observedDevice,dashboardFilters}from'../src/dashboard/service.js';
const rows=JSON.parse(fs.readFileSync(new URL('../../deployment/linux/branches-state-review/SQL.json',import.meta.url))),api=JSON.parse(fs.readFileSync(new URL('../../deployment/linux/branches-state-review/API.json',import.meta.url))),at=new Date(api.at);
function fixture(r){return{device_id:String(r.device),ip_address:'192.0.2.1',port:443,protocol:'https',target_signature:createHash('sha256').update(JSON.stringify([String(r.device),'192.0.2.1','https',443])).digest('hex'),device_type:'dvr',manufacturer:'Hikvision',branch_enabled:true,device_enabled:true,schedule_configured:true,interval_seconds:r.interval,check_id:r.check,finished_at:r.at,check_status:r.status,device_state:r.device_state,authenticated:r.authenticated==='true',category:r.category,channels_category:r.channels_category,channel_count:r.channels.length,channel_normal_count:r.channels.filter(c=>['normal','signal_present'].includes(c.state)).length,no_video_count:r.channels.filter(c=>c.state==='no_video').length,storage_state:r.storage_state,storage_category:r.storage_category,disk_count:r.disks.length,disk_normal_count:r.disks.filter(d=>d.state==='normal').length,disk_error_count:r.disks.filter(d=>d.state==='error').length,active_incidents:r.incidents};}
test('real normalized observations: 19 partial branches, 31 normal branches remain normal; no network',()=>{
 const old=new Map(api.dashboard.flatMap(p=>p.branches).map(b=>[b.number,b.state]));let partial=0,normal=0;
 for(const r of rows){const v=observedDevice(fixture(r),at,{active:true});if(old.get(r.branch)==='unverified'){assert.equal(v.state,'partial');assert.equal(v.components.hdd.state,'normal');assert.ok(v.components.signal.unverified>0);partial++;}if(old.get(r.branch)==='normal'){assert.equal(v.state,'normal');normal++;}}
 assert.equal(partial,19);assert.equal(normal,31);
});
test('partial never implies normal; missing, stale, blocked, offline and explicit failures remain distinct',()=>{
 const r=fixture(rows[0]);assert.equal(observedDevice({...r,check_id:null,finished_at:null},at,{active:true}).state,'unverified');
 assert.equal(observedDevice({...r,finished_at:'2000-01-01T00:00:00Z'},at,{active:true}).state,'unverified');
 assert.equal(observedDevice({...r,category:'authentication'},at,{active:true}).state,'unverified');
 assert.equal(observedDevice({...r,device_state:'no_connection',category:'timeout'},at,{active:true}).state,'no_connection');
 const bad=observedDevice({...r,no_video_count:1},at,{active:true});assert.equal(bad.state,'issues');assert.equal(bad.components.signal.no_video,1);
 assert.equal(observedDevice({...r,active_incidents:1},at,{active:true}).state,'issues');
 for(const state of ['partial','no_connection'])assert.equal(dashboardFilters({state}).state,state);
});

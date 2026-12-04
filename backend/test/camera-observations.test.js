import test from 'node:test';import assert from 'node:assert/strict';import {cameraObservation} from '../src/diagnostics/overview.js';import {recordingPolicySignature} from '../src/diagnostics/recording-health.js';import {legacyChannels,modernChannels,parsePayload} from '../src/adapters/recorders/hikvision/parse.js';
const now=new Date('2026-11-12T15:00:00Z'),policy={time_basis:'dvr_local',time_basis_reference:'FICTITIOUS_IVMS_VALIDATION',mode:'motion',gap_minutes:60,overrides:[]};
function fixture({mode='motion',signal='signal_present',state='found',category='normal'}={}){const p={...policy,mode};return {channel:{id:'1',channel_number:1,name:'Canal 01'},general:{id:'10',finished_at:now.toISOString(),details:{source:'automatic',target_signature:'fixture',device:{state:'normal',authenticated:true},channels:[{number:1,state:signal,record:1}]}},recordings:{id:'20',finished_at:now.toISOString(),details:{source:'automatic',target_signature:'fixture',category,policy_signature:recordingPolicySignature(p),recording_policy:p,window:{start:'2026-11-11T15:00:00Z',end:now.toISOString(),duration_minutes:1440,clock_difference_seconds:0},period:'24h',channels:[{number:1,state,search_complete:true,latest_verified:true,category,last_recording_at:'2026-11-12T14:58:00Z',last_recording_end_at:'2026-11-12T14:59:00Z'}]}},targetSignature:'fixture',policy:p,now};}
test('signal and confirmed segment evidence are independent, including no signal with an earlier recording',()=>{
 for(const signal of ['signal_present','no_video','unverified']){const f=fixture({signal}),r=cameraObservation(f);assert.equal(r.signal.state,signal);assert.equal(r.recording.state,'recording_confirmed');assert.equal(r.observation_is_current,false);}
 const f=fixture();f.recordings=null;assert.equal(cameraObservation(f).signal.state,'signal_present');assert.equal(cameraObservation(f).recording.state,'unverified');
});
test('motion absence is informative; unknown policy does not become motion or a confirmed failure',()=>{
 for(const mode of ['motion','unknown']){const f=fixture({mode,state:'not_found'}),r=cameraObservation(f);assert.equal(r.recording.state,mode==='motion'?'no_segments_motion':'unverified');assert.notEqual(r.recording.state,'failure_confirmed');}
});
test('signal present and continuous gap requires policy, complete evidence and two automatic failures with active incident',()=>{
 const f=fixture({mode:'continuous',state:'not_found'});assert.equal(cameraObservation(f).recording.reason,'recording_failure_pending');
 f.rule={last_check_id:'20',failure_streak:2};f.activeRecordingIncident=true;assert.equal(cameraObservation(f).signal.state,'signal_present');assert.equal(cameraObservation(f).recording.state,'failure_confirmed');
 f.recordings.details.source='manual';assert.equal(cameraObservation(f).recording.state,'unverified');
 f.recordings.details.source='automatic';f.recordings.details.channels[0].search_complete=false;assert.equal(cameraObservation(f).recording.state,'unverified');
});
test('an old segment under continuous policy does not hide a confirmed recording interruption',()=>{
 const f=fixture({mode:'continuous'});f.recordings.details.channels[0].last_recording_at='2026-11-12T12:00:00Z';f.recordings.details.channels[0].last_recording_end_at='2026-11-12T12:01:00Z';f.rule={last_check_id:'20',failure_streak:2};f.activeRecordingIncident=true;
 assert.equal(cameraObservation(f).recording.state,'failure_confirmed');assert.equal(cameraObservation(f).signal.state,'signal_present');
});
test('partial found segments remain evidence but incomplete searches, absent profile and changed targets never prove failure',()=>{
 const positive=fixture({category:'query_limit'});assert.equal(cameraObservation(positive).recording.state,'recording_confirmed');
 const partial=fixture({state:'not_found',category:'query_limit'});assert.equal(cameraObservation(partial).recording.state,'unverified');
 for(const mutation of [f=>f.policy=null,f=>f.recordings.details.target_signature='different',f=>f.recordings.details.recording_policy={...f.policy,time_basis_reference:'different'},f=>f.recordings.finished_at='2026-11-01T00:00:00Z',f=>f.recordings.details.window.clock_difference_seconds=3600,f=>f.recordings.details.window.duration_minutes=15]){const f=fixture();mutation(f);assert.equal(cameraObservation(f).recording.state,'unverified');}
});
test('modern record flag and legacy HD formats only establish signal, never segment existence',()=>{
 for(const channels of [legacyChannels(parsePayload('<VideoInputChannelList><VideoInputChannel><id>1</id><resDesc>HD720P25</resDesc></VideoInputChannel></VideoInputChannelList>')),modernChannels({ChanStatus:[{chanNo:1,online:1,signal:0,record:1}]})]){const f=fixture();f.general.details.channels=channels;f.recordings=null;const r=cameraObservation(f);assert.equal(r.signal.state,'signal_present');assert.equal(r.recording.state,'unverified');}
});
test('per-channel errors do not erase another component; failures recover independently with preserved dates',()=>{
 const f=fixture();f.general.details.channels_category='unsupported';const r=cameraObservation(f);assert.equal(r.signal.state,'unverified');assert.equal(r.recording.state,'recording_confirmed');
 f.activeRecordingIncident=true;assert.equal(cameraObservation(f).recording.recovery_pending,true);f.general.details.channels_category=null;f.general.details.channels[0].enabled=false;assert.equal(cameraObservation(f).signal.reason,'channel_disabled');
 f.recordings.details.channels[0].category='authentication';assert.equal(cameraObservation(f).recording.state,'unverified');assert.equal(cameraObservation(f).recording.reason,'authentication');
});

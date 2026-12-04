import {createHash} from 'node:crypto';
import {parseDvrInstant} from '../adapters/recorders/hikvision/recording-time.js';

const id=v=>/^[1-9]\d{0,18}$/.test(String(v));
const stamp=v=>{try{return typeof v==='string'&&/(?:Z|[+-]\d\d:\d\d)$/.test(v)?parseDvrInstant(v).ms:NaN;}catch{return NaN;}};
const hash=v=>createHash('sha256').update(JSON.stringify(v)).digest('hex');
const modes=new Set(['continuous','motion','event','disabled','unknown']);
const integer=(v,min,max)=>Number.isInteger(v)&&v>=min&&v<=max;
const ranges=items=>items.slice().sort((a,b)=>a[0]-b[0]).reduce((out,r)=>{const last=out.at(-1);if(last&&r[0]<=last[1])last[1]=Math.max(last[1],r[1]);else out.push(r.slice());return out;},[]);
const covered=(items,a,b)=>b>a&&ranges(items).some(r=>r[0]<=a&&r[1]>=b);
const clip=(items,a,b)=>ranges(items.map(r=>[Math.max(a,r[0]),Math.min(b,r[1])]).filter(r=>r[1]>r[0]));

// Input is a backend-only, verified, UTC-expanded schedule. Raw/unrecognised XML
// is deliberately not accepted as proof. No HTTP route accepts this contract.
export function validateRecordingSchedule(p,frame,now){
 const bad=reason=>({valid:false,reason});
 if(!p||p.version!==1||p.source!=='dvr'||p.verified!==true||p.calendarResolved!==true)return bad('schedule_unverified');
 if(p.deviceId!==String(frame.deviceId)||p.channelId!==String(frame.channelId)||p.targetSignature!==frame.targetSignature||p.model!==frame.model||p.firmware!==frame.firmware)return bad('schedule_scope_mismatch');
 if(!p.timeProfile?.verified||!['protocol','dvr_local'].includes(p.timeProfile.basis)||typeof p.timeProfile.referenceId!=='string'||!p.timeProfile.referenceId||p.timeProfile.referenceId.length>128)return bad('time_profile_unverified');
 const readAt=stamp(p.observedAt),until=stamp(p.validUntil);
 if(!Number.isFinite(readAt)||!Number.isFinite(until)||readAt>now||until<now||until-readAt>86400000)return bad('schedule_stale');
 if(!integer(p.gapSeconds,1,604800)||!integer(p.graceSeconds,0,3600)||!integer(p.recoveryWindowSeconds,1,3600))return bad('schedule_limits_invalid');
 if(!Array.isArray(p.windows)||p.windows.length>1024)return bad('schedule_invalid');
 const windows=[];
 for(const w of p.windows){const a=stamp(w.start),b=stamp(w.end);if(!Number.isFinite(a)||!Number.isFinite(b)||a>=b||!modes.has(w.mode))return bad('schedule_invalid');windows.push({start:a,end:b,mode:w.mode});}
 windows.sort((a,b)=>a.start-b.start);
 if(windows.some((w,i)=>i>0&&w.start<windows[i-1].end))return bad('schedule_ambiguous');
 const horizonStart=stamp(p.horizonStart),horizonEnd=stamp(p.horizonEnd);
 if(!Number.isFinite(horizonStart)||!Number.isFinite(horizonEnd)||horizonStart>=horizonEnd||windows.some(w=>w.start<horizonStart||w.end>horizonEnd))return bad('schedule_horizon_invalid');
 if(p.semanticScheduleHash!==undefined&&!/^[a-f0-9]{64}$/.test(p.semanticScheduleHash))return bad('schedule_invalid');
 // A trusted normalizer may supply a hash of the original semantic calendar,
 // excluding read time and rolling UTC expansion. Otherwise reset conservatively.
 const signature=hash([p.deviceId,p.channelId,p.targetSignature,p.model,p.firmware,p.timeProfile,p.segmentSemantics,p.gapSeconds,p.graceSeconds,p.recoveryWindowSeconds,p.semanticScheduleHash||[p.horizonStart,p.horizonEnd,p.windows]]);
 return {valid:true,signature,windows,horizonStart,horizonEnd,policy:p};
}

export function recordingInterruptionObservation(frame,{now=Date.now()}={}){
 const unknown=(reason,extra={})=>({state:'unverified',evidence:'unknown',reason,...extra});
 if(!frame||!id(frame.deviceId)||!id(frame.channelId)||!id(frame.checkId)||typeof frame.targetSignature!=='string'||!frame.targetSignature||frame.targetSignature.length>128)return unknown('invalid_identity');
 const started=stamp(frame.startedAt),finished=stamp(frame.finishedAt);
 if(!Number.isFinite(started)||!Number.isFinite(finished)||started>finished||finished>now||!integer(frame.intervalSeconds,900,86400)||now-finished>Math.max(120,2*frame.intervalSeconds+30)*1000)return unknown('observation_stale_or_incomplete');
 if(frame.source!=='automatic'||frame.actualSearch!==true||frame.fromCache===true)return unknown('not_fresh_automatic_search');
 if(frame.error||frame.evidence?.error)return unknown(frame.error==='timeout'||frame.evidence?.error==='timeout'?'timeout':'query_unverifiable');
 const policy=validateRecordingSchedule(frame.schedule,frame,now);
 if(!policy.valid)return unknown(policy.reason);
 const e=frame.evidence,p=policy.policy;
 if(!e||e.authenticated!==true||e.timeProfileId!==p.timeProfile.referenceId||e.timestampBasis!==p.timeProfile.basis||!Number.isFinite(e.clockDifferenceSeconds)||Math.abs(e.clockDifferenceSeconds)>120)return unknown('time_or_authentication_unverified');
 if(p.segmentSemantics!=='authoritative')return unknown('segment_semantics_unverified');
 if(e.truncated||!Array.isArray(e.coverage)||e.coverage.length>256||!Array.isArray(e.segments)||e.segments.length>256)return unknown('coverage_incomplete');
 if(!Array.isArray(e.searchIds)||!e.searchIds.length||e.searchIds.length>16||new Set(e.searchIds).size!==e.searchIds.length||e.searchIds.some(v=>typeof v!=='string'||!/^[a-f0-9]{8}-[a-f0-9]{4}-[a-f0-9]{4}-[a-f0-9]{4}-[a-f0-9]{12}$/i.test(v)))return unknown('search_provenance_missing');
 const end=stamp(e.windowEnd),start=stamp(e.windowStart);
 if(!Number.isFinite(start)||!Number.isFinite(end)||start>=end||Math.abs(end-finished)>120000)return unknown('query_window_invalid');
 const matureEnd=end-p.graceSeconds*1000;
 if(matureEnd<policy.horizonStart||matureEnd>=policy.horizonEnd)return unknown('schedule_horizon_missing');
 const w=policy.windows.find(w=>w.start<=matureEnd&&matureEnd<w.end);
 if(!w||w.mode==='disabled')return {state:'not_expected',evidence:'unknown',reason:'not_scheduled',policySignature:policy.signature};
 if(w.mode==='unknown')return unknown('mode_unknown');
 const coverage=[],segments=[];
 for(const c of e.coverage){const a=stamp(c.start),b=stamp(c.end);if(!Number.isFinite(a)||!Number.isFinite(b)||a>=b||a<start||b>end)return unknown('coverage_invalid');if(c.complete===true&&c.authenticated===true)coverage.push([a,b]);}
 for(const s of e.segments){const a=stamp(s.start),b=stamp(s.end);if(!Number.isFinite(a)||!Number.isFinite(b)||a>=b||b>end+120000||a>=end||b<=start)return unknown('segments_invalid');segments.push([a,b]);}
 let a,b=matureEnd;
 if(w.mode==='continuous'){
  a=Math.max(w.start,b-p.recoveryWindowSeconds*1000);
  if(covered(coverage,a,b)&&covered(segments,a,b))return {state:'recording_confirmed',evidence:'success',reason:'current_expected_tail_covered',policySignature:policy.signature,segmentEnd:Math.max(...segments.filter(s=>s[0]<b&&s[1]>a).map(s=>s[1])),expectedEnd:b};
  const missingStart=Math.max(w.start,b-p.gapSeconds*1000);
  if(b-missingStart<p.gapSeconds*1000)return unknown('absence_below_threshold');
  if(!covered(coverage,missingStart,b))return unknown('coverage_incomplete');
  const present=clip(segments,missingStart,b),last=present.at(-1)?.[1]??missingStart;
  if(b-last>=p.gapSeconds*1000)return {state:'failure_observed',evidence:'failure',reason:'continuous_tail_missing',policySignature:policy.signature,gapStartedAt:new Date(last).toISOString(),gapStartIsLowerBound:!present.length,expectedEnd:b};
  return unknown('absence_below_threshold');
 }
 // No absence inference for motion/event without a verified, linked trigger.
 const triggers=e.triggers;
 if(!Array.isArray(triggers)||triggers.length>256)return unknown('activity_not_verified');
 const tc=e.triggerCoverage;
 if(!tc||tc.complete!==true||tc.authenticated!==true||tc.source!=='dvr'||stamp(tc.start)>start||stamp(tc.end)<matureEnd||!Number.isFinite(stamp(tc.start))||!Number.isFinite(stamp(tc.end)))return unknown('activity_not_verified');
 const eligible=[];
 const identities=new Map();
 for(const t of triggers){const a=stamp(t.expectedStart),b=stamp(t.expectedEnd);if(t.verified!==true||t.linkVerified!==true||String(t.channelId)!==String(frame.channelId)||t.mode!==w.mode||typeof t.id!=='string'||!/^[A-Za-z0-9_-]{1,128}$/.test(t.id)||!Number.isFinite(a)||!Number.isFinite(b)||a>=b||a<w.start||b>w.end||b>matureEnd)continue;const value=JSON.stringify([a,b]);if(identities.has(t.id)&&identities.get(t.id)!==value)return unknown('trigger_identity_conflict');identities.set(t.id,value);eligible.push({a,b,id:String(t.id)});}
 eligible.sort((a,b)=>b.b-a.b);
 const t=eligible[0];
 // Do not let an unrelated clip override a known missing triggered recording.
 // With no mature obligation, a recent motion clip proves recording occurred;
 // it does not prove continuous coverage or the absence of other faults.
 if(!t&&w.mode==='motion'){
  const recent=segments.filter(s=>s[1]>matureEnd-p.recoveryWindowSeconds*1000&&s[0]<matureEnd&&s[1]>w.start&&covered(coverage,Math.max(w.start,s[0]),Math.min(matureEnd,s[1])));
  if(recent.length)return {state:'recording_confirmed',evidence:'success',reason:'recent_motion_segment',policySignature:policy.signature,segmentEnd:Math.max(...recent.map(s=>s[1])),expectedEnd:matureEnd};
 }
 if(!t)return unknown('activity_not_verified');
 if(!covered(coverage,t.a,t.b))return unknown('trigger_window_incomplete');
 if(covered(segments,t.a,t.b))return {state:'recording_confirmed',evidence:'success',reason:'trigger_recording_covered',policySignature:policy.signature,segmentEnd:Math.max(...segments.filter(s=>s[0]<t.b&&s[1]>t.a).map(s=>s[1])),expectedEnd:t.b,triggerId:t.id};
 return {state:'failure_observed',evidence:'failure',reason:'trigger_recording_missing',policySignature:policy.signature,gapStartedAt:new Date(t.a).toISOString(),gapStartIsLowerBound:false,expectedEnd:t.b,triggerId:t.id};
}

export function advanceRecordingInterruption(previous,frame,options={}){
 let assessment=recordingInterruptionObservation(frame,options);
 const identity=frame&&id(frame.deviceId)&&id(frame.channelId)?String(frame.deviceId)+':'+String(frame.channelId):null;
 if(!identity)return {assessment,state:previous||null,transition:null};
 const empty={identity,open:false,failures:0,successes:0,lastCheckId:'0',lastAttemptAt:null,lastValidAt:null,watermark:null,failureBoundary:null,firstFailureAt:null,gapStartedAt:null,scope:null,lastSearchIds:[]};
 const state={...(previous||empty)};
 if(state.identity!==identity)return {assessment:{state:'unverified',evidence:'unknown',reason:'state_identity_mismatch'},state:previous,transition:null};
 if(!id(frame.checkId)||!Number.isFinite(stamp(frame.finishedAt))||BigInt(frame.checkId)<=BigInt(state.lastCheckId)||state.lastAttemptAt&&stamp(frame.finishedAt)<stamp(state.lastAttemptAt))return {assessment:{...assessment,confirmationEligible:false,reason:'duplicate_or_out_of_order'},state:previous||state,transition:null};
 state.lastCheckId=String(frame.checkId);state.lastAttemptAt=frame.finishedAt;
 const scope=assessment.policySignature?hash([frame.targetSignature,assessment.policySignature]):null;
 if(scope&&state.scope!==scope){state.failures=0;state.successes=0;state.firstFailureAt=null;state.watermark=null;state.scope=scope;}
 if(assessment.evidence!=='unknown'&&frame.evidence.searchIds.some(v=>(state.lastSearchIds||[]).includes(v)))assessment={state:'unverified',evidence:'unknown',reason:'reused_search_evidence'};
 const failed=assessment.evidence==='failure';
 const freshSuccess=assessment.evidence==='success'&&(!state.open||assessment.segmentEnd>state.failureBoundary)&&(state.watermark===null||assessment.segmentEnd>state.watermark);
 state.failures=failed?Math.min(2,state.failures+1):0;state.successes=freshSuccess?Math.min(2,state.successes+1):0;
 if(failed){state.firstFailureAt??=frame.finishedAt;state.gapStartedAt=assessment.gapStartedAt;state.failureBoundary=Math.max(state.failureBoundary||0,assessment.expectedEnd);}
 else if(!state.open)state.firstFailureAt=null;
 if(freshSuccess)state.watermark=assessment.segmentEnd;
 if(failed||freshSuccess){state.lastValidAt=frame.finishedAt;state.lastSearchIds=[...new Set([...(state.lastSearchIds||[]),...frame.evidence.searchIds])].slice(-64);}
 let transition=null;
 if(!state.open&&state.failures===2){state.open=true;transition={type:'would_open',title:'Grabación interrumpida',problemType:'recording',identity,severity:'critical',detectedAt:state.firstFailureAt,confirmedAt:frame.finishedAt,gapStartedAt:state.gapStartedAt};}
 else if(state.open&&state.successes===2){state.open=false;transition={type:'would_resolve',problemType:'recording',identity,confirmedAt:frame.finishedAt,gapStartedAt:state.gapStartedAt};state.firstFailureAt=null;state.gapStartedAt=null;state.failureBoundary=null;}
 return {assessment:{...assessment,confirmationEligible:failed||freshSuccess,incidentOpen:state.open,confirmation:state.failures,recoveryConfirmation:state.successes},state,transition};
}

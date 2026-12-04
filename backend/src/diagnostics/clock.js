import {createHash} from 'node:crypto';
import {parsePayload} from '../adapters/recorders/hikvision/parse.js';
import {parseDvrInstant,dateParts,timeZone} from '../adapters/recorders/hikvision/recording-time.js';
import {PATHS} from '../adapters/recorders/hikvision/transport.js';
export const CLOCK_INTERVAL_SECONDS=300;
export const CLOCK_MAX_GAP_SECONDS=CLOCK_INTERVAL_SECONDS*1.5;
export const clockTargetSignature=d=>createHash('sha256').update(JSON.stringify([String(d.id??d.device_id),d.ip_address,d.port,d.protocol,d.adapter_key,d.manufacturer])).digest('hex');
export const CLOCK_POLICY='paraguay-local-clock-15m-v4';
export const CLOCK_DRIFT_THRESHOLD_SECONDS=900;
const paraguayZone=timeZone('America/Asuncion');
export const clockLevel=(seconds,dateDifferent=false)=>dateDifferent||Math.abs(seconds)>CLOCK_DRIFT_THRESHOLD_SECONDS?'critical':'normal';
export function assessClock(dvrTime,serverTime){
 const dvr=Date.parse(dvrTime),server=Date.parse(serverTime);if(!Number.isFinite(dvr)||!Number.isFinite(server))throw Error('invalid_time');
 // Use the reference's offset for both wall clocks. A reset to an old year must
 // not introduce historical Paraguay DST into the DVR's visible local clock.
 const offset=paraguayZone.offsetAt(server)*60000;
 const difference=(dvr-server)/1000,dvrWall=new Date(dvr+offset).toISOString(),serverWall=new Date(server+offset).toISOString(),dvrDate=dvrWall.slice(0,10),serverDate=serverWall.slice(0,10),dateDifferent=dvrDate!==serverDate;
 return {clock_policy:CLOCK_POLICY,comparison_time_zone:'America/Asuncion',dvr_date_paraguay:dvrDate,server_date_paraguay:serverDate,date_mismatch:dateDifferent,difference_seconds:Math.round(difference*1000)/1000,observed_level:clockLevel(difference,dateDifferent),alert_reason:dateDifferent?'incorrect_date':Math.abs(difference)>CLOCK_DRIFT_THRESHOLD_SECONDS?'incorrect_time':null,reference_wall_time:serverWall.slice(0,19)};
}
export const offsetLabel=minutes=>Number.isFinite(minutes)?'UTC'+(minutes<0?'-':'+')+String(Math.floor(Math.abs(minutes)/60)).padStart(2,'0')+':'+String(Math.abs(minutes)%60).padStart(2,'0'):null;
export function reassessClock(o){
 if(o.state!=='verified')return {...o,clock_policy:CLOCK_POLICY,zone_state:'unverifiable'};
 try{
  if(o.dvr_reported_time)return measurementQuality({...o,...parseClock({Time:{localTime:o.dvr_reported_time,timeZone:o.time_zone??undefined,timeType:o.time_type??undefined}},Date.parse(o.server_time))});
  return {...o,...assessClock(o.dvr_time,o.server_time),clock_comparison_time:o.dvr_time,zone_state:'unverifiable'};
 }catch{return {...o,clock_policy:CLOCK_POLICY,state:'unverifiable',zone_state:'unverifiable',reason:'invalid_time',observed_level:null};}
}
export function parseClock(data,serverMs){
 const t=data?.Time;if(!t||typeof t.localTime!=='string'||t.localTime.length>64||t.timeZone!==undefined&&(typeof t.timeZone!=='string'||t.timeZone.length>128||/[\x00-\x1f]/.test(t.timeZone)))throw Error('invalid_time');
 if(t.timeType!==undefined&&(typeof t.timeType!=='string'||!['utc','local'].includes(t.timeType.toLowerCase())))throw Error('invalid_time');
 const parts=dateParts(t.localTime),expected=paraguayZone.offsetAt(serverMs),kind=t.timeType?.toLowerCase();
 if(kind==='utc'&&parts.offset!==null&&parts.offset!==0)throw Error('invalid_time');
 const utcRepresentation=kind==='utc'||!kind&&parts.offset===0;
 let stamp;try{stamp=parseDvrInstant(t.localTime,utcRepresentation?'UTC':t.timeZone);}catch{stamp=null;}
 if(utcRepresentation&&!stamp)throw Error('invalid_time');
 const clockMs=utcRepresentation?stamp.ms:parts.wall-expected*60000;
 const configured=utcRepresentation?timeZone(t.timeZone)?.offsetAt(serverMs)??null:parts.offset??timeZone(t.timeZone)?.offsetAt(serverMs)??null;
 const zoneVerified=Number.isFinite(configured);
 return {...assessClock(new Date(clockMs).toISOString(),new Date(serverMs).toISOString()),dvr_time:stamp?new Date(stamp.ms).toISOString():null,dvr_reported_time:t.localTime.trim(),time_type:t.timeType||null,time_zone:t.timeZone||null,utc_offset_minutes:stamp?.offset??null,server_time:new Date(serverMs).toISOString(),clock_comparison_time:new Date(clockMs).toISOString(),clock_wall_time:utcRepresentation?new Date(clockMs+expected*60000).toISOString().slice(0,19):new Date(parts.wall).toISOString().slice(0,19),clock_basis:utcRepresentation?'utc_representation':'reported_local_clock',instant_difference_seconds:stamp?Math.round((stamp.ms-serverMs))/1000:null,zone_state:zoneVerified?'verified':'unverifiable',zone_observed_level:zoneVerified?'normal':null,zone_mismatch:zoneVerified?configured!==expected:null,configured_offset_minutes:configured,configured_zone:offsetLabel(configured),expected_offset_minutes:expected,expected_zone:offsetLabel(expected)};
}
function measurementQuality(o){
 const fraction=/\.(\d+)/.exec(o.dvr_reported_time||''),precision=fraction?10**-Math.min(3,fraction[1].length):1;
 const uncertainty=precision+Math.max(0,Number(o.round_trip_ms)||0)/2000;
 // Around midnight or the strict threshold, latency/second precision may make
 // the conclusion ambiguous. Do not turn that uncertainty into a confirmed fault.
 if(o.date_mismatch&&Math.abs(o.difference_seconds)<=uncertainty||!o.date_mismatch&&Math.abs(Math.abs(o.difference_seconds)-CLOCK_DRIFT_THRESHOLD_SECONDS)<=uncertainty)return {...o,state:'unverifiable',reason:'measurement_boundary',category:'unverifiable',observed_level:null,measurement_uncertainty_seconds:uncertainty};
 return {...o,measurement_uncertainty_seconds:uncertainty};
}
export async function observeClock({getTime,reference,now=()=>Date.now(),monotonic=()=>performance.now()}){
 const ref=await reference(),base={version:1,kind:'clock',source:'automatic',interval_seconds:CLOCK_INTERVAL_SECONDS,server_reference:ref};
 const bad=reason=>({...base,state:'unverifiable',reason});
 if(!ref?.synchronized||!Number.isFinite(Date.parse(ref.checked_at))||Math.abs(now()-Date.parse(ref.checked_at))>60000)return bad('server_not_synchronized');
 const started=now(),mono=monotonic();let response;
 try{response=await getTime(PATHS.time);}catch(error){return {...bad(['authentication','no_connection','timeout','tls','unsupported','configuration','interrupted'].includes(error.category)?error.category:'invalid_response'),category:error.category==='authentication'?'authentication':'unverifiable'};}
 const ended=now(),elapsed=monotonic()-mono;if(elapsed<0||elapsed>5000||Math.abs(ended-started-elapsed)>1000)return bad('measurement_unreliable');
 try{return measurementQuality({...base,...parseClock(parsePayload(response.body),(started+ended)/2),state:'verified',reason:'ok',category:'normal',round_trip_ms:Math.round(elapsed)});}catch{return bad('invalid_time');}
}
function transitionLevel(previous={},observation,at,targetSignature){
 at=new Date(at).toISOString();
 const age=Date.parse(at)-Date.parse(previous.checked_at),same=previous.clock_policy===CLOCK_POLICY&&previous.target_signature===targetSignature&&age>0&&age<=CLOCK_MAX_GAP_SECONDS*1000;
 const prior=same?previous:{};const verified=observation.state==='verified',level=observation.observed_level;
 const state={clock_policy:CLOCK_POLICY,target_signature:targetSignature,checked_at:at,warning_streak:verified&&level!=='normal'?Math.min(2,(prior.warning_streak||0)+1):0,critical_streak:verified&&level==='critical'?Math.min(2,(prior.critical_streak||0)+1):0,warning_only_streak:verified&&level==='warning'?Math.min(2,(prior.warning_only_streak||0)+1):0,normal_streak:verified&&level==='normal'?Math.min(2,(prior.normal_streak||0)+1):0,confirmed_level:previous.target_signature===targetSignature?previous.confirmed_level||'normal':'normal',confirmed_observation:previous.target_signature===targetSignature?previous.confirmed_observation:null};
 state.first_failure_at=state.warning_streak?(prior.warning_streak?prior.first_failure_at:at):null;
 if(state.critical_streak===2)state.confirmed_level='critical';
 else if(state.warning_streak===2&&(state.confirmed_level!=='critical'||state.warning_only_streak===2))state.confirmed_level='warning';
 else if(state.normal_streak===2)state.confirmed_level='normal';
 if(verified&&state.confirmed_level!=='normal'&&(state.confirmed_level==='critical'?state.critical_streak===2:state.warning_streak===2))state.confirmed_observation={difference_seconds:observation.difference_seconds,dvr_time:observation.dvr_time,server_time:observation.server_time,checked_at:at,alert_reason:observation.alert_reason,dvr_date_paraguay:observation.dvr_date_paraguay,server_date_paraguay:observation.server_date_paraguay,comparison_time_zone:observation.comparison_time_zone,configured_zone:observation.configured_zone,expected_zone:observation.expected_zone,clock_comparison_time:observation.clock_comparison_time};
 if(state.confirmed_level==='normal')state.confirmed_observation=null;
 return state;
}
export function clockTransition(previous={},observation,at,targetSignature){
 const o=reassessClock(observation),state=transitionLevel(previous,o,at,targetSignature);
 // Offset metadata is informational. Two real, verifiable readings retire an
 // older timezone-only incident without pretending that the DVR was changed.
 state.timezone=transitionLevel(previous.timezone||{},{...o,state:o.state,observed_level:'normal'},at,targetSignature);return state;
}
export function clockView(row,now=new Date()){
 const observation=reassessClock(row?.details||{}),rule=row?.rule_state||{},age=row?.checked_at?(now-new Date(row.checked_at))/1000:null;
 const fresh=Number.isFinite(age)&&age>=0&&age<=CLOCK_MAX_GAP_SECONDS,enabled=row?.device_enabled&&row?.branch_enabled&&row?.global_enabled;
 const matches=!row.ip_address||observation.target_signature===clockTargetSignature(row);
 const verified=!!enabled&&fresh&&matches&&!['error','busy','paused'].includes(row.last_outcome)&&observation.state==='verified';
 const zoneVerified=!!enabled&&fresh&&matches&&!['error','busy','paused'].includes(row.last_outcome)&&observation.zone_state==='verified';
 const zone={informational:true,state:zoneVerified?'verified':'unverifiable',label:!zoneVerified?'No verificable':observation.zone_mismatch?'Zona diferente (informativa)':'Zona coincidente (informativa)',observed_level:zoneVerified?'normal':null,confirmed_level:'normal',configured:observation.configured_zone||null,expected:observation.expected_zone||'UTC-03:00',configured_offset_minutes:observation.configured_offset_minutes??null,mismatch:observation.zone_mismatch??null,confirmed_observation:null};
 return {...row,zone,details:undefined,rule_state:undefined,state:verified?'verified':'unverifiable',label:verified?rule.confirmed_level!=='normal'&&observation.observed_level==='normal'?'Recuperación pendiente (1/2)':rule.confirmed_level==='critical'?'Alerta confirmada':rule.confirmed_level==='warning'?'Advertencia confirmada':observation.observed_level==='normal'?'Dentro del umbral':'Pendiente de confirmación':'No verificable',reason:!enabled?'monitoring_disabled':!matches?'configuration_changed':!fresh?'stale_or_never_checked':observation.reason||'not_checked',observed_level:observation.observed_level||null,difference_seconds:verified?observation.difference_seconds:null,dvr_time:observation.clock_comparison_time||observation.dvr_time||null,reported_instant:observation.dvr_time||null,clock_wall_time:observation.clock_wall_time||null,clock_basis:observation.clock_basis||null,instant_difference_seconds:observation.instant_difference_seconds??null,dvr_reported_time:observation.dvr_reported_time||null,time_zone:observation.time_zone||null,server_time:observation.server_time||null,reference_wall_time:observation.reference_wall_time||null,server_reference:observation.server_reference||null,confirmed_level:matches?rule.confirmed_level||'normal':'normal',confirmed_observation:matches?rule.confirmed_observation||null:null,warning_streak:rule.warning_streak||0,critical_streak:rule.critical_streak||0,interval_seconds:CLOCK_INTERVAL_SECONDS,clock_policy:CLOCK_POLICY,alert_reason:observation.alert_reason||null,date_mismatch:observation.date_mismatch??null,dvr_date_paraguay:observation.dvr_date_paraguay||null,server_date_paraguay:observation.server_date_paraguay||null,comparison_time_zone:'America/Asuncion'};
}

import {createHash} from 'node:crypto';
import {parsePayload} from '../adapters/recorders/hikvision/parse.js';
import {parseDvrInstant} from '../adapters/recorders/hikvision/recording-time.js';
import {PATHS} from '../adapters/recorders/hikvision/transport.js';
export const CLOCK_INTERVAL_SECONDS=900;
export const clockTargetSignature=d=>createHash('sha256').update(JSON.stringify([String(d.id??d.device_id),d.ip_address,d.port,d.protocol,d.adapter_key,d.manufacturer])).digest('hex');
export const CLOCK_POLICY='paraguay-date-3600-v2';
const paraguayDate=new Intl.DateTimeFormat('en-CA',{timeZone:'America/Asuncion',year:'numeric',month:'2-digit',day:'2-digit'});
const localDate=ms=>{const fields=Object.fromEntries(paraguayDate.formatToParts(new Date(ms)).map(p=>[p.type,p.value]));return fields.year+'-'+fields.month+'-'+fields.day;};
export const clockLevel=(seconds,dateDifferent=false)=>dateDifferent||Math.abs(seconds)>3600?'critical':'normal';
export function assessClock(dvrTime,serverTime){
 const dvr=Date.parse(dvrTime),server=Date.parse(serverTime);if(!Number.isFinite(dvr)||!Number.isFinite(server))throw Error('invalid_time');
 const difference=(dvr-server)/1000,dvrDate=localDate(dvr),serverDate=localDate(server),dateDifferent=dvrDate!==serverDate;
 return {clock_policy:CLOCK_POLICY,comparison_time_zone:'America/Asuncion',dvr_date_paraguay:dvrDate,server_date_paraguay:serverDate,date_mismatch:dateDifferent,difference_seconds:Math.round(difference*1000)/1000,observed_level:clockLevel(difference,dateDifferent),alert_reason:dateDifferent?'incorrect_date':Math.abs(difference)>3600?'incorrect_time':null};
}
export function reassessClock(observation){
 if(observation.state!=='verified')return {...observation,clock_policy:CLOCK_POLICY};
 try{return {...observation,...assessClock(observation.dvr_time,observation.server_time)};}catch{return {...observation,clock_policy:CLOCK_POLICY,state:'unverifiable',reason:'invalid_time',observed_level:null};}
}
export function parseClock(data,serverMs){
 const t=data?.Time;if(!t||typeof t.localTime!=='string'||t.localTime.length>64||t.timeZone!==undefined&&(typeof t.timeZone!=='string'||t.timeZone.length>128||/[\x00-\x1f]/.test(t.timeZone)))throw Error('invalid_time');
 const stamp=parseDvrInstant(t.localTime,t.timeType==='UTC'?'UTC':t.timeZone);const difference=(stamp.ms-serverMs)/1000;
 if(!Number.isFinite(difference))throw Error('invalid_time');
 return {dvr_time:new Date(stamp.ms).toISOString(),dvr_reported_time:t.localTime.trim(),time_zone:t.timeZone||null,utc_offset_minutes:stamp.offset,server_time:new Date(serverMs).toISOString(),...assessClock(new Date(stamp.ms).toISOString(),new Date(serverMs).toISOString())};
}
export async function observeClock({getTime,reference,now=()=>Date.now(),monotonic=()=>performance.now()}){
 const ref=await reference(),base={version:1,kind:'clock',source:'automatic',interval_seconds:900,server_reference:ref};
 const bad=reason=>({...base,state:'unverifiable',reason});
 if(!ref?.synchronized||!Number.isFinite(Date.parse(ref.checked_at))||Math.abs(now()-Date.parse(ref.checked_at))>60000)return bad('server_not_synchronized');
 const started=now(),mono=monotonic();let response;
 try{response=await getTime(PATHS.time);}catch(error){return {...bad(['authentication','no_connection','timeout','tls','unsupported','configuration','interrupted'].includes(error.category)?error.category:'invalid_response'),category:error.category==='authentication'?'authentication':'unverifiable'};}
 const ended=now(),elapsed=monotonic()-mono;if(elapsed<0||elapsed>5000||Math.abs(ended-started-elapsed)>1000)return bad('measurement_unreliable');
 try{return {...base,...parseClock(parsePayload(response.body),(started+ended)/2),state:'verified',reason:'ok',category:'normal',round_trip_ms:Math.round(elapsed)};}catch{return bad('invalid_time');}
}
export function clockTransition(previous={},observation,at,targetSignature){
 at=new Date(at).toISOString();observation=reassessClock(observation);
 const age=Date.parse(at)-Date.parse(previous.checked_at),same=previous.clock_policy===CLOCK_POLICY&&previous.target_signature===targetSignature&&age>0&&age<=1350000;
 const prior=same?previous:{};const verified=observation.state==='verified',level=observation.observed_level;
 const state={clock_policy:CLOCK_POLICY,target_signature:targetSignature,checked_at:at,warning_streak:verified&&level!=='normal'?Math.min(2,(prior.warning_streak||0)+1):0,critical_streak:verified&&level==='critical'?Math.min(2,(prior.critical_streak||0)+1):0,warning_only_streak:verified&&level==='warning'?Math.min(2,(prior.warning_only_streak||0)+1):0,normal_streak:verified&&level==='normal'?Math.min(2,(prior.normal_streak||0)+1):0,confirmed_level:previous.target_signature===targetSignature?previous.confirmed_level||'normal':'normal',confirmed_observation:previous.target_signature===targetSignature?previous.confirmed_observation:null};
 state.first_failure_at=state.warning_streak?(prior.warning_streak?prior.first_failure_at:at):null;
 if(state.critical_streak===2)state.confirmed_level='critical';
 else if(state.warning_streak===2&&(state.confirmed_level!=='critical'||state.warning_only_streak===2))state.confirmed_level='warning';
 else if(state.normal_streak===2)state.confirmed_level='normal';
 if(verified&&state.confirmed_level!=='normal'&&(state.confirmed_level==='critical'?state.critical_streak===2:state.warning_streak===2))state.confirmed_observation={difference_seconds:observation.difference_seconds,dvr_time:observation.dvr_time,server_time:observation.server_time,checked_at:at,alert_reason:observation.alert_reason,dvr_date_paraguay:observation.dvr_date_paraguay,server_date_paraguay:observation.server_date_paraguay,comparison_time_zone:observation.comparison_time_zone};
 if(state.confirmed_level==='normal')state.confirmed_observation=null;
 return state;
}
export function clockView(row,now=new Date()){
 const observation=reassessClock(row?.details||{}),rule=row?.rule_state||{},age=row?.checked_at?(now-new Date(row.checked_at))/1000:null;
 const fresh=Number.isFinite(age)&&age>=0&&age<=1350,enabled=row?.device_enabled&&row?.branch_enabled&&row?.global_enabled;
 const matches=!row.ip_address||observation.target_signature===clockTargetSignature(row);
 const verified=!!enabled&&fresh&&matches&&!['error','busy','paused'].includes(row.last_outcome)&&observation.state==='verified';
 return {...row,details:undefined,rule_state:undefined,state:verified?'verified':'unverifiable',label:verified?rule.confirmed_level!=='normal'&&observation.observed_level==='normal'?'Recuperación pendiente (1/2)':rule.confirmed_level==='critical'?'Alerta confirmada':rule.confirmed_level==='warning'?'Advertencia confirmada':observation.observed_level==='normal'?'Dentro del umbral':'Pendiente de confirmación':'No verificable',reason:!enabled?'monitoring_disabled':!matches?'configuration_changed':!fresh?'stale_or_never_checked':observation.reason||'not_checked',observed_level:observation.observed_level||null,difference_seconds:verified?observation.difference_seconds:null,dvr_time:observation.dvr_time||null,dvr_reported_time:observation.dvr_reported_time||null,time_zone:observation.time_zone||null,server_time:observation.server_time||null,server_reference:observation.server_reference||null,confirmed_level:matches?rule.confirmed_level||'normal':'normal',confirmed_observation:matches?rule.confirmed_observation||null:null,warning_streak:rule.warning_streak||0,critical_streak:rule.critical_streak||0,interval_seconds:900,clock_policy:CLOCK_POLICY,alert_reason:observation.alert_reason||null,date_mismatch:observation.date_mismatch??null,dvr_date_paraguay:observation.dvr_date_paraguay||null,server_date_paraguay:observation.server_date_paraguay||null,comparison_time_zone:'America/Asuncion'};
}
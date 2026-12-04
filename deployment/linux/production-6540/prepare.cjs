const fs=require('fs'),p=require('path'),stage='deployment/linux/production-6540';
const files=['backend/src/diagnostics/clock.js','backend/src/diagnostics/clock-store.js','backend/src/diagnostics/service.js','backend/src/incidents/service.js','backend/src/notifications/service.js','frontend/js/clock-presentation.js','frontend/js/incidents-app.js','frontend/js/notifications-app.js','frontend/js/alerts-app.js','frontend/index.html','backend/test/clock.test.js','backend/test/clock.integration.test.js','desktop/test/clock.test.js','backend/scripts/verify-client-provenance.cjs'];for(const file of files){const out=p.join(stage,'baseline',file);fs.mkdirSync(p.dirname(out),{recursive:true});fs.copyFileSync(file,out);}
let f=files[0],s=fs.readFileSync(f,'utf8').replace("{parseDvrInstant}","{parseDvrInstant,dateParts,timeZone}").replace('paraguay-date-3600-v2','paraguay-wall-clock-zone-v3');
const a=s.indexOf('export function reassessClock'),b=s.indexOf('export async function observeClock',a);
s=s.slice(0,a)+`export const offsetLabel=minutes=>Number.isFinite(minutes)?'UTC'+(minutes<0?'-':'+')+String(Math.floor(Math.abs(minutes)/60)).padStart(2,'0')+':'+String(Math.abs(minutes)%60).padStart(2,'0'):null;
export function reassessClock(o){
 if(o.state!=='verified')return {...o,clock_policy:CLOCK_POLICY,zone_state:'unverifiable'};
 try{
  if(o.dvr_reported_time)return {...o,...parseClock({Time:{localTime:o.dvr_reported_time,timeZone:o.time_zone??undefined,timeType:o.time_type??undefined}},Date.parse(o.server_time))};
  return {...o,...assessClock(o.dvr_time,o.server_time),clock_comparison_time:o.dvr_time,zone_state:'unverifiable'};
 }catch{return {...o,clock_policy:CLOCK_POLICY,state:'unverifiable',zone_state:'unverifiable',reason:'invalid_time',observed_level:null};}
}
export function parseClock(data,serverMs){
 const t=data?.Time;if(!t||typeof t.localTime!=='string'||t.localTime.length>64||t.timeZone!==undefined&&(typeof t.timeZone!=='string'||t.timeZone.length>128||/[\\x00-\\x1f]/.test(t.timeZone)))throw Error('invalid_time');
 const parts=dateParts(t.localTime),expected=timeZone('America/Asuncion').offsetAt(serverMs);
 const utcRepresentation=(t.timeType==='UTC'||!t.timeType&&parts.offset===0)&&!(parts.offset!==null&&parts.offset!==0);
 let stamp;try{stamp=parseDvrInstant(t.localTime,utcRepresentation?'UTC':t.timeZone);}catch{stamp=null;}
 if(utcRepresentation&&!stamp)throw Error('invalid_time');
 const clockMs=utcRepresentation?stamp.ms:parts.wall-expected*60000;
 const configured=utcRepresentation?timeZone(t.timeZone)?.offsetAt(serverMs)??null:parts.offset??timeZone(t.timeZone)?.offsetAt(serverMs)??null;
 const zoneVerified=Number.isFinite(configured);
 return {...assessClock(new Date(clockMs).toISOString(),new Date(serverMs).toISOString()),dvr_time:stamp?new Date(stamp.ms).toISOString():null,dvr_reported_time:t.localTime.trim(),time_type:t.timeType||null,time_zone:t.timeZone||null,utc_offset_minutes:stamp?.offset??null,server_time:new Date(serverMs).toISOString(),clock_comparison_time:new Date(clockMs).toISOString(),clock_wall_time:utcRepresentation?new Date(clockMs+expected*60000).toISOString().slice(0,19):new Date(parts.wall).toISOString().slice(0,19),clock_basis:utcRepresentation?'utc_representation':'reported_local_clock',instant_difference_seconds:stamp?Math.round((stamp.ms-serverMs))/1000:null,zone_state:zoneVerified?'verified':'unverifiable',zone_observed_level:zoneVerified?(configured===expected?'normal':'critical'):null,configured_offset_minutes:configured,configured_zone:offsetLabel(configured),expected_offset_minutes:expected,expected_zone:offsetLabel(expected)};
}
`+s.slice(b);
s=s.replace('export function clockTransition(previous={},observation,at,targetSignature){','function transitionLevel(previous={},observation,at,targetSignature){').replace('at=new Date(at).toISOString();observation=reassessClock(observation);','at=new Date(at).toISOString();');
s=s.replace('comparison_time_zone:observation.comparison_time_zone};','comparison_time_zone:observation.comparison_time_zone,configured_zone:observation.configured_zone,expected_zone:observation.expected_zone,clock_comparison_time:observation.clock_comparison_time};');
const point='export function clockView';s=s.replace(point,`export function clockTransition(previous={},observation,at,targetSignature){
 const o=reassessClock(observation),state=transitionLevel(previous,o,at,targetSignature);
 state.timezone=transitionLevel(previous.timezone||{},{...o,state:o.zone_state,observed_level:o.zone_observed_level},at,targetSignature);return state;
}
`+point);
s=s.replace(" return {...row,details:undefined",` const z=rule.timezone||{},zoneVerified=!!enabled&&fresh&&matches&&!['error','busy','paused'].includes(row.last_outcome)&&observation.zone_state==='verified';
 const zone={state:zoneVerified?'verified':'unverifiable',label:!zoneVerified?'No verificable':z.confirmed_level==='critical'&&observation.zone_observed_level==='normal'?'Recuperaci\u00f3n pendiente (1/2)':z.confirmed_level==='critical'?'Zona horaria incorrecta':observation.zone_observed_level==='critical'?'Zona horaria incorrecta (pendiente 1/2)':'Zona horaria correcta',observed_level:observation.zone_observed_level||null,confirmed_level:matches?z.confirmed_level||'normal':'normal',configured:observation.configured_zone||null,expected:observation.expected_zone||'UTC-03:00',configured_offset_minutes:observation.configured_offset_minutes??null,confirmed_observation:matches?z.confirmed_observation||null:null};
 return {...row,zone,details:undefined`);
s=s.replace('dvr_time:observation.dvr_time||null,','dvr_time:observation.clock_comparison_time||observation.dvr_time||null,reported_instant:observation.dvr_time||null,clock_wall_time:observation.clock_wall_time||null,clock_basis:observation.clock_basis||null,instant_difference_seconds:observation.instant_difference_seconds??null,');
fs.writeFileSync(f,s);
const migration="-- Independent timezone alerts; no device configuration or monitoring activation.\nALTER TABLE incidents DROP CONSTRAINT incidents_problem_type_check;\nALTER TABLE incidents ADD CONSTRAINT incidents_problem_type_check CHECK(problem_type IN ('connection','hdd','signal','recording','clock','timezone'));\nALTER TABLE notifications DROP CONSTRAINT notifications_problem_type_check;\nALTER TABLE notifications ADD CONSTRAINT notifications_problem_type_check CHECK(problem_type IN ('connection','hdd','signal','recording','clock','timezone'));\n";
fs.writeFileSync('database/migrations/018_dvr_timezone_alerts.sql',migration);
console.log('Independent visible-clock and active timezone assessments prepared.');

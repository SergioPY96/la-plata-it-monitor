const fs=require('fs'),p=require('path'),root=process.cwd(),stage='deployment/linux/production-6538';
const changed=['backend/src/diagnostics/clock.js','backend/src/diagnostics/clock-store.js','frontend/js/clock-presentation.js','frontend/index.html','backend/test/clock.test.js','backend/test/clock.integration.test.js','desktop/test/clock.test.js'];
for(const f of changed){const out=p.join(stage,'baseline',f);fs.mkdirSync(p.dirname(out),{recursive:true});fs.copyFileSync(f,out);}
let f=changed[0],s=fs.readFileSync(f,'utf8');
s=s.replace("export const clockLevel=seconds=>Math.abs(seconds)>120?'critical':Math.abs(seconds)>30?'warning':'normal';",`export const CLOCK_POLICY='paraguay-date-3600-v2';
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
}`);
s=s.replace('difference_seconds:Math.round(difference*1000)/1000,observed_level:clockLevel(difference)};', '...assessClock(new Date(stamp.ms).toISOString(),new Date(serverMs).toISOString())};');
s=s.replace("at=new Date(at).toISOString();", "at=new Date(at).toISOString();observation=reassessClock(observation);");
s=s.replace('previous.target_signature===targetSignature&&age>0', 'previous.clock_policy===CLOCK_POLICY&&previous.target_signature===targetSignature&&age>0');
s=s.replace('const state={target_signature:', 'const state={clock_policy:CLOCK_POLICY,target_signature:');
s=s.replace('checked_at:at};','checked_at:at,alert_reason:observation.alert_reason,dvr_date_paraguay:observation.dvr_date_paraguay,server_date_paraguay:observation.server_date_paraguay,comparison_time_zone:observation.comparison_time_zone};');
s=s.replace("const observation=row?.details||{}", "const observation=reassessClock(row?.details||{})");
s=s.replace("?'Sincronizado':", "?'Dentro del umbral':");
s=s.replace('interval_seconds:900};\n}', 'interval_seconds:900,clock_policy:CLOCK_POLICY,alert_reason:observation.alert_reason||null,date_mismatch:observation.date_mismatch??null,dvr_date_paraguay:observation.dvr_date_paraguay||null,server_date_paraguay:observation.server_date_paraguay||null,comparison_time_zone:\'America/Asuncion\'};\n}');
fs.writeFileSync(f,s);
f=changed[1];s=fs.readFileSync(f,'utf8').replace("import {clockTransition}","import {clockTransition,reassessClock,CLOCK_POLICY,clockTargetSignature}");
s=s.replace("const description=(o,at)=>o.state==='verified'?'Hora DVR: '","const description=(o,at)=>o.state==='verified'?(o.alert_reason==='incorrect_date'?'Fecha incorrecta del DVR. ':o.alert_reason==='incorrect_time'?'Hora incorrecta del DVR. ':'Dentro del umbral horario. ')+'Hora DVR: '");
s=s.replace(' const state=clockTransition(row.rule_state,check.details,check.finished_at,targetSignature);',' check={...check,details:reassessClock(check.details)};\n const state=clockTransition(row.rule_state,check.details,check.finished_at,targetSignature);');
s+=`
// Reevaluate only two existing, recent and independent successful readings.
// No check is created and no immutable historical check is changed.
export async function reconcileClockPolicy(client,now=new Date()){
 const rows=(await client.query("SELECT m.*,d.id,host(d.ip_address) AS ip_address,d.port,d.protocol,d.adapter_key,d.manufacturer FROM device_clock_monitoring m JOIN devices d ON d.id=m.device_id WHERE m.rule_state->>'clock_policy' IS DISTINCT FROM $1 ORDER BY m.device_id FOR UPDATE OF m",[CLOCK_POLICY])).rows;
 const results=[];
 for(const row of rows){
  const signature=clockTargetSignature(row),checks=(await client.query("SELECT * FROM checks WHERE device_id=$1 AND check_type='automatic_clock' ORDER BY id DESC LIMIT 2",[row.device_id])).rows.reverse();
  if(checks.length!==2||!row.last_check_id||String(checks[1].id)!==String(row.last_check_id))continue;
  const latest=checks[1],age=now-new Date(latest.finished_at),gap=new Date(latest.finished_at)-new Date(checks[0].finished_at);
  if(age<0||age>1350000||gap<=0||gap>1350000||checks.some(c=>c.details.state!=='verified'||c.details.target_signature!==signature||!c.details.server_reference?.synchronized))continue;
  let state={...row.rule_state,clock_policy:CLOCK_POLICY,warning_streak:0,critical_streak:0,normal_streak:0,warning_only_streak:0,checked_at:null,target_signature:signature};
  for(const c of checks)state=clockTransition(state,reassessClock(c.details),c.finished_at,signature);
  const at=now.toISOString(),active=(await client.query("SELECT * FROM incidents WHERE device_id=$1 AND problem_type='clock' AND origin='automatic' AND status<>'resolved' FOR UPDATE",[row.device_id])).rows[0];
  let resolved=false;
  if(active&&state.normal_streak===2){
   await client.query("UPDATE incidents SET status='resolved',resolved_at=$2,updated_at=$2 WHERE id=$1",[active.id,at]);
   await client.query("INSERT INTO incident_events(incident_id,source_check_id,event_type,actor,previous_status,status,note,created_at) VALUES($1,$2,'recovered','administrator',$3,'resolved',$4,$5)",[active.id,latest.id,active.status,'Criterio horario actualizado: dos lecturas existentes dentro del umbral; no se modifico el reloj del DVR.',at]);resolved=true;
  }
  await client.query('UPDATE device_clock_monitoring SET rule_state=$2,details=$3 WHERE device_id=$1',[row.device_id,state,reassessClock(latest.details)]);
  results.push({device_id:row.device_id,source_checks:checks.map(c=>c.id),confirmed_level:state.confirmed_level,resolved});
 }
 return results;
}
`;
fs.writeFileSync(f,s);
f=changed[3];s=fs.readFileSync(f,'utf8').replace('Lectura cada 15 minutos. Advertencia: m\u00e1s de 30 s. Alerta: m\u00e1s de 2 min. Se confirma con dos verificaciones consecutivas. La recuperaci\u00f3n tambi\u00e9n requiere dos lecturas normales. No se modifica la hora de los equipos.', 'Lectura cada 15 minutos. Alerta cr\u00edtica: fecha distinta en Paraguay o desfase mayor a 1 hora. Hasta 1 hora inclusive se permite si la fecha coincide. Confirmaci\u00f3n y recuperaci\u00f3n: dos lecturas consecutivas. Una consulta fallida queda No verificable. No se modifica ning\u00fan DVR.');fs.writeFileSync(f,s);
f=changed[2];s=fs.readFileSync(f,'utf8').replace("badge.textContent=r.state==='verified'?r.label:'No verificable';state.append(badge);", "badge.textContent=r.state==='verified'?r.label:'No verificable';state.append(badge);if(r.state==='verified'&&r.alert_reason){const reason=document.createElement('small');reason.textContent=r.alert_reason==='incorrect_date'?'Fecha incorrecta en Paraguay':'Desfase mayor a 1 hora';state.append(reason);}");fs.writeFileSync(f,s);
console.log('Clock policy and bounded idempotent reconciliation prepared.');

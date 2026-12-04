import {clockTransition,reassessClock,CLOCK_POLICY,clockTargetSignature} from './clock.js';
const description=(o,at)=>o.state==='verified'?(o.alert_reason==='incorrect_date'?'Fecha incorrecta del DVR. ':o.alert_reason==='incorrect_time'?'Hora incorrecta del DVR. ':'Dentro del umbral horario. ')+'Hora DVR: '+o.dvr_time+'; hora servidor: '+o.server_time+'; diferencia DVR − servidor: '+o.difference_seconds+' s; comprobación: '+at+'.':'Hora no verificable.';
export async function saveClockObservation(client,check,targetSignature){
 const row=(await client.query('SELECT * FROM device_clock_monitoring WHERE device_id=$1 FOR UPDATE',[check.device_id])).rows[0];
 if(!row||row.last_check_id&&BigInt(row.last_check_id)>=BigInt(check.id))return;
 check={...check,details:reassessClock(check.details)};
 const state=clockTransition(row.rule_state,check.details,check.finished_at,targetSignature);
 const active=(await client.query("SELECT * FROM incidents WHERE device_id=$1 AND problem_type='clock' AND origin='automatic' AND status<>'resolved' FOR UPDATE",[check.device_id])).rows[0];
 const o=check.details,at=new Date(check.finished_at).toISOString(),confirmed=state.confirmed_level;let incident=active,event,note=null;
 const bad=o.state==='verified'&&o.observed_level!=='normal';
 if(!active&&confirmed!=='normal'&&state.warning_streak===2){
  incident=(await client.query("INSERT INTO incidents(device_id,source_check_id,title,description,severity,status,origin,problem_type,first_detected_at,last_detected_at,opened_at,updated_at) VALUES($1,$2,'Desfase horario del DVR',$3,$4,'open','automatic','clock',$5,$6,$6,$6) RETURNING *",[check.device_id,check.id,description(o,at),confirmed,state.first_failure_at||at,at])).rows[0];event='opened';
 }else if(active&&state.normal_streak===2){
  await client.query("UPDATE incidents SET status='resolved',resolved_at=$2,updated_at=$2,description=$3 WHERE id=$1",[active.id,at,description(o,at)]);event='recovered';
 }else if(active&&bad){
  await client.query('UPDATE incidents SET last_detected_at=$2,updated_at=$2,severity=$3,description=$4 WHERE id=$1',[active.id,at,confirmed==='normal'?active.severity:confirmed,description(o,at)]);event='failure_observed';if(confirmed!==active.severity)note='Gravedad confirmada: '+confirmed;
 }else if(active&&o.state==='verified'){event='recovery_pending';}
 if(event)await client.query("INSERT INTO incident_events(incident_id,source_check_id,event_type,actor,previous_status,status,note,created_at) VALUES($1,$2,$3,'automatic',$4,$5,$6,$7)",[incident.id,check.id,event,active?.status||null,event==='recovered'?'resolved':incident.status,note,at]);
 await client.query('UPDATE device_clock_monitoring SET last_check_id=$2,rule_state=$3,details=$4 WHERE device_id=$1',[check.device_id,check.id,state,o]);
}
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
   await client.query("UPDATE incidents SET status='resolved',resolved_at=GREATEST($2::timestamptz,opened_at),updated_at=GREATEST($2::timestamptz,opened_at) WHERE id=$1",[active.id,at]);
   await client.query("INSERT INTO incident_events(incident_id,source_check_id,event_type,actor,previous_status,status,note,created_at) VALUES($1,$2,'recovered','administrator',$3,'resolved',$4,$5)",[active.id,latest.id,active.status,'Criterio horario actualizado: dos lecturas existentes dentro del umbral; no se modifico el reloj del DVR.',at]);resolved=true;
  }
  await client.query('UPDATE device_clock_monitoring SET rule_state=$2,details=$3 WHERE device_id=$1',[row.device_id,state,reassessClock(latest.details)]);
  results.push({device_id:row.device_id,source_checks:checks.map(c=>c.id),confirmed_level:state.confirmed_level,resolved});
 }
 return results;
}

import {clockTransition,reassessClock,CLOCK_POLICY,clockTargetSignature,CLOCK_MAX_GAP_SECONDS} from './clock.js';
const wall=value=>{const m=/^(\d{4})-(\d{2})-(\d{2})T(\d{2}:\d{2}:\d{2})$/.exec(value||'');return m?m[3]+'/'+m[2]+'/'+m[1]+' '+m[4]:'No verificable';};
const description=(o,at)=>{
 const minutes=Math.round(Math.abs(o.difference_seconds)/60),difference=(Math.abs(Math.abs(o.difference_seconds)-minutes*60)>0.001?'≈ ':'')+Math.floor(minutes/60)+' h '+String(minutes%60).padStart(2,'0')+' min'+(o.difference_seconds>0?' adelantado':o.difference_seconds<0?' atrasado':'');
 return (o.alert_reason==='incorrect_date'?'Fecha incorrecta del DVR. ':o.alert_reason==='incorrect_time'?'Hora incorrecta del DVR. ':'Reloj local dentro del umbral. ')+'Hora DVR: '+wall(o.clock_wall_time)+'; referencia Paraguay: '+wall(o.reference_wall_time)+'; diferencia: '+difference+'; comprobación: '+at+'.'+(o.observed_level==='critical'?' Posible afectación de grabaciones por fecha/hora incorrecta':'');
};
async function saveIncident(client,check,o,state,type,{at=new Date(check.finished_at).toISOString(),actor='automatic',reconciliation=false}={}){
 const active=(await client.query("SELECT * FROM incidents WHERE device_id=$1 AND problem_type=$2 AND origin='automatic' AND status<>'resolved' FOR UPDATE",[check.device_id,type])).rows[0];
 const zone=type==='timezone',verified=o.state==='verified',level=zone?'normal':o.observed_level,bad=verified&&level==='critical',confirmed=state.confirmed_level;
 if(zone&&!active)return null;
 let incident=active,event,note=reconciliation?'Reevaluacion de dos lecturas existentes: reloj visible y zona horaria separados. No se modifico el DVR.':null;
 if(!active&&confirmed==='critical'&&state.critical_streak===2){
  const title=zone?'Zona horaria incorrecta':o.alert_reason==='incorrect_date'?'Fecha incorrecta del DVR':'Hora incorrecta del DVR';
  incident=(await client.query("INSERT INTO incidents(device_id,source_check_id,title,description,severity,status,origin,problem_type,first_detected_at,last_detected_at,opened_at,updated_at) VALUES($1,$2,$3,$4,'critical','open','automatic',$5,$6,$7,$7,$7) RETURNING *",[check.device_id,check.id,title,description(o,at,type),type,state.first_failure_at||at,at])).rows[0];event='opened';
 }else if(active&&state.normal_streak===2){
  await client.query("UPDATE incidents SET status='resolved',resolved_at=GREATEST($2::timestamptz,opened_at),updated_at=GREATEST($2::timestamptz,opened_at),description=$3 WHERE id=$1",[active.id,at,zone?'Alerta de zona horaria retirada por cambio de criterio, tras dos lecturas reales verificables. La zona es informativa; no se modificó el DVR. Configurada: '+o.configured_zone+'; esperada: '+o.expected_zone+'.':description(o,at,type)]);event=zone?'status_changed':'recovered';
  if(zone)note='Cambio de criterio: la zona horaria por sí sola no constituye una falla del reloj. No implica corrección del DVR.';
 }else if(active&&bad){
  if(!reconciliation){await client.query('UPDATE incidents SET last_detected_at=$2,updated_at=$2,severity=$3,description=$4 WHERE id=$1',[active.id,at,confirmed==='critical'?'critical':active.severity,description(o,at,type)]);event='failure_observed';}
 }else if(active&&verified&&!reconciliation)event='recovery_pending';
 if(event)await client.query('INSERT INTO incident_events(incident_id,source_check_id,event_type,actor,previous_status,status,note,created_at) VALUES($1,$2,$3,$4,$5,$6,$7,$8)',[incident.id,check.id,event,actor,active?.status||null,['recovered','status_changed'].includes(event)?'resolved':incident.status,note,at]);
 return event||null;
}
export async function saveClockObservation(client,check,targetSignature){
 const row=(await client.query('SELECT * FROM device_clock_monitoring WHERE device_id=$1 FOR UPDATE',[check.device_id])).rows[0];if(!row||row.last_check_id&&BigInt(row.last_check_id)>=BigInt(check.id))return;
 const o=reassessClock(check.details),state=clockTransition(row.rule_state,o,check.finished_at,targetSignature);
 await saveIncident(client,check,o,state,'clock');await saveIncident(client,check,o,state.timezone,'timezone');
 await client.query('UPDATE device_clock_monitoring SET last_check_id=$2,rule_state=$3,details=$4 WHERE device_id=$1',[check.device_id,check.id,state,o]);
 const valid=o.state==='verified'&&check.details.real_device_query===true;
 await client.query(`UPDATE device_clock_monitoring SET
   last_http_attempt_at=CASE WHEN $2 THEN $3 ELSE last_http_attempt_at END,
   last_valid_check_id=CASE WHEN $4 THEN $5 ELSE last_valid_check_id END,
   last_valid_observed_at=CASE WHEN $4 THEN $3 ELSE last_valid_observed_at END,
   last_valid_details=CASE WHEN $4 THEN $6::jsonb ELSE last_valid_details END WHERE device_id=$1`,
   [check.device_id,check.details.real_device_query===true,check.finished_at,valid,check.id,check.details]);
}
// Transaction required. Only current-target, fresh, consecutive existing readings are reevaluated.
export async function reconcileClockPolicy(client,now=new Date()){
 const rows=(await client.query("SELECT m.*,d.id,host(d.ip_address) AS ip_address,d.port,d.protocol,d.adapter_key,d.manufacturer FROM device_clock_monitoring m JOIN devices d ON d.id=m.device_id WHERE m.rule_state->>'clock_policy' IS DISTINCT FROM $1 ORDER BY m.device_id FOR UPDATE OF m",[CLOCK_POLICY])).rows,results=[];
 for(const row of rows){
  const signature=clockTargetSignature(row),checks=(await client.query("SELECT * FROM checks WHERE device_id=$1 AND check_type='automatic_clock' ORDER BY id DESC LIMIT 2",[row.device_id])).rows.reverse();
  if(checks.length!==2||!row.last_check_id||String(checks[1].id)!==String(row.last_check_id))continue;
  const latest=checks[1],age=now-new Date(latest.finished_at),gap=new Date(latest.finished_at)-new Date(checks[0].finished_at);
  if(age<0||age>CLOCK_MAX_GAP_SECONDS*1000||gap<=0||gap>CLOCK_MAX_GAP_SECONDS*1000||checks.some(c=>c.details.state!=='verified'||c.details.target_signature!==signature||!c.details.server_reference?.synchronized))continue;
  let state={...row.rule_state,clock_policy:CLOCK_POLICY,warning_streak:0,critical_streak:0,normal_streak:0,warning_only_streak:0,checked_at:null,target_signature:signature,timezone:{...row.rule_state.timezone,clock_policy:CLOCK_POLICY,warning_streak:0,critical_streak:0,normal_streak:0,warning_only_streak:0,checked_at:null,target_signature:signature}};
  for(const c of checks)state=clockTransition(state,reassessClock(c.details),c.finished_at,signature);
  const o=reassessClock(latest.details),options={at:now.toISOString(),actor:'administrator',reconciliation:true};
  const clockEvent=await saveIncident(client,latest,o,state,'clock',options),zoneEvent=await saveIncident(client,latest,o,state.timezone,'timezone',options);
  await client.query('UPDATE device_clock_monitoring SET rule_state=$2,details=$3 WHERE device_id=$1',[row.device_id,state,o]);
  results.push({device_id:row.device_id,source_checks:checks.map(c=>c.id),confirmed_level:state.confirmed_level,zone_confirmed_level:state.timezone.confirmed_level,resolved:clockEvent==='recovered',clock_event:clockEvent,zone_event:zoneEvent});
 }
 return results;
}

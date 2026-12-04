import {clockTransition} from './clock.js';
const description=(o,at)=>o.state==='verified'?'Hora DVR: '+o.dvr_time+'; hora servidor: '+o.server_time+'; diferencia DVR − servidor: '+o.difference_seconds+' s; comprobación: '+at+'.':'Hora no verificable.';
export async function saveClockObservation(client,check,targetSignature){
 const row=(await client.query('SELECT * FROM device_clock_monitoring WHERE device_id=$1 FOR UPDATE',[check.device_id])).rows[0];
 if(!row||row.last_check_id&&BigInt(row.last_check_id)>=BigInt(check.id))return;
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
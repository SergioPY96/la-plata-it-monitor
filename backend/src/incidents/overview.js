import {clockView} from '../diagnostics/clock.js';
import {createHash} from 'node:crypto';
import {targetIdentity} from '../diagnostics/targets.js';
import {recordingPolicySignature} from '../diagnostics/recording-health.js';
export function recordingVerification(row,now=new Date()){
 const details=row.details||{},policy={time_basis:row.time_basis||'protocol',time_basis_reference:row.time_basis_reference||null,mode:row.mode||'motion',gap_minutes:row.gap_minutes||60,overrides:(row.overrides||[]).map(o=>({number:o.number,mode:o.mode,gap_minutes:o.gap_minutes}))};
 const target=createHash('sha256').update(targetIdentity({deviceId:String(row.device_id),ip:row.ip_address,port:row.port,protocol:row.protocol})).digest('hex');
 const finished=row.finished_at?new Date(row.finished_at):null,age=finished?(now-finished)/1000:null;
 const matches=details.target_signature===target&&details.policy_signature===recordingPolicySignature(policy);
 const fresh=Number.isFinite(age)&&age>=0&&age<=Math.max(120,Number(row.interval_seconds||3600)*2+30);
 const channels=Array.isArray(details.channels)?details.channels:[];
 const verifiable=!!row.finished_at&&matches&&fresh&&channels.length>0&&['normal','query_limit'].includes(details.category);
 const partial=details.category==='query_limit'||channels.some(c=>c.search_complete!==true||!c.recording_health||c.recording_health.state==='unverified');
 return {device_id:row.device_id,device_name:row.device_name,branch_number:row.branch_number,ip_address:row.ip_address,enabled:row.enabled===true,
  mode:row.mode||'unknown',check_id:row.check_id||null,observed_at:row.finished_at||null,age_seconds:Number.isFinite(age)?Math.floor(age):null,
  configuration_matches:matches,fresh,category:details.category||null,
  state:!row.enabled?'disabled':!row.check_id?'never_checked':!row.finished_at?'incomplete':!matches?'configuration_changed':!fresh?'stale':!verifiable?'unverified':partial?'partial':'verified',
  channels:channels.map(c=>({number:c.number,state:verifiable?c.recording_health?.state||'unverified':'unverified',
   mode:c.recording_health?.mode||row.mode||'unknown',search_complete:c.search_complete===true,
   absence_is_failure:verifiable&&c.recording_health?.state==='gap_confirmed'&&c.recording_health?.absence_is_failure===true,
   last_recording_end_at:c.last_recording_end_at||null})).slice(0,1024)};
}
const summarySql=`SELECT count(*)::int AS active_incidents,count(DISTINCT b.number)::int AS branches_affected,
 count(DISTINCT d.id) FILTER(WHERE i.problem_type='connection' AND d.device_type IN ('dvr','nvr'))::int AS dvrs_offline,
 count(DISTINCT d.id) FILTER(WHERE i.problem_type='hdd')::int AS hdd_errors,
 count(*) FILTER(WHERE i.problem_type='signal')::int AS cameras_no_signal,
 count(*) FILTER(WHERE i.problem_type='recording')::int AS recording_problems,
 count(*) FILTER(WHERE i.status='acknowledged')::int AS acknowledged
 FROM incidents i JOIN devices d ON d.id=i.device_id JOIN branches b ON b.id=d.branch_id
 WHERE i.origin='automatic' AND i.status<>'resolved' AND d.lifecycle_status='active'`;
const recordingsSql=`SELECT d.id AS device_id,d.name AS device_name,b.number AS branch_number,host(d.ip_address) AS ip_address,d.port,d.protocol,
 r.enabled,r.interval_seconds,r.mode,r.gap_minutes,r.time_basis,r.time_basis_reference,
 c.id AS check_id,c.finished_at,c.details,
 COALESCE((SELECT jsonb_agg(jsonb_build_object('number',ch.channel_number,'mode',e.mode,'gap_minutes',e.gap_minutes) ORDER BY ch.channel_number)
 FROM channel_recording_expectations e JOIN dvr_channels ch ON ch.id=e.channel_id WHERE e.device_id=d.id),'[]'::jsonb) AS overrides
 FROM devices d JOIN branches b ON b.id=d.branch_id LEFT JOIN device_recording_monitoring r ON r.device_id=d.id
 LEFT JOIN LATERAL(SELECT id,finished_at,details FROM checks WHERE device_id=d.id AND check_type='automatic_recordings' ORDER BY started_at DESC,id DESC LIMIT 1)c ON true
 WHERE d.lifecycle_status='active' AND d.device_type IN ('dvr','nvr') ORDER BY b.number,d.id LIMIT 201`;
export function createAlertOverview(database,{now=()=>new Date()}={}){
 return async()=>{
  const client=await database.connect();
  try{
   await client.query('BEGIN ISOLATION LEVEL REPEATABLE READ READ ONLY');
   const summary=(await client.query(summarySql)).rows[0];
   const recordings=(await client.query(recordingsSql)).rows;
   const hasClock=(await client.query("SELECT to_regclass('device_clock_monitoring') IS NOT NULL AS available")).rows[0]?.available;
   const clocks=hasClock?(await client.query(`SELECT d.id AS device_id,d.name AS device_name,host(d.ip_address) AS ip_address,d.port,d.protocol,d.adapter_key,d.manufacturer,b.number AS branch_number,
    d.enabled AS device_enabled,b.enabled AS branch_enabled,g.enabled AS global_enabled,c.next_due_at,c.last_outcome,c.details,c.rule_state,k.finished_at AS checked_at,
    c.last_valid_observed_at,c.last_valid_check_id,c.last_http_attempt_at
    FROM devices d JOIN branches b ON b.id=d.branch_id CROSS JOIN monitoring_control g LEFT JOIN device_clock_monitoring c ON c.device_id=d.id LEFT JOIN checks k ON k.id=c.last_check_id
    WHERE g.id=1 AND d.device_type='dvr' AND d.lifecycle_status='active' ORDER BY b.number,d.id LIMIT 201`)).rows:[];
   const pending=(await client.query(`SELECT s.device_id,d.name AS device_name,host(d.ip_address) AS ip_address,b.number AS branch_number,s.problem_type,c.channel_number,k.finished_at AS observed_at,
    count(*) OVER()::int AS total FROM incident_rules_state s JOIN devices d ON d.id=s.device_id JOIN branches b ON b.id=d.branch_id
    JOIN checks k ON k.id=s.last_check_id LEFT JOIN dvr_channels c ON c.id=s.channel_id
    WHERE s.failure_streak=1 AND d.lifecycle_status='active' AND d.enabled AND b.enabled
    AND NOT EXISTS(SELECT 1 FROM incidents i WHERE i.device_id=s.device_id AND i.problem_type=s.problem_type AND i.channel_id IS NOT DISTINCT FROM s.channel_id AND i.origin='automatic' AND i.status<>'resolved')
    ORDER BY b.number,d.id,c.channel_number LIMIT 200`)).rows;
   await client.query('COMMIT');const at=now();
   return {generated_at:at.toISOString(),read_only:true,network_requests:0,summary:{...summary,pending_confirmations:pending[0]?.total||0},
    clock_verifications:clocks.slice(0,200).map(r=>clockView(r,at)),clock_verifications_has_more:clocks.length>200,
    recording_verifications:recordings.slice(0,200).map(r=>recordingVerification(r,at)),recording_verifications_has_more:recordings.length>200,
    pending_confirmations:pending.map(({total,...row})=>row),pending_confirmations_has_more:(pending[0]?.total||0)>pending.length};
  }catch(error){await client.query('ROLLBACK').catch(()=>{});throw error;}finally{client.release();}
 };
}

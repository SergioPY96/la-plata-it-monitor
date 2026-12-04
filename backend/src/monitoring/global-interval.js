import {createHash,randomUUID} from 'node:crypto';
import {DiagnosticError} from '../diagnostics/errors.js';
import {monitoringSecurityCheck} from './control.js';
import fs from 'node:fs';import path from 'node:path';import {fileURLToPath} from 'node:url';
const KIND='global_dvr_interval_v1',INTERVALS=[300,600,900];
const scope=`SELECT d.id,b.number AS branch_number,d.name,m.interval_seconds,m.next_due_at,m.check_method
 FROM devices d JOIN branches b ON b.id=d.branch_id JOIN device_monitoring m ON m.device_id=d.id
 WHERE d.device_type='dvr' AND d.lifecycle_status='active' AND d.enabled AND b.enabled
 AND (m.check_method IN ('tcp_connect','icmp_echo') OR m.check_method='isapi' AND d.manufacturer ILIKE '%hikvision%') ORDER BY b.number,d.id`;
const fingerprint=rows=>createHash('sha256').update(JSON.stringify(rows.map(r=>[String(r.id),r.branch_number,r.name,r.interval_seconds,r.check_method]))).digest('hex');
const invalid=message=>new DiagnosticError('configuration',message,400);
export async function nativeIntervalCapacity({interval_seconds}){
 // A server administrator installs a root-owned receipt after an isolated native test.
 // Neither a browser parameter nor a stored client preference can approve capacity.
 try{const file=process.env.GLOBAL_INTERVAL_CAPACITY_FILE;if(process.platform!=='linux'||!/^v24\./.test(process.version)||!file||!path.isAbsolute(file))return false;
 let p=file;for(;;){const s=fs.lstatSync(p);if(s.isSymbolicLink()||s.uid!==0||(s.mode&0o022))return false;const parent=path.dirname(p);if(parent===p)break;p=parent;}
 const stat=fs.statSync(file);if(!stat.isFile()||stat.size>16384)return false;const proof=JSON.parse(fs.readFileSync(file,'utf8')),age=Date.now()-Date.parse(proof.validated_at);
 if(proof.version!==1||proof.passed!==true||proof.node_major!==24||proof.postgres_major!==16||proof.dvrs<65||!proof.intervals?.includes(interval_seconds)||proof.max_concurrency!==2||proof.network_isolated!==true||!Number.isFinite(age)||age<0||age>86400000||!Number.isFinite(proof.max_pending)||proof.max_pending>10||!Number.isFinite(proof.p95_lateness_seconds)||proof.p95_lateness_seconds>30||!Number.isFinite(proof.max_lateness_seconds)||proof.max_lateness_seconds>60||proof.ending_pending!==0||!Number.isFinite(proof.duration_seconds)||proof.duration_seconds<3600)return false;
 if(proof.host_sha256!==createHash('sha256').update(fs.readFileSync('/etc/machine-id')).digest('hex'))return false;
 for(const file of ['global-interval.js','service.js']){const source=fileURLToPath(new URL(file,import.meta.url));if(proof.code_sha256?.[file]!==createHash('sha256').update(fs.readFileSync(source)).digest('hex'))return false;}return true;
 }catch{return false;}
}
export function validateGlobalInterval(body,apply=false){const keys=apply?['interval_seconds','preview_hash','confirm']:['interval_seconds'];if(!body||Array.isArray(body)||Object.keys(body).length!==keys.length||Object.keys(body).some(k=>!keys.includes(k))||!INTERVALS.includes(body.interval_seconds)||apply&&(body.confirm!=='APPLY_GLOBAL_DVR_INTERVAL'||!/^[a-f0-9]{64}$/.test(body.preview_hash||'')))throw invalid('Seleccione 5, 10 o 15 minutos y confirme el alcance vigente.');return body;}
// Conservative forecast: 65 DVR, independent clocks and hourly recordings on all 65.
export function intervalCapacity(interval,observations,otherJobsPerHour=0){
 const expected=['automatic_isapi','automatic_clock','automatic_recordings'];
 const p=Object.fromEntries(observations.map(x=>[x.check_type,Number(x.p95_ms)]));
 const complete=expected.every(k=>Number.isFinite(p[k])&&p[k]>0);
 const durations=Object.fromEntries(expected.map(k=>[k,((p[k]||0)/1000+.2)*1.5]));
 const jobs={diagnostic:65*3600/interval,clock:65*12,recordings:65,other_connectivity:otherJobsPerHour};
 const slotSeconds=jobs.diagnostic*durations.automatic_isapi+jobs.clock*durations.automatic_clock+jobs.recordings*durations.automatic_recordings+otherJobsPerHour*3.3;
 const utilization=slotSeconds/7200;
 return {scope_dvrs:65,jobs_per_hour:jobs,slot_seconds_per_hour:slotSeconds,slot_utilization:utilization,dispatch_utilization:(jobs.diagnostic+jobs.clock+jobs.recordings+otherJobsPerHour)/3600,recording_utilization:65*durations.automatic_recordings/3600,duration_seconds:durations,estimated_safe:complete&&Number.isFinite(otherJobsPerHour)&&otherJobsPerHour>=0&&utilization<=.5&&65*durations.automatic_recordings<=1800,reason:!complete?'missing_history':utilization>.5?'insufficient_headroom':65*durations.automatic_recordings>1800?'recording_headroom':'estimate_only',not_a_native_load_test:true};
}
export function createGlobalIntervals(database,{securityCheck=monitoringSecurityCheck,now=()=>Date.now(),batchSize=5,batchDelayMs=60000,capacityValidation=nativeIntervalCapacity}={}){
 const instance=randomUUID();let nextPoll=0,pending;
 const latest=async c=>(await c.query("SELECT id,details FROM monitoring_audit WHERE action='device_config' AND device_id IS NULL AND details->>'kind'=$1 ORDER BY id DESC LIMIT 1",[KIND])).rows[0]||null;
 const backlog=async c=>(await c.query(`SELECT count(*)::int AS due,coalesce(max(extract(epoch FROM now()-q.due)),0)::float AS oldest_seconds FROM (
 SELECT least(m.next_due_at,coalesce(c.next_due_at,'infinity'),CASE WHEN r.enabled THEN r.next_due_at ELSE 'infinity' END) due
 FROM devices d JOIN branches b ON b.id=d.branch_id JOIN device_monitoring m ON m.device_id=d.id
 LEFT JOIN device_clock_monitoring c ON c.device_id=d.id LEFT JOIN device_recording_monitoring r ON r.device_id=d.id
 WHERE d.enabled AND b.enabled AND d.lifecycle_status='active' AND (m.lease_until IS NULL OR m.lease_until<=now()))q WHERE q.due<now()`)).rows[0];
 async function preview(body){validateGlobalInterval(body);const rows=(await database.query(scope)).rows;
 const observations=(await database.query("SELECT check_type,percentile_cont(.95) WITHIN GROUP(ORDER BY latency_ms) AS p95_ms FROM checks WHERE started_at>now()-interval '24 hours' AND finished_at IS NOT NULL AND check_type IN ('automatic_isapi','automatic_clock','automatic_recordings') GROUP BY check_type")).rows;
 const others=Number((await database.query("SELECT coalesce(sum(3600.0/m.interval_seconds),0) AS jobs FROM device_monitoring m JOIN devices d ON d.id=m.device_id JOIN branches b ON b.id=d.branch_id WHERE d.device_type<>'dvr' AND d.lifecycle_status='active' AND d.enabled AND b.enabled AND m.check_method IN ('tcp_connect','icmp_echo')")).rows[0].jobs);
 const capacity=intervalCapacity(body.interval_seconds,observations,others),queue=await backlog(database);
 const validation=await capacityValidation({interval_seconds:body.interval_seconds,capacity});
 return {interval_seconds:body.interval_seconds,affected_count:rows.length,changed_count:rows.filter(r=>r.interval_seconds!==body.interval_seconds).length,devices:rows,preview_hash:fingerprint(rows),capacity:{...capacity,native_validation:validation===true,can_apply:capacity.estimated_safe&&validation===true&&queue.oldest_seconds<=30},backlog:queue,batch_size:batchSize,batch_delay_seconds:batchDelayMs/1000,clock_interval_seconds:300,recording_intervals_changed:false};}
 async function tx(work){const c=await database.connect();try{await c.query('BEGIN');await c.query("SELECT pg_advisory_xact_lock(hashtextextended('global-dvr-interval',0))");const out=await work(c);await c.query('COMMIT');return out;}catch(e){await c.query('ROLLBACK').catch(()=>{});throw e;}finally{c.release();}}
 async function save(c,state){return (await c.query("INSERT INTO monitoring_audit(action,instance_id,enabled,details) VALUES('device_config',$1,(SELECT enabled FROM monitoring_control WHERE id=1),$2) RETURNING id",[instance,state])).rows[0].id;}
 async function status(){const row=await latest(database);return {operation:row?publicState(row.details):null};}
 function publicState(s){return {id:s.operation_id,phase:s.phase,interval_seconds:s.interval_seconds,total:s.before.length,applied:s.applied.length,remaining:s.before.length-s.cursor,conflicts:s.conflicts||[],next_batch_at:s.next_batch_at,reason:s.reason||null,reversible:s.applied.length>0&&s.phase!=='reverted'};}
 async function apply(body){validateGlobalInterval(body,true);await securityCheck();const plan=await preview({interval_seconds:body.interval_seconds});if(!plan.capacity.can_apply)throw new DiagnosticError('configuration','Falta validación nativa de capacidad vigente o margen seguro; no se modificaron intervalos.',409);
 return tx(async c=>{const previous=await latest(c);if(previous&&['running','paused'].includes(previous.details.phase))throw new DiagnosticError('busy','Existe una modificación global en curso.',409);const rows=(await c.query(scope+' FOR UPDATE OF d,m')).rows;if(fingerprint(rows)!==body.preview_hash)throw new DiagnosticError('configuration','El inventario cambió; vuelva a consultar el alcance.',409);
 const auditFloor=(await c.query('SELECT coalesce(max(id),0)::text AS id FROM monitoring_audit')).rows[0].id;
 const state={kind:KIND,operation_id:randomUUID(),phase:rows.length?'running':'completed',interval_seconds:body.interval_seconds,before:rows,cursor:0,applied:[],conflicts:[],audit_floor:auditFloor,created_at:new Date(now()).toISOString(),next_batch_at:new Date(now()).toISOString(),confirmation:body.confirm};await save(c,state);return {operation:publicState(state)};});}
 async function advance(){await securityCheck();return tx(async c=>{const record=await latest(c);if(!record||!['running','paused'].includes(record.details.phase))return;const s=record.details;if(now()<Date.parse(s.next_batch_at))return;
 if(now()-Date.parse(s.created_at)>1800000){s.phase='stopped';s.reason='observation_window_expired';await save(c,s);return;}
 const q=await backlog(c);if(q.oldest_seconds>30||q.due>2){s.phase='paused';s.reason='backlog';s.next_batch_at=new Date(now()+batchDelayMs).toISOString();await save(c,s);return;}
 s.phase='running';s.reason=null;const batch=s.before.slice(s.cursor,s.cursor+batchSize);
 for(const old of batch){await c.query('SELECT d.id FROM devices d JOIN device_monitoring m ON m.device_id=d.id WHERE d.id=$1 FOR UPDATE OF d,m',[old.id]);if((await c.query("SELECT 1 FROM monitoring_audit WHERE device_id=$1 AND action='device_config' AND id>$2 LIMIT 1",[old.id,s.audit_floor])).rowCount){s.conflicts.push(String(old.id));continue;}const changed=await c.query(`UPDATE device_monitoring m SET interval_seconds=$2,next_due_at=now()+make_interval(secs=>$3::double precision)
 FROM devices d,branches b WHERE m.device_id=$1 AND d.id=m.device_id AND b.id=d.branch_id AND d.enabled AND b.enabled AND d.lifecycle_status='active' AND d.device_type='dvr' AND m.interval_seconds=$4 AND m.check_method=$5 AND (m.lease_until IS NULL OR m.lease_until<=now()) RETURNING m.device_id`,[old.id,s.interval_seconds,1+((Number(old.id)*7919+Math.floor(now()/1000))%s.interval_seconds),old.interval_seconds,old.check_method]);
  if(changed.rowCount)s.applied.push({id:String(old.id),previous_interval:old.interval_seconds,applied_at:new Date(now()).toISOString()});else s.conflicts.push(String(old.id));}
 s.cursor+=batch.length;s.next_batch_at=new Date(now()+batchDelayMs).toISOString();if(s.cursor>=s.before.length)s.phase='completed';await save(c,s);});}
 async function revert(id,body){if(!body||Object.keys(body).length!==1||body.confirm!=='REVERT_GLOBAL_DVR_INTERVAL')throw invalid('Confirme la reversión.');await securityCheck();return tx(async c=>{const row=await latest(c);if(!row||row.details.operation_id!==id)throw new DiagnosticError('configuration','La operación ya no es la última; revise el historial.',409);const s=row.details;if(s.phase==='reverted')return {operation:publicState(s)};
 for(const old of s.applied){await c.query('SELECT d.id FROM devices d JOIN device_monitoring m ON m.device_id=d.id WHERE d.id=$1 FOR UPDATE OF d,m',[old.id]);const newer=await c.query("SELECT 1 FROM monitoring_audit WHERE device_id=$1 AND action='device_config' AND id>$2 LIMIT 1",[old.id,s.audit_floor]);if(newer.rowCount){s.conflicts.push(old.id);continue;}
 if((await c.query('SELECT 1 FROM device_monitoring WHERE device_id=$1 AND lease_until>now()',[old.id])).rowCount)throw new DiagnosticError('busy','Hay un equipo en comprobación; reintente la reversión sin interrumpirlo.',409);
 const changed=await c.query("UPDATE device_monitoring SET interval_seconds=$2,next_due_at=now()+make_interval(secs=>$3::double precision) WHERE device_id=$1 AND interval_seconds=$4 AND (lease_until IS NULL OR lease_until<=now()) RETURNING device_id",[old.id,old.previous_interval,1+(Number(old.id)*7919%old.previous_interval),s.interval_seconds]);if(!changed.rowCount)s.conflicts.push(old.id);}
 s.phase='reverted';s.reason=s.conflicts.length?'individual_changes_preserved':null;await save(c,s);return {operation:publicState(s)};});}
 function poll(){if(pending||now()<nextPoll)return pending;nextPoll=now()+10000;pending=advance().catch(()=>{}).finally(()=>{pending=null;});return pending;}
 return {preview,apply,status,revert,poll};
}

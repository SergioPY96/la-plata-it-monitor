// Whitelisted lifecycle metadata only. Never record SQL, error messages or targets.
export const traceReason=value=>['busy','interrupted','authentication','authentication_cooldown','security_unavailable','target_not_authorized','device_error','database_unavailable','lease_expired','not_executed','unverifiable'].includes(value)?value:'device_error';
export async function beginExecution(client,job,instance){
  await client.query(`INSERT INTO monitoring_executions(claim_token,device_id,instance_id,kind,scheduled_at)
    VALUES($1,$2,$3,$4,$5)`,[job.claim_token,job.device_id,instance,job.claimed_kind||'diagnostic',job.scheduled_at]);
}
export async function startExecution(database,job){
  await database.query(`UPDATE monitoring_executions SET started_at=clock_timestamp(),outcome='running',
    scheduler_delay_ms=GREATEST(0,extract(epoch FROM(clock_timestamp()-scheduled_at))*1000)
    WHERE claim_token=$1 AND finished_at IS NULL`,[job.claim_token]);
}
export async function finishExecution(client,job,{checkId,outcome,category,details}){
  const request=details?.real_device_query;
  await client.query(`UPDATE monitoring_executions SET finished_at=clock_timestamp(),
    duration_ms=CASE WHEN started_at IS NOT NULL THEN GREATEST(0,extract(epoch FROM(clock_timestamp()-started_at))*1000) END,
    outcome=$2,reason=$3,check_id=$4,real_device_query=$5,request_count=$6 WHERE claim_token=$1 AND finished_at IS NULL`,
    [job.claim_token,checkId?'completed':outcome==='busy'||outcome==='paused'?'not_started':'error',details?.reason==='authentication_cooldown'?'authentication_cooldown':category?traceReason(category):null,checkId,request===true?true:request===false?false:outcome==='busy'||outcome==='paused'?false:null,Number.isInteger(details?.request_count)?details.request_count:null]);
}
export async function recoverExecutions(client){
  // The caller holds the global control lock. An unfinished lease may have
  // committed a result before its final schedule update; reconcile, don't rerun.
  const rows=(await client.query(`SELECT m.device_id,m.claim_token,m.claimed_kind,e.scheduled_at,
      (SELECT c.id FROM checks c WHERE c.device_id=m.device_id
        AND c.details ? 'monitoring_claim_token'
        AND c.details->>'monitoring_claim_token'=m.claim_token::text AND c.finished_at IS NOT NULL
        AND c.check_type IN('automatic_clock','automatic_isapi','automatic_recordings','automatic_tcp','automatic_icmp')
        ORDER BY c.id DESC LIMIT 1) AS check_id
    FROM device_monitoring m JOIN monitoring_executions e USING(claim_token)
    WHERE m.lease_until<=now() FOR UPDATE OF m`)).rows;
  for(const row of rows){
    const details=row.check_id?(await client.query('SELECT details FROM checks WHERE id=$1 AND device_id=$2',[row.check_id,row.device_id])).rows[0]?.details:null;
    await client.query(`UPDATE monitoring_executions SET finished_at=clock_timestamp(),outcome=$2,reason='lease_expired',
      check_id=$3,real_device_query=$4,request_count=$5
      WHERE claim_token=$1 AND finished_at IS NULL`,[row.claim_token,row.check_id?'completed':'abandoned',row.check_id,typeof details?.real_device_query==='boolean'?details.real_device_query:null,Number.isInteger(details?.request_count)?details.request_count:null]);
    if(!row.check_id){
      const table=row.claimed_kind==='clock'?'device_clock_monitoring':row.claimed_kind==='recordings'?'device_recording_monitoring':'device_monitoring';
      await client.query(`UPDATE ${table} SET next_due_at=LEAST(next_due_at,now()+interval '5 seconds') WHERE device_id=$1`,[row.device_id]);
    }else{
      const table=row.claimed_kind==='clock'?'device_clock_monitoring':row.claimed_kind==='recordings'?'device_recording_monitoring':'device_monitoring';
      await client.query(`UPDATE ${table} SET last_check_id=$2,last_outcome='completed' WHERE device_id=$1`,[row.device_id,row.check_id]);
    }
    await client.query("UPDATE device_monitoring SET claim_token=NULL,claimed_revision=NULL,lease_until=NULL,claimed_kind='diagnostic' WHERE device_id=$1 AND claim_token=$2",[row.device_id,row.claim_token]);
  }
}

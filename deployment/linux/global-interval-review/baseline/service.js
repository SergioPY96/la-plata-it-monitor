import {CLOCK_INTERVAL_SECONDS} from '../diagnostics/clock.js';
import {randomUUID} from 'node:crypto';
import {createConnectivityService} from './tcp-service.js';
import {DiagnosticError} from '../diagnostics/errors.js';
import {createDiagnosticService} from '../diagnostics/service.js';
import {monitoringSecurityCheck,readMonitoringControl,safeMonitoringReason} from './control.js';
export const DEFAULT_INTERVAL_SECONDS = 900;
export const GLOBAL_DIAGNOSTIC_CONCURRENCY = 2;
export function monitoringInput(body, device = false) {
  const keys = device ? ['confirm','enabled','interval_seconds','check_method'] : ['confirm','enabled'];
  if (!body || typeof body !== 'object' || Array.isArray(body) || Object.keys(body).some(key => !keys.includes(key)) ||
      body.check_method!==undefined&&!['isapi','tcp_connect','icmp_echo'].includes(body.check_method) || body.confirm !== 'CONFIGURE_MONITORING' || typeof body.enabled !== 'boolean' ||
      device && (!Number.isInteger(body.interval_seconds) || body.interval_seconds < 60 || body.interval_seconds > 86400)) {
    throw new DiagnosticError('configuration', 'Confirme la configuración; el intervalo debe ser de 60 a 86400 segundos.', 400);
  }
  return body;
}


export function createMonitoringService(database,{diagnosticService=createDiagnosticService(database),heartbeatMs=1000,
  securityCheck=monitoringSecurityCheck,connectivityService=createConnectivityService(database,{securityCheck}),dispatchSpacingMs=1000,startupDelayMs=10000,maxConcurrentChecks=2}={}) {
  if(!Number.isInteger(maxConcurrentChecks)||maxConcurrentChecks<1||maxConcurrentChecks>GLOBAL_DIAGNOSTIC_CONCURRENCY)throw new DiagnosticError('configuration','La concurrencia debe ser de uno o dos diagnósticos.');
  const jobs=new Set(),controllers=new Set();
  const abortAll=()=>{for(const controller of controllers)controller.abort();};
  const instanceId=randomUUID(),processStartedAt=new Date().toISOString();
  let timer,dispatching,stopped=false,runtimeChange=Promise.resolve(),bootAudited=false,readyAfter=Infinity,workerError=null,pendingBlock=null,lastAudited=null;
  let cache={enabled:null,status:'starting',reason:null,revision:null,activated_at:null,paused_at:null,last_sync_at:null};
  function runtime(){
    const stale=cache.last_sync_at&&Date.now()-new Date(cache.last_sync_at)>Math.max(30000,heartbeatMs*3);
    const reason=workerError||(stale?'configuration_stale':cache.reason);
    const status=stopped?'stopped':reason?'blocked':cache.status;
    return {...cache,status,reason,error:reason,active:status==='active',instance_id:instanceId,in_flight:!!dispatching||jobs.size>0,in_flight_count:jobs.size,concurrency_limit:maxConcurrentChecks,global_concurrency_limit:GLOBAL_DIAGNOSTIC_CONCURRENCY,dispatch_spacing_seconds:dispatchSpacingMs/1000,
      persistent:true,restart_requires_activation:false,heartbeat_seconds:heartbeatMs/1000};
  }
  async function inspect(){
    try{
      const row=await readMonitoringControl(database);
      cache={...cache,...row,status:row.enabled?'active':row.paused_at?'paused':'disabled',reason:null,last_sync_at:new Date().toISOString()};
      if(row.enabled)await securityCheck();else abortAll();
    }catch(error){cache={...cache,status:'blocked',reason:safeMonitoringReason(error)};abortAll();}
    return runtime();
  }
  async function getRuntime(){await inspect();return runtime();} // Consulta sin auditoría/escrituras ni despacho.
  async function audit(client,action,enabled,branch=null,device=null,interval=null,details={}){
    await client.query('INSERT INTO monitoring_audit(action,instance_id,branch_id,device_id,enabled,interval_seconds,details) VALUES($1,$2,$3,$4,$5,$6,$7)',[action,instanceId,branch,device,enabled,interval,details]);
  }
  async function transaction(work){
    const client=await database.connect();
    try{await client.query('BEGIN ISOLATION LEVEL READ COMMITTED');const result=await work(client);await client.query('COMMIT');return result;}
    catch(error){await client.query('ROLLBACK').catch(()=>{});throw error;}finally{client.release();}
  }
  async function synchronize(){
    await inspect();
    const desired=cache.status;
    const key=desired+':'+(cache.reason||'');
    if(desired==='blocked'&&cache.reason==='database_unavailable'){pendingBlock||={reason:cache.reason,observed_at:new Date().toISOString()};return runtime();}
    try{
      if(!bootAudited){await audit(database,'runtime_restart',cache.enabled===true,null,null,null,{status:desired,revision:cache.revision,process_started_at:processStartedAt});bootAudited=true;readyAfter=performance.now()+startupDelayMs;}
      if(pendingBlock){await audit(database,'runtime_blocked',cache.enabled===true,null,null,null,pendingBlock);pendingBlock=null;lastAudited='blocked:database_unavailable';}
      if(key!==lastAudited){
        if(desired==='blocked')await audit(database,'runtime_blocked',cache.enabled===true,null,null,null,{reason:cache.reason});
        else if(lastAudited?.startsWith('blocked:'))await audit(database,'runtime_recovered',cache.enabled===true,null,null,null,{status:desired,revision:cache.revision});
        else if(desired==='active'&&lastAudited===null)await audit(database,'runtime_restore',true,null,null,null,{revision:cache.revision});
        lastAudited=key;
      }
      workerError=null;
    }catch{workerError='database_unavailable';pendingBlock||={reason:workerError,observed_at:new Date().toISOString()};abortAll();}
    return runtime();
  }
  async function configureBranch(number, body) {
    monitoringInput(body);
    return transaction(async client => {
      const branch = (await client.query('UPDATE branches SET enabled=$2 WHERE number=$1 RETURNING id,number,enabled',[number,body.enabled])).rows[0];
      if (!branch) throw new DiagnosticError('configuration','Sucursal no encontrada.',404);
      await audit(client,'branch_config',body.enabled,branch.id);
      return { branch };
    });
  }
  async function configureDevice(id, body) {
    monitoringInput(body,true);
    // Valida permisos/credenciales/CA sin realizar consultas ISAPI. Se revalida al ejecutar.
    const checkMethod=body.check_method||(await database.query('SELECT check_method FROM device_monitoring WHERE device_id=$1',[id])).rows[0]?.check_method||'isapi';
    if(body.enabled)await (checkMethod!=='isapi'?connectivityService:diagnosticService).validateMonitoring(id,{check_method:checkMethod});
    return transaction(async client => {
      const device = (await client.query("SELECT id,branch_id,lifecycle_status,device_type,manufacturer FROM devices WHERE id=$1 FOR UPDATE",[id])).rows[0];
      if (!device) throw new DiagnosticError('configuration','Dispositivo no encontrado.',404);
      if (body.enabled && (device.lifecycle_status !== 'active' || checkMethod==='isapi'&&(device.device_type !== 'dvr' || !/hikvision/i.test(device.manufacturer || ''))))
        throw new DiagnosticError('configuration','Solo se admiten DVR Hikvision activos.',409);
      await client.query('UPDATE devices SET enabled=$2 WHERE id=$1',[id,body.enabled]);
      // No adelantar un vencimiento/lease al repetir la configuración, ni tras un reinicio.
      await client.query('INSERT INTO device_monitoring(device_id,interval_seconds,next_due_at,check_method) VALUES($1,$2::int,now()+make_interval(secs=>$2::int),$3) ON CONFLICT(device_id) DO UPDATE SET interval_seconds=$2,check_method=$3',[id,body.interval_seconds,checkMethod]);
      await audit(client,'device_config',body.enabled,device.branch_id,id,body.interval_seconds);
      return { device_id: id, enabled: body.enabled, interval_seconds: body.interval_seconds,check_method:checkMethod };
    });
  }

  async function status(id){
    const state=await getRuntime();
    const row=(await database.query(`SELECT d.id AS device_id,d.enabled AS device_enabled,b.enabled AS branch_enabled,b.number AS branch_number,
      d.lifecycle_status,(m.device_id IS NOT NULL) AS configured,COALESCE(m.interval_seconds,900) AS interval_seconds,COALESCE(m.check_method,'isapi') AS check_method,m.next_due_at,m.last_attempt_at,m.lease_until,m.last_outcome,m.last_error_category,
      c.id AS last_check_id,c.finished_at AS last_checked_at,c.status AS last_status
      FROM devices d JOIN branches b ON b.id=d.branch_id LEFT JOIN device_monitoring m ON m.device_id=d.id
      LEFT JOIN checks c ON c.id=m.last_check_id WHERE d.id=$1`,[id])).rows[0];
    if(!row)throw new DiagnosticError('configuration','Dispositivo no encontrado.',404);
    return {runtime:state,monitoring:{...row,effective:state.active&&row.configured&&row.device_enabled&&row.branch_enabled&&row.lifecycle_status==='active'&&!['security_unavailable','target_not_authorized'].includes(row.last_error_category)}};
  }
  function setRuntime(enabled){
    if(typeof enabled!=='boolean')return Promise.reject(new DiagnosticError('configuration','Habilitación no válida.',400));
    if(!enabled)abortAll();
    const change=runtimeChange.then(async()=>{
      if(stopped)throw new DiagnosticError('configuration','El programador se está deteniendo.',409);
      try{
        if(enabled)await securityCheck();
        await transaction(async client=>{
          const row=(await client.query(`UPDATE monitoring_control SET enabled=$1,revision=revision+1,
            activated_at=CASE WHEN $1 THEN now() ELSE activated_at END,paused_at=CASE WHEN $1 THEN NULL ELSE now() END,
            updated_at=now(),next_dispatch_at=GREATEST(next_dispatch_at,now()+make_interval(secs=>$2::double precision)) WHERE id=1 RETURNING revision`,[enabled,startupDelayMs/1000])).rows[0];
          if(!row)throw new DiagnosticError('configuration_unavailable','Aplique la migración de configuración persistente.',503);
          await audit(client,enabled?'runtime_activate':'runtime_pause',enabled,null,null,null,{revision:row.revision,persistent:true});
        });
        if(!enabled)abortAll();
        await synchronize();return {runtime:runtime()};
      }catch(error){cache={...cache,status:'blocked',reason:safeMonitoringReason(error)};abortAll();throw new DiagnosticError(cache.reason,'No se pudo guardar la habilitación persistente de forma segura.',503);}
    });
    runtimeChange=change.catch(()=>{});return change;
  }
  async function claim(){
    return transaction(async client=>{
      // Bloqueo global antes de contar leases: cada sentencia ve los reclamos ya confirmados.
      const control=(await client.query('SELECT id FROM monitoring_control WHERE id=1 FOR UPDATE')).rows[0];
      if(!control)return null;
      const occupied=Number((await client.query('SELECT count(*)::int n FROM device_monitoring WHERE lease_until>now()')).rows[0].n);
      if(occupied>=GLOBAL_DIAGNOSTIC_CONCURRENCY)return null;
      const permit=(await client.query(`UPDATE monitoring_control SET next_dispatch_at=now()+make_interval(secs=>$1::double precision)
        WHERE id=1 AND enabled AND next_dispatch_at<=now() RETURNING revision`,[dispatchSpacingMs/1000])).rows[0];
      if(!permit)return null;
      const recordingSchema=(await client.query("SELECT to_regclass('device_recording_monitoring') IS NOT NULL AS available")).rows[0]?.available;
      if(!recordingSchema){return (await client.query(`UPDATE device_monitoring m SET claim_token=$1,claimed_revision=$2,lease_until=now()+interval '60 seconds',
        last_attempt_at=now(),next_due_at=now()+make_interval(secs=>m.interval_seconds)
        WHERE m.device_id=(SELECT s.device_id FROM device_monitoring s JOIN devices d ON d.id=s.device_id JOIN branches b ON b.id=d.branch_id
          WHERE d.enabled AND b.enabled AND d.lifecycle_status='active' AND (s.check_method IN ('tcp_connect','icmp_echo') OR s.check_method='isapi' AND d.device_type='dvr' AND d.manufacturer ILIKE '%hikvision%')
          AND s.next_due_at<=now() AND (s.lease_until IS NULL OR s.lease_until<=now())
          ORDER BY s.next_due_at,s.device_id FOR UPDATE OF s SKIP LOCKED LIMIT 1) RETURNING m.device_id,m.claim_token,m.check_method`,[randomUUID(),permit.revision])).rows[0]||null;}
      const clockSchema=typeof diagnosticService.runClock==='function'&&(await client.query("SELECT to_regclass('device_clock_monitoring') IS NOT NULL AS available")).rows[0]?.available;
      if(clockSchema){
        await client.query("INSERT INTO device_clock_monitoring(device_id,next_due_at) SELECT id,now()+make_interval(secs=>$1::int) FROM devices WHERE device_type='dvr' AND lifecycle_status='active' ON CONFLICT DO NOTHING",[CLOCK_INTERVAL_SECONDS]);
        await client.query("INSERT INTO device_monitoring(device_id,interval_seconds,next_due_at,check_method) SELECT d.id,900,now()+interval '15 minutes','isapi' FROM devices d JOIN branches b ON b.id=d.branch_id WHERE d.device_type='dvr' AND d.lifecycle_status='active' AND d.enabled AND b.enabled ON CONFLICT DO NOTHING");
        const job=(await client.query(`WITH selected AS (
          SELECT s.device_id,j.kind FROM device_monitoring s JOIN devices d ON d.id=s.device_id JOIN branches b ON b.id=d.branch_id
          LEFT JOIN device_recording_monitoring r ON r.device_id=d.id LEFT JOIN device_clock_monitoring c ON c.device_id=d.id
          CROSS JOIN LATERAL(SELECT kind,due FROM(VALUES
            ('diagnostic',s.next_due_at,(s.check_method IN ('tcp_connect','icmp_echo') OR s.check_method='isapi' AND d.device_type='dvr' AND d.manufacturer ILIKE '%hikvision%')),
            ('recordings',r.next_due_at,r.enabled AND d.device_type='dvr' AND d.manufacturer ILIKE '%hikvision%' AND NOT EXISTS(SELECT 1 FROM device_monitoring busy WHERE busy.claimed_kind='recordings' AND busy.lease_until>now())),
            ('clock',c.next_due_at,d.device_type='dvr')
          )q(kind,due,eligible) WHERE eligible AND due<=now() ORDER BY due,kind LIMIT 1)j
          WHERE d.enabled AND b.enabled AND d.lifecycle_status='active' AND (s.lease_until IS NULL OR s.lease_until<=now())
          ORDER BY j.due,s.device_id FOR UPDATE OF s SKIP LOCKED LIMIT 1)
          UPDATE device_monitoring m SET claim_token=$1,claimed_revision=$2,claimed_kind=selected.kind,
          lease_until=now()+CASE WHEN selected.kind='recordings' THEN interval '120 seconds' ELSE interval '60 seconds' END,
          last_attempt_at=CASE WHEN selected.kind='diagnostic' THEN now() ELSE m.last_attempt_at END,
          next_due_at=CASE WHEN selected.kind='diagnostic' THEN now()+make_interval(secs=>m.interval_seconds) ELSE m.next_due_at END
          FROM selected WHERE m.device_id=selected.device_id RETURNING m.device_id,m.claim_token,m.check_method,m.claimed_kind`,[randomUUID(),permit.revision])).rows[0]||null;
        if(job?.claimed_kind==='clock')await client.query("UPDATE device_clock_monitoring SET last_attempt_at=now(),next_due_at=now()+make_interval(secs=>$2::int) WHERE device_id=$1",[job.device_id,CLOCK_INTERVAL_SECONDS]);
        if(job?.claimed_kind==='recordings')await client.query('UPDATE device_recording_monitoring SET last_attempt_at=now(),next_due_at=now()+make_interval(secs=>interval_seconds) WHERE device_id=$1',[job.device_id]);
        return job;
      }
      const job=(await client.query(`WITH selected AS (
 SELECT s.device_id,CASE WHEN s.next_due_at<=now() THEN 'diagnostic' ELSE 'recordings' END AS kind
 FROM device_monitoring s JOIN devices d ON d.id=s.device_id JOIN branches b ON b.id=d.branch_id
 LEFT JOIN device_recording_monitoring r ON r.device_id=s.device_id
 WHERE d.enabled AND b.enabled AND d.lifecycle_status='active' AND (s.lease_until IS NULL OR s.lease_until<=now())
 AND ((s.next_due_at<=now() AND (s.check_method IN ('tcp_connect','icmp_echo') OR s.check_method='isapi' AND d.device_type='dvr' AND d.manufacturer ILIKE '%hikvision%'))
 OR (r.enabled AND r.next_due_at<=now() AND d.device_type='dvr' AND d.manufacturer ILIKE '%hikvision%' AND NOT EXISTS(SELECT 1 FROM device_monitoring busy WHERE busy.claimed_kind='recordings' AND busy.lease_until>now())))
 ORDER BY LEAST(s.next_due_at,CASE WHEN r.enabled THEN r.next_due_at ELSE 'infinity'::timestamptz END),s.device_id FOR UPDATE OF s SKIP LOCKED LIMIT 1)
 UPDATE device_monitoring m SET claim_token=$1,claimed_revision=$2,claimed_kind=selected.kind,
 lease_until=now()+CASE WHEN selected.kind='recordings' THEN interval '120 seconds' ELSE interval '60 seconds' END,
 last_attempt_at=CASE WHEN selected.kind='diagnostic' THEN now() ELSE m.last_attempt_at END,
 next_due_at=CASE WHEN selected.kind='diagnostic' THEN now()+make_interval(secs=>m.interval_seconds) ELSE m.next_due_at END
 FROM selected WHERE m.device_id=selected.device_id RETURNING m.device_id,m.claim_token,m.check_method,m.claimed_kind`,[randomUUID(),permit.revision])).rows[0]||null;
 if(job?.claimed_kind==='recordings')await client.query('UPDATE device_recording_monitoring SET last_attempt_at=now(),next_due_at=now()+make_interval(secs=>interval_seconds) WHERE device_id=$1',[job.device_id]);
 return job;
    });
  }
  async function executeJob(job,controller){
    let checkId=null,outcome='paused',category='interrupted';
    try{
      if(!stopped&&!controller.signal.aborted){
        try{
          const result=await (job.claimed_kind==='clock'?diagnosticService.runClock(job.device_id,{claimToken:job.claim_token,signal:controller.signal}):job.claimed_kind==='recordings'?diagnosticService.runRecordings(job.device_id,{source:'automatic',claimToken:job.claim_token,signal:controller.signal}):(job.check_method!=='isapi'?connectivityService:diagnosticService).run(job.device_id,{source:'automatic',claimToken:job.claim_token,signal:controller.signal}));
          checkId=result.check.id;outcome='completed';category=result.check.details.block_reason|| (result.check.details.category==='authentication'?'authentication':result.check.details.category==='interrupted'?'interrupted':null);
        }catch(error){outcome=error.category==='busy'?'busy':'error';category=error.category==='busy'?'busy':error.category==='interrupted'?'interrupted':error.status===403?'target_not_authorized':error.status===503?'security_unavailable':'device_error';}
      }
      if(job.claimed_kind==='clock'){
        await database.query('UPDATE device_clock_monitoring c SET last_check_id=COALESCE($3,c.last_check_id),last_outcome=$4,last_error_category=$5 FROM device_monitoring m WHERE c.device_id=$1 AND m.device_id=c.device_id AND m.claim_token=$2',[job.device_id,job.claim_token,checkId,outcome,category]);
        await database.query("UPDATE device_monitoring SET claim_token=NULL,claimed_revision=NULL,lease_until=NULL,claimed_kind='diagnostic' WHERE device_id=$1 AND claim_token=$2",[job.device_id,job.claim_token]);
      }else if(job.claimed_kind==='recordings'){
 await database.query('UPDATE device_recording_monitoring r SET last_check_id=COALESCE($3,r.last_check_id),last_outcome=$4,last_error_category=$5 FROM device_monitoring m WHERE r.device_id=$1 AND m.device_id=r.device_id AND m.claim_token=$2',[job.device_id,job.claim_token,checkId,outcome,category]);
 await database.query("UPDATE device_monitoring SET claim_token=NULL,claimed_revision=NULL,lease_until=NULL,claimed_kind='diagnostic' WHERE device_id=$1 AND claim_token=$2",[job.device_id,job.claim_token]);
 }else await database.query('UPDATE device_monitoring SET claim_token=NULL,claimed_revision=NULL,lease_until=NULL,last_check_id=COALESCE($3,last_check_id),last_outcome=$4,last_error_category=$5 WHERE device_id=$1 AND claim_token=$2',[job.device_id,job.claim_token,checkId,outcome,category]);
    }catch{workerError='database_unavailable';pendingBlock||={reason:workerError,observed_at:new Date().toISOString()};abortAll();}
  }
  function dispatch(){
    if(stopped)return Promise.resolve();
    if(dispatching)return dispatching;
    dispatching=(async()=>{
      try{
        const state=await synchronize();
        if(!state.active||stopped||performance.now()<readyAfter||jobs.size>=maxConcurrentChecks)return;
        const job=await claim();if(!job)return;
        const controller=new AbortController();controllers.add(controller);if(stopped)controller.abort();
        const work=executeJob(job,controller).finally(()=>{controllers.delete(controller);jobs.delete(work);});jobs.add(work);
      }catch{workerError='database_unavailable';pendingBlock||={reason:workerError,observed_at:new Date().toISOString()};abortAll();}
    })().finally(()=>{dispatching=undefined;});
    return dispatching;
  }
  async function tick(){await dispatch();await Promise.all([...jobs]);}
  return {runtime,getRuntime,status,configureBranch,configureDevice,setRuntime,tick,
    async start(){if(stopped||timer)return;await synchronize();if(!stopped){timer=setInterval(()=>void dispatch(),heartbeatMs);timer.unref?.();}},
    async stop(){if(stopped)return;stopped=true;clearInterval(timer);timer=undefined;abortAll();await dispatching;abortAll();await Promise.all([...jobs]);await runtimeChange;
      if(bootAudited)try{await audit(database,'runtime_stop',cache.enabled===true,null,null,null,{persistent_state_unchanged:true});}catch{/* Cierre seguro sin modificar la habilitación persistente. */}}
  };
}
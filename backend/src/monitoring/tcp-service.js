import {createHash} from 'node:crypto';
import {runRegisteredLightProbe,lightProbePlan} from './light-probes.js';
import {runRegisteredIcmpProbe} from './icmp-probe.js';
import {automaticPermit,monitoringSecurityCheck} from './control.js';
import {evaluateAutomaticIncidents} from '../incidents/evaluate.js';
import {targetIdentity} from '../diagnostics/targets.js';
import {DiagnosticError} from '../diagnostics/errors.js';
const same=(a,b)=>['ip_address','port','protocol','device_type','branch_id'].every(k=>String(a[k])===String(b[k]));
export function createConnectivityService(database,{approvals=()=>[],securityCheck=monitoringSecurityCheck,probe=runRegisteredLightProbe,icmpProbe=runRegisteredIcmpProbe}={}){
 const get=async(client,id,lock=false)=>{const d=(await client.query("SELECT id,branch_id,device_type,host(ip_address) AS ip_address,port,protocol,enabled,lifecycle_status FROM devices WHERE id=$1"+(lock?' FOR UPDATE':''),[id])).rows[0];if(!d)throw new DiagnosticError('configuration','Dispositivo no encontrado.',404);return d;};
 return {
  async validateMonitoring(id,{check_method='tcp_connect'}={}){const d=await get(database,id);lightProbePlan({...d,enabled:true},approvals(),{check_method});return {valid:true,check_method,credentials:false};},
  async run(id,{source='automatic',claimToken,signal}={}){
   if(source!=='automatic')throw new DiagnosticError('configuration','Este metodo solo admite trabajos autorizados del programador.',400);
   await securityCheck();const client=await database.connect();let locked=false,slot=null,begun=false,broken;const lost=()=>{broken=Error('Database unavailable');};client.on?.('error',lost);
   try{
    locked=(await client.query('SELECT pg_try_advisory_lock(hashtextextended($1,0)) AS acquired',['la-plata-isapi:'+id])).rows[0].acquired;if(!locked)throw new DiagnosticError('busy','Verificacion en curso.',409);
    for(let n=1;n<=2;n++)if((await client.query('SELECT pg_try_advisory_lock(724105,$1::int) AS acquired',[n])).rows[0].acquired){slot=n;break;}if(slot===null)throw new DiagnosticError('busy','Limite global de verificaciones.',429);
    const d=await get(client,id);if(signal?.aborted||!await automaticPermit(client,id,claimToken))throw new DiagnosticError('interrupted','Monitoreo pausado.',409);
    const settings=(await client.query('SELECT check_method,interval_seconds FROM device_monitoring WHERE device_id=$1',[id])).rows[0];if(!['tcp_connect','icmp_echo'].includes(settings?.check_method))throw new DiagnosticError('configuration','Metodo de comprobacion cambiado.',409);
    const method=settings.check_method;const observations=await (method==='icmp_echo'?icmpProbe:probe)(d,approvals(),{interval_seconds:settings.interval_seconds,timeout_ms:1500,check_method:method},{signal});
    await client.query('BEGIN');begun=true;const current=await get(client,id,true);
    if(signal?.aborted||observations.category==='interrupted'||!same(d,current)||!await automaticPermit(client,id,claimToken))throw new DiagnosticError('interrupted','Resultado descartado por cambio o pausa.',409);
    const latest=(await client.query('SELECT check_method FROM device_monitoring WHERE device_id=$1',[id])).rows[0];if(latest?.check_method!==method)throw new DiagnosticError('interrupted','Metodo cambiado durante la verificacion.',409);lightProbePlan(current,approvals(),{check_method:method});const reachable=observations.state==='reachable',known=['reachable','unreachable'].includes(observations.state);
    const details={version:1,kind:'connectivity',source:'automatic',monitoring_claim_token:claimToken,real_device_query:known?true:null,request_count:known?1:null,check_method:method,target_signature:createHash('sha256').update(targetIdentity({deviceId:String(d.id),ip:d.ip_address,protocol:d.protocol,port:d.port})+(method==='icmp_echo'?'|icmp_echo':'')).digest('hex'),category:known?(reachable?'normal':'no_connection'):'invalid_response',device:{state:known?(reachable?'normal':'no_connection'):'unverified',authenticated:false,category:known?(reachable?'normal':'no_connection'):'invalid_response'},storage:{state:'unverified',category:'not_checked',disks:[]},channels:[],channels_category:'not_checked',attempts:[],connectivity:observations,scope:method==='icmp_echo'?'Solo respuesta ICMP; no verifica servicios TCP, autenticacion, HDD, video ni grabacion.':'Solo disponibilidad del servicio TCP; no verifica autenticacion, HDD, video ni grabacion.'};
    const check=(await client.query("INSERT INTO checks(device_id,check_type,method,status,started_at,finished_at,latency_ms,details) VALUES($1,$7,$8,$2,$3,$4,$5,$6) RETURNING id,device_id,status,started_at,finished_at,latency_ms,details",[id,known?(reachable?'ok':'error'):'unknown',observations.started_at,observations.finished_at,observations.latency_ms,details,method==='icmp_echo'?'automatic_icmp':'automatic_tcp',method])).rows[0];
    await client.query('UPDATE devices SET status=$2,last_checked_at=$3 WHERE id=$1',[id,known?(reachable?'online':'offline'):'unknown',observations.finished_at]);await evaluateAutomaticIncidents(client,check);await client.query('COMMIT');begun=false;return {check};
   }catch(e){if(begun)await client.query('ROLLBACK').catch(()=>{broken=Error('Database rollback unavailable');});throw e;}finally{try{if(slot!==null)await client.query('SELECT pg_advisory_unlock(724105,$1::int)',[slot]);if(locked)await client.query('SELECT pg_advisory_unlock(hashtextextended($1,0))',['la-plata-isapi:'+id]);}catch{broken=Error('Database unavailable');}client.removeListener?.('error',lost);client.release(broken);}
  }
 };
}

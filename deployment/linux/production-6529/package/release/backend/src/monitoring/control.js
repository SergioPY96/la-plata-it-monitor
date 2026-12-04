import {externalKey} from '../diagnostics/credentials.js';
import {configuredTargets} from '../diagnostics/targets.js';
import {configuredDiscoveryTargets} from '../diagnostics/discovery-targets.js';
import {DiagnosticError} from '../diagnostics/errors.js';
export function createMonitoringSecurityCheck({keyProvider=externalKey,targets=configuredTargets,discoveryTargets=configuredDiscoveryTargets,tokenHash=()=>process.env.INVENTORY_ADMIN_TOKEN_SHA256}={}) {
  return async()=>{
    if(typeof tokenHash()!=='string'||!/^[a-fA-F0-9]{64}$/.test(tokenHash()))throw new DiagnosticError('security_unavailable','La configuración administrativa segura no está disponible.',503);
    try{if(!Array.isArray(targets())||!Array.isArray(discoveryTargets()))throw Error();}
    catch{throw new DiagnosticError('security_unavailable','La configuración de destinos seguros no está disponible.',503);}
    try{const key=await keyProvider();if(!Buffer.isBuffer(key)||key.length!==32)throw Error();}
    catch{throw new DiagnosticError('credentials_unavailable','La clave externa de credenciales no está disponible.',503);}
  };
}
export const monitoringSecurityCheck=createMonitoringSecurityCheck();
export async function readMonitoringControl(client){
  const row=(await client.query('SELECT enabled,revision,activated_at,paused_at,updated_at FROM monitoring_control WHERE id=1')).rows[0];
  if(!row)throw new DiagnosticError('configuration_unavailable','La configuración persistente del programador no está disponible.',503);
  return row;
}
export async function automaticPermit(client,id,claimToken){
  return (await client.query(`SELECT 1 FROM monitoring_control g JOIN device_monitoring m ON m.claimed_revision=g.revision
    JOIN devices d ON d.id=m.device_id JOIN branches b ON b.id=d.branch_id
    WHERE g.id=1 AND g.enabled AND d.id=$1 AND d.enabled AND b.enabled AND (m.check_method IN ('tcp_connect','icmp_echo') OR d.device_type='dvr')
    AND d.lifecycle_status='active' AND m.claim_token=$2 AND m.lease_until>now()`,[id,claimToken])).rowCount>0;
}
export function safeMonitoringReason(error){
  return ['credentials_unavailable','security_unavailable','configuration_unavailable'].includes(error?.category)?error.category:'database_unavailable';
}
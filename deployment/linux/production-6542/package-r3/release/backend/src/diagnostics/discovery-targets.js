import {isIP} from 'node:net';
import {authorizeTarget} from './targets.js';
import {DiagnosticError} from './errors.js';
const deny=()=>new DiagnosticError('configuration','El servidor debe autorizar previamente el destino exacto y la sucursal.',403);
export function configuredDiscoveryTargets(value=process.env.ISAPI_DISCOVERY_TARGETS){try{const entries=value?JSON.parse(value):[];if(!Array.isArray(entries))throw deny();return entries;}catch{throw deny();}}
export function authorizeDiscovery(input,entries){
 const ip=input.ip_address;
 if(typeof ip!=='string'||isIP(ip)!==4||[0,127,169].includes(Number(ip.split('.')[0]))||Number(ip.split('.')[0])>=224||ip.endsWith('.255')||ip.endsWith('.0'))throw deny();
 if(!Number.isInteger(input.branch_number)||input.branch_number<1||input.branch_number>65||!Number.isInteger(input.port)||input.port<1||input.port>65535||!['http','https'].includes(input.protocol))throw deny();
 const entry=Array.isArray(entries)&&entries.find(e=>e&&e.branch_number===input.branch_number&&e.ip===ip&&e.port===input.port&&e.protocol===input.protocol);
 if(!entry||input.protocol==='http'&&entry.allow_insecure_http!==true)throw new DiagnosticError('target_not_authorized','El destino, sucursal, protocolo o puerto no estan autorizados en el servidor.',403);
 const vpn=input.protocol==='http'&&entry.transport_security==='approved_vpn'&&typeof entry.vpn_approval_reference==='string'&&entry.vpn_approval_reference.length>0&&/^[a-f0-9]{64}$/.test(entry.vpn_approval_sha256||'');
 return Object.freeze({...(vpn?{protection:'approved_vpn',vpnApprovalReference:entry.vpn_approval_reference,vpnApprovalSha256:entry.vpn_approval_sha256}:{}),deviceId:'discovery:'+input.branch_number+':'+ip,ip,port:input.port,protocol:input.protocol,caFile:entry.ca_file||null,allowInsecureHttp:input.protocol==='http'&&entry.allow_insecure_http===true,branchNumber:input.branch_number});
}
// Only backend confirmation or an existing validated registration can create this permission.
export async function saveManualTarget(client,device,target){
 if(target.protocol==='http'&&target.allowInsecureHttp!==true)throw deny();
 await client.query('INSERT INTO device_manual_isapi_targets(device_id,branch_id,ip_address,port,protocol,allow_insecure_http,ca_file) VALUES($1,$2,$3,$4,$5,$6,$7) ON CONFLICT(device_id) DO NOTHING',[device.id,device.branch_id,target.ip,target.port,target.protocol,target.allowInsecureHttp===true,target.caFile]);
}
async function manualPermission(client,id){return (await client.query('SELECT t.*,host(t.ip_address) AS ip_address,r.detection,b.number AS branch_number FROM device_manual_isapi_targets t JOIN device_registrations r ON r.device_id=t.device_id JOIN branches b ON b.id=t.branch_id WHERE t.device_id=$1',[id])).rows[0];}
function registeredPermission(device,row,discoveryEntries=[]){
 if(!row||row.revoked_at||String(row.branch_id)!==String(device.branch_id)||row.ip_address!==device.ip_address||row.port!==device.port||row.protocol!==device.protocol)throw deny();
 if(device.adapter_key!=='hikvision_isapi'||typeof device.manufacturer!=='string'||!/hikvision/i.test(device.manufacturer)||typeof row.detection?.manufacturer!=='string'||!/hikvision/i.test(row.detection.manufacturer))throw deny();
 const target=authorizeDiscovery({...device,branch_number:row.branch_number},[{branch_number:row.branch_number,ip:row.ip_address,port:row.port,protocol:row.protocol,allow_insecure_http:row.allow_insecure_http,ca_file:row.ca_file}]);
 // Keep the original manufacturer label. Canonicalization is scoped to a server-created permission.
 const approved=discoveryEntries.find(e=>e.branch_number===row.branch_number&&e.ip===target.ip&&e.port===target.port&&e.protocol===target.protocol&&e.transport_security==='approved_vpn');
 const enriched=authorizeTarget({...device,manufacturer:'Hikvision'},[{device_id:device.id,ip:target.ip,port:target.port,protocol:target.protocol,allow_insecure_http:row.allow_insecure_http,ca_file:target.caFile,...(approved?{transport_security:approved.transport_security,vpn_approval_reference:approved.vpn_approval_reference,vpn_approval_sha256:approved.vpn_approval_sha256}:{})}]);
 return Object.freeze({...enriched,branchNumber:row.branch_number});
}
export async function authorizeRegisteredTarget(client,device,entries,discoveryEntries){
 if(device.lifecycle_status==='replaced')throw new DiagnosticError('configuration','El equipo fue reemplazado; solo está disponible su historial.',409);
 const grant=await manualPermission(client,device.id);
 if(grant)return registeredPermission(device,grant,discoveryEntries); // Revocation cannot fall back to an environment grant.
 try{return authorizeTarget(device,entries);}catch(original){
  if(!discoveryEntries?.length)throw original;
  const row=(await client.query('SELECT r.*,host(r.approved_ip) AS approved_ip,b.number AS branch_number FROM device_registrations r JOIN branches b ON b.id=r.branch_id WHERE r.device_id=$1',[device.id])).rows[0];
  if(!row||String(row.branch_id)!==String(device.branch_id)||row.approved_ip!==device.ip_address||row.approved_port!==device.port||row.approved_protocol!==device.protocol)throw original;
  const approved=authorizeDiscovery({...device,branch_number:row.branch_number},discoveryEntries);
  // Compatibility for 5.11 registrations: explicit server approval is still required for promotion.
  registeredPermission(device,{...row,ip_address:row.approved_ip,port:row.approved_port,protocol:row.approved_protocol,allow_insecure_http:approved.allowInsecureHttp,ca_file:approved.caFile,revoked_at:null});
  await saveManualTarget(client,device,approved);
  return registeredPermission(device,await manualPermission(client,device.id),discoveryEntries);
 }
}

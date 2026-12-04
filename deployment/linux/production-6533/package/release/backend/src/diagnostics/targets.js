import { isIP } from 'node:net';
import { readFile } from 'node:fs/promises';
import { DiagnosticError } from './errors.js';
const deny=()=>new DiagnosticError('configuration','El destino no está autorizado o su configuración no coincide.',403);
export function authorizeTarget(device, entries) {
  if(!['dvr','nvr'].includes(device.device_type)||device.manufacturer?.toLowerCase()!=='hikvision')throw deny();
  const ip=device.ip_address;
  if(isIP(ip)!==4)throw deny();
  const bytes=ip.split('.').map(Number);
  if([0,127,169].includes(bytes[0])||bytes[0]>=224||ip.endsWith('.255'))throw deny();
  if(!['http','https'].includes(device.protocol)||!Number.isInteger(device.port)||device.port<1||device.port>65535)throw deny();
  if(!Array.isArray(entries))throw deny();
  const entry=entries.find(item=>item&&String(item.device_id)===String(device.id)&&item.ip===ip&&item.protocol===device.protocol&&item.port===device.port);
  if(!entry||(device.protocol==='http'&&entry.allow_insecure_http!==true))throw deny();
  const vpn=device.protocol==='http'&&entry.transport_security==='approved_vpn'&&typeof entry.vpn_approval_reference==='string'&&entry.vpn_approval_reference.length>0&&/^[a-f0-9]{64}$/.test(entry.vpn_approval_sha256||'');
  return Object.freeze({deviceId:String(device.id),ip,protocol:device.protocol,port:device.port,caFile:entry.ca_file||null,...(vpn?{protection:'approved_vpn',vpnApprovalReference:entry.vpn_approval_reference,vpnApprovalSha256:entry.vpn_approval_sha256}:{})});
}
export function configuredTargets(value=process.env.ISAPI_ALLOWED_TARGETS) {
  try { return value?JSON.parse(value):[]; } catch { throw deny(); }
}
export async function targetCa(target) {
  if(!target.caFile)return undefined;
  try { return await readFile(target.caFile); } catch { throw new DiagnosticError('configuration','No se pudo cargar la CA autorizada.',503); }
}
export const targetIdentity=target=>JSON.stringify([target.deviceId,target.ip,target.protocol,target.port]);

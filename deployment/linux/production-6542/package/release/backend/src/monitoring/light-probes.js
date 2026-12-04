// Preparacion pasiva de sondeos TCP: sin temporizadores ni conexiones al importar.
import {isIP,createConnection} from 'node:net';
import {DiagnosticError} from '../diagnostics/errors.js';
export const LIGHT_PROBE_POLICY=Object.freeze({defaultIntervalSeconds:60,minIntervalSeconds:30,maxIntervalSeconds:86400,maxTimeoutMs:2000,maxConcurrency:4,retries:0});
const types=new Set(['dvr','nvr','router','gateway','computer','ip_phone','camera','printer','other']);
export function lightProbePlan(device,approvals,{interval_seconds=60,timeout_ms=1000,check_method='tcp_connect'}={}){
  if(!device||!/^[1-9]\d*$/.test(String(device.id))||!types.has(device.device_type)||device.lifecycle_status!=='active'||device.enabled!==true)throw new DiagnosticError('configuration','El dispositivo no está habilitado para sondeos livianos.',409);
  if(!['tcp_connect','icmp_echo'].includes(check_method))throw new DiagnosticError('configuration','Metodo de sondeo no valido.',400);
  const ip=device.ip_address,octets=typeof ip==='string'?ip.split('.').map(Number):[];
  if(isIP(ip||'')!==4||[0,127,169].includes(octets[0])||octets[0]>=224||ip.endsWith('.255')||check_method==='tcp_connect'&&(!Number.isInteger(device.port)||device.port<1||device.port>65535||!['http','https','tcp'].includes(device.protocol)))throw new DiagnosticError('configuration','El inventario no define un servicio TCP válido.',400);
  if(!Number.isInteger(interval_seconds)||interval_seconds<30||interval_seconds>86400||!Number.isInteger(timeout_ms)||timeout_ms<100||timeout_ms>2000)throw new DiagnosticError('configuration','Intervalo o plazo de sondeo no válido.',400);
  const entry=Array.isArray(approvals)&&approvals.find(e=>e&&String(e.device_id)===String(device.id)&&e.ip===ip&&(check_method==='icmp_echo'||e.port===device.port)&&e.check_type===check_method&&typeof e.approval_reference==='string'&&e.approval_reference.trim()&&!/NOT_AUTHORIZED|REEMPLAZAR/.test(e.approval_reference));
  if(!entry)throw new DiagnosticError('configuration','El destino del sondeo no está autorizado por el servidor.',403);
  return Object.freeze({device_id:String(device.id),ip,port:check_method==='tcp_connect'?device.port:null,check_type:check_method,interval_seconds,timeout_ms,authentication:false});
}
export async function runRegisteredLightProbe(device,approvals,options={}, {connect=createConnection,signal}={}){
  const plan=lightProbePlan(device,approvals,options),started=new Date(),mono=performance.now();
  return new Promise(resolve=>{
    let settled=false,socket,timer;
    function finish(state,category){if(settled)return;settled=true;clearTimeout(timer);signal?.removeEventListener('abort',aborted);socket?.destroy();resolve({device_id:plan.device_id,check_type:plan.check_type,state,category,started_at:started.toISOString(),finished_at:new Date().toISOString(),latency_ms:Math.max(0,Math.round(performance.now()-mono)),credentials_sent:false,application_bytes_sent:0});}
    function aborted(){finish('unverified','interrupted');}if(signal?.aborted){aborted();return;}signal?.addEventListener('abort',aborted,{once:true});
    timer=setTimeout(()=>finish('unreachable','timeout'),plan.timeout_ms);
    try{socket=connect({host:plan.ip,port:plan.port});socket.once('connect',()=>finish('reachable','tcp_connected'));socket.on('error',error=>finish('unreachable',['ECONNREFUSED','ETIMEDOUT','EHOSTUNREACH','ENETUNREACH'].includes(error.code)?error.code:'connection_error'));}
    catch{finish('unverified','transport_unavailable');}
  });
}
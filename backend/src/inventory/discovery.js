import {randomUUID,randomBytes,createCipheriv,createDecipheriv} from 'node:crypto';
import {createInventoryService} from './service.js';
import {id} from './validation.js';
import {credentialInput,createCredentialStore,externalKey} from '../diagnostics/credentials.js';
import {configuredDiscoveryTargets,authorizeDiscovery,saveManualTarget} from '../diagnostics/discovery-targets.js';
import {targetCa} from '../diagnostics/targets.js';
import {DiagnosticError} from '../diagnostics/errors.js';
import {createIsapiTransport} from '../adapters/recorders/hikvision/transport.js';
import {detectHikvision} from '../adapters/recorders/hikvision/discovery.js';
const fail=(status,message)=>new DiagnosticError(status===410?'preview_expired':status===429?'busy':'configuration',message,status);
const fingerprint=d=>JSON.stringify([d.id,d.branch_id,d.device_type,d.ip_address,d.port,d.protocol,d.manufacturer,d.model,d.channel_capacity,d.lifecycle_status]);
const authorization=t=>JSON.stringify([t.ip,t.port,t.protocol,t.caFile,t.branchNumber,t.allowInsecureHttp,t.protection,t.vpnApprovalReference,t.vpnApprovalSha256]);
function shape(body,allowed){if(!body||typeof body!=='object'||Array.isArray(body)||Object.keys(body).some(k=>!allowed.includes(k)))throw fail(400,'Formulario no válido.');}
export function detectionInput(body){
 shape(body,['branch_number','ip_address','port','protocol','credentials','replace_device_id','confirm']);
 if(body.confirm!=='DETECT_DEVICE')throw fail(400,'Confirme explícitamente la detección.');
 if(!Number.isInteger(body.branch_number)||body.branch_number<1||body.branch_number>65||typeof body.ip_address!=='string'||!Number.isInteger(body.port)||!['http','https'].includes(body.protocol))throw fail(400,'Complete sucursal, IP, puerto y protocolo.');
 return {...body,credentials:credentialInput(body.credentials),replace_device_id:body.replace_device_id===undefined?null:id(body.replace_device_id)};
}
export function createDiscoveryService(database,{targets=configuredDiscoveryTargets,credentialStore=createCredentialStore(database),keyProvider=externalKey,transportFactory=createIsapiTransport,runDetection=detectHikvision,now=()=>Date.now(),ttlMs=300000,maxPreviews=32,deadlineMs=20000,permissionCheck=async()=>{},onboarding}={}){
 const previews=new Map(),inventory=createInventoryService(database);
 const prune=()=>{for(const [key,p]of previews)if(p.expires<=now())previews.delete(key);};
 async function key(){const value=await keyProvider();if(!Buffer.isBuffer(value)||value.length!==32)throw fail(503,'La clave externa de cifrado no está disponible.');return value;}
 async function seal(value,aad){const nonce=randomBytes(12),cipher=createCipheriv('aes-256-gcm',await key(),nonce);cipher.setAAD(Buffer.from(aad));const plain=Buffer.from(JSON.stringify(value));try{return {ciphertext:Buffer.concat([cipher.update(plain),cipher.final()]),nonce,tag:cipher.getAuthTag()};}finally{plain.fill(0);}}
 async function unseal(value,aad){try{const cipher=createDecipheriv('aes-256-gcm',await key(),value.nonce);cipher.setAAD(Buffer.from(aad));cipher.setAuthTag(value.tag);const plain=Buffer.concat([cipher.update(value.ciphertext),cipher.final()]);try{return credentialInput(JSON.parse(plain.toString('utf8')));}finally{plain.fill(0);}}catch{throw fail(503,'No se pudo recuperar la credencial cifrada de la vista previa.');}}
 async function oldDevice(client,deviceId,branchId,lock=false){
  const d=(await client.query('SELECT *,host(ip_address) AS ip_address FROM devices WHERE id=$1'+(lock?' FOR UPDATE':''),[deviceId])).rows[0];
  if(!d||String(d.branch_id)!==String(branchId)||!['dvr','nvr'].includes(d.device_type)||d.lifecycle_status!=='active')throw fail(409,'El DVR anterior no está activo en esa sucursal.');return d;
 }
 async function detect(body,actor){
  const input=detectionInput(body);let client,previewId,slot,deviceLock=false,targetLock=false,targetKey,success=false;
  try{
   const target=authorizeDiscovery(input,targets());prune();
   const encrypted=await seal(input.credentials,actor+authorization(target));
   if(previews.size>=maxPreviews)throw fail(429,'Hay demasiadas vistas previas pendientes. Espere a que expiren.');
   previewId=randomUUID();const preview={actor,expires:now()+ttlMs,encrypted,target,input:{branch_number:input.branch_number,replace_device_id:input.replace_device_id},in_progress:true};previews.set(previewId,preview);
   client=await database.connect();
   const b=(await client.query('SELECT id FROM branches WHERE number=$1',[input.branch_number])).rows[0];if(!b)throw fail(400,'La sucursal no está registrada.');preview.branchId=b.id;
   if(input.replace_device_id){
    deviceLock=(await client.query('SELECT pg_try_advisory_lock(hashtextextended($1,0)) AS acquired',['la-plata-isapi:'+input.replace_device_id])).rows[0].acquired;
    if(!deviceLock)throw fail(409,'Hay una operación en curso en el DVR anterior.');
    preview.previous=fingerprint(await oldDevice(client,input.replace_device_id,b.id));
   }
   // Detección shares the two global backend ISAPI slots; no scans or scheduled jobs.
   for(let n=1;n<=2;n++)if((await client.query('SELECT pg_try_advisory_lock(724105,$1::int) AS acquired',[n])).rows[0].acquired){slot=n;break;}
   if(!slot)throw fail(429,'Hay dos verificaciones en curso.');
   targetKey='la-plata-discovery:'+JSON.stringify([target.ip,target.port,target.protocol]);targetLock=(await client.query('SELECT pg_try_advisory_lock(hashtextextended($1,0)) AS acquired',[targetKey])).rows[0].acquired;if(!targetLock)throw fail(409,'Ya hay una detección en curso en ese destino.');
   const ca=await targetCa(target),signal=AbortSignal.timeout(deadlineMs);
   // Seven sequential inventory GETs at most, including bounded Digest exchanges.
   preview.detected=await runDetection({transport:transportFactory(target,input.credentials,{ca,signal,logicalTimeoutMs:2400},client),signal,credentials:input.credentials});
   if(signal.aborted)throw new DiagnosticError('timeout','Tiempo total de detección agotado.',408);
   preview.observedAt=new Date(now()).toISOString();preview.in_progress=false;success=true;
   return {preview_id:previewId,observed_at:preview.observedAt,expires_at:new Date(preview.expires).toISOString(),previous_device_id:input.replace_device_id,target:{branch_number:input.branch_number,ip_address:target.ip,port:target.port,protocol:target.protocol},detected:preview.detected};
  }finally{
   input.credentials.username='';input.credentials.password='';if(!success&&previewId)previews.delete(previewId);
   if(client){let broken;try{if(targetLock)await client.query('SELECT pg_advisory_unlock(hashtextextended($1,0))',[targetKey]);if(slot)await client.query('SELECT pg_advisory_unlock(724105,$1::int)',[slot]);if(deviceLock)await client.query('SELECT pg_advisory_unlock(hashtextextended($1,0))',['la-plata-isapi:'+input.replace_device_id]);}catch{broken=new Error('Database session unavailable');}client.release(broken);}
  }
 }
 async function confirm(previewId,body,actor,previousId=null){
  shape(body,['name','confirm','auto_monitor','enable_branch']);
  if(body.auto_monitor!==undefined&&typeof body.auto_monitor!=='boolean'||body.enable_branch!==undefined&&typeof body.enable_branch!=='boolean')throw fail(400,'Configuracion de monitoreo no valida.');
  if(body.auto_monitor===true&&!onboarding)throw fail(503,'El servidor no tiene preparada la incorporacion automatica.');
  if(!/^[a-f0-9]{8}-[a-f0-9]{4}-[a-f0-9]{4}-[a-f0-9]{4}-[a-f0-9]{12}$/i.test(previewId)||typeof body.name!=='string'||!body.name.trim()||body.name.trim().length>160||body.confirm!==(previousId?'REPLACE_DVR':'REGISTER_DETECTED_DVR'))throw fail(400,'Confirme el registro o reemplazo con un nombre válido.');
  prune();const client=await database.connect();let savedId,credentials;
  try{
   await client.query('BEGIN');await client.query('SELECT pg_advisory_xact_lock(724103504)');
   const existing=(await client.query('SELECT * FROM device_registrations WHERE preview_id=$1',[previewId])).rows[0];
   if(existing){if(existing.actor_hash!==actor||String(existing.previous_device_id||'')!==String(previousId||''))throw fail(409,'La confirmación no corresponde a esta operación.');savedId=existing.device_id;}
   else{
    const p=previews.get(previewId);if(!p||p.in_progress||p.actor!==actor||p.expires<=now())throw fail(410,'La vista previa expiró o no corresponde a esta sesión. Detecte nuevamente.');
    if(String(p.input.replace_device_id||'')!==String(previousId||''))throw fail(409,'La vista previa no corresponde a este reemplazo.');
    const target=authorizeDiscovery({branch_number:p.input.branch_number,ip_address:p.target.ip,port:p.target.port,protocol:p.target.protocol},targets());if(authorization(target)!==authorization(p.target))throw fail(403,'La autorización del destino cambió. Detecte nuevamente.');await permissionCheck(client,target);
    if(previousId){
     const acquired=(await client.query('SELECT pg_try_advisory_xact_lock(hashtextextended($1,0)) AS acquired',['la-plata-isapi:'+previousId])).rows[0].acquired;if(!acquired)throw fail(409,'Hay una verificación en curso en el DVR anterior.');
     const old=await oldDevice(client,previousId,p.branchId,true);if(fingerprint(old)!==p.previous)throw fail(409,'El inventario anterior cambió. Detecte nuevamente.');
     await client.query('UPDATE device_manual_isapi_targets SET revoked_at=coalesce(revoked_at,now()) WHERE device_id=$1',[previousId]);
     await client.query("UPDATE devices SET lifecycle_status='replaced',retired_at=now(),enabled=false WHERE id=$1",[previousId]);
    }
    const d=p.detected;
    if(d.authentication_verified!==true||d.isapi_verified!==true)throw fail(400,'La detección no confirmó autenticación y consultas ISAPI.');
    const device=(await client.query("INSERT INTO devices(branch_id,name,device_type,ip_address,port,protocol,manufacturer,model,firmware_version,channel_capacity,adapter_key,capabilities,capabilities_detected_at) VALUES($1,$2,'dvr',$3,$4,$5,$6,$7,$8,$9,'hikvision_isapi',$10,$11) RETURNING id",[p.branchId,body.name.trim(),target.ip,target.port,target.protocol,d.manufacturer,d.model,d.firmware_version,d.channel_capacity,{detection:{manufacturer_source:d.manufacturer_source}},p.observedAt])).rows[0];savedId=device.id;
    for(const channel of d.channels)await client.query("INSERT INTO dvr_channels(device_id,branch_id,recorder_type,channel_number) VALUES($1,$2,'dvr',$3)",[savedId,p.branchId,channel.number]);
    credentials=await unseal(p.encrypted,actor+authorization(p.target));
    await credentialStore.save(device,{...target,deviceId:String(savedId)},credentials,client);
    await client.query('INSERT INTO device_registrations(device_id,branch_id,previous_device_id,preview_id,actor_hash,approved_ip,approved_port,approved_protocol,observed_at,detection) VALUES($1,$2,$3,$4,$5,$6,$7,$8,$9,$10)',[savedId,p.branchId,previousId,previewId,actor,target.ip,target.port,target.protocol,p.observedAt,d]);
    await saveManualTarget(client,{...device,branch_id:p.branchId},target);
    await client.query("INSERT INTO checks(device_id,check_type,method,status,started_at,finished_at,details) VALUES($1,'manual_detection','hikvision_isapi',$4,$2,$2,$3)",[savedId,p.observedAt,{source:'manual',observation_is_current:false,...d},d.storage.state==='error'?'critical':!d.channel_count||d.storage.state==='unverified'?'warning':'ok']);
   }
   if(body.auto_monitor===true)await onboarding.record(client,{deviceId:savedId,actorHash:actor,enableBranch:body.enable_branch===true});
   await client.query('COMMIT');previews.delete(previewId);
  }catch(error){await client.query('ROLLBACK').catch(()=>{});throw error;}
  finally{if(credentials){credentials.username='';credentials.password='';}client.release();}
  const device=await inventory.get(savedId);
  return {device,previous_device_id:previousId,manual_isapi_enabled:device.manual_isapi_enabled,...(onboarding?{onboarding:await onboarding.status(savedId)}:{})};
 }
 return {detect,confirm,availableTargets(){const list=targets();if(!Array.isArray(list)||list.length>256)throw fail(503,'Configuracion de destinos no disponible.');return {targets:list.map(e=>{const t=authorizeDiscovery({branch_number:e.branch_number,ip_address:e.ip,port:e.port,protocol:e.protocol},list);return {branch_number:t.branchNumber,ip_address:t.ip,port:t.port,protocol:t.protocol,protection:t.protocol==='https'?'https':t.protection==='approved_vpn'?'approved_vpn':'explicit_http_approval'};})};}};
}

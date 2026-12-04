import {parsePayload,deviceInfo,modernChannels,legacyChannels,streamingChannels,storage} from './parse.js';
import {PATHS,STREAMING_CHANNELS_PATH} from './transport.js';
import {recordingErrorTechnical} from './recording-technical.js';
import {DiagnosticError} from '../../../diagnostics/errors.js';

// Registration needs authenticated identity, not a successful complete diagnostic.
// Optional inventory reads never search recordings/events or infer live camera state.
export async function detectHikvision({transport,signal,credentials}){
 const attempts=[];let authenticated=false,responded=false;
 const cancelled=()=>{if(signal?.aborted)throw Object.assign(new DiagnosticError('timeout','Tiempo total de detección agotado.',408),{stage:attempts.at(-1)?.stage||'identity',response_received:responded,attempts});};
 async function read(path,parse,stage){
  cancelled();const started=new Date();let category='normal',http_status,authentication_reason;
  try{
   const response=await transport.get(path);responded=true;cancelled();http_status=response.http_status;
   const value=parse(parsePayload(response.body));
   if(response.authenticated===true)authenticated=true;
   return value;
  }catch(error){
   category=error instanceof DiagnosticError?error.category:'security_unavailable';
   const technical=recordingErrorTechnical(error);http_status=technical?.http_status??http_status;
   responded=responded||technical?.response_received===true||Number.isInteger(http_status);
   authentication_reason=error.authentication_reason;
   throw Object.assign(new DiagnosticError(category,'No se pudo completar la consulta de '+({identity:'identidad',channels:'canales',storage:'almacenamiento'}[stage])+'.',category==='timeout'?408:400),{stage,authentication_reason,response_received:responded,attempts});
  }finally{
   const finished=new Date();attempts.push({path,stage,started_at:started.toISOString(),finished_at:finished.toISOString(),duration_ms:Math.max(0,finished-started),category,response_received:responded,...(http_status?{http_status}:{}),...(authentication_reason?{authentication_reason}:{})});
  }
 }
 const info=await read(PATHS.info,data=>{deviceInfo(data);return data.DeviceInfo;},'identity');
 const safe=value=>typeof value==='string'&&value.trim().length<=160&&/^[a-zA-Z0-9 ._,()/+-]+$/.test(value.trim())&&![credentials.username,credentials.password].some(secret=>value.includes(secret))?value.trim():null;
 const model=safe(info.model);if(!model)throw new DiagnosticError('invalid_response','Modelo no interpretable.',400);
 const manufacturer=safe(info.manufacturer);
 if(manufacturer&&!/hikvision/i.test(manufacturer))throw new DiagnosticError('unsupported','El fabricante informado no corresponde al adaptador Hikvision.',400);
 let channels=[],channels_category,channels_method;
 for(const [path,parse,method] of [[PATHS.channels,modernChannels,'chanStatus'],[PATHS.legacyChannels,legacyChannels,'video_inputs'],[STREAMING_CHANNELS_PATH,streamingChannels,'streaming_channels']]){
  try{channels=(await read(path,parse,'channels')).map(c=>({number:c.number}));channels_method=method;channels_category=null;break;}
  catch(error){cancelled();if(!['unsupported','invalid_response','timeout','no_connection','tls','device_error'].includes(error.category))throw error;channels_category=error.category;
   // A network/TLS/timeout failure is not evidence of unsupported firmware.
   if(!['unsupported','invalid_response'].includes(error.category))break;
  }
 }
 let disks={state:'unverified',disks:[]},storage_method,unknown;
 for(const [path,method] of [[PATHS.storage,'storage'],[PATHS.storageHdd,'storage_hdd'],[PATHS.hdd,'hdStatus']]){
  try{const value=await read(path,storage,'storage');
   if(value.state!=='unverified'){disks=value;storage_method=method;break;}
   if(!unknown||value.disks.length>unknown.disks.length){unknown=value;storage_method=method;}
   disks={...unknown,category:'unverified'};
  }catch(error){cancelled();if(!['unsupported','invalid_response','timeout','no_connection','tls','device_error'].includes(error.category))throw error;
   disks=unknown?{...unknown,category:error.category}:{state:'unverified',disks:[],category:error.category};
   if(!['unsupported','invalid_response'].includes(error.category))break;
  }
 }
 cancelled();
 if(!authenticated)throw new DiagnosticError('authentication','No se pudo validar la autenticación del equipo.',400);
 return {authentication_verified:true,isapi_verified:true,manufacturer:manufacturer||'Hikvision',manufacturer_source:manufacturer?'device_info':'isapi_adapter',model,firmware_version:safe(info.firmwareVersion),channel_count:channels.length||null,channel_capacity:channels.length?Math.max(...channels.map(c=>c.number)):null,channels,channels_method:channels_method||null,storage:disks,storage_method:storage_method||null,channels_category:channels_category||null,attempts};
}

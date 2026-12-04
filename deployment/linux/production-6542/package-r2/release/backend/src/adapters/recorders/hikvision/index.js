import { PATHS } from './transport.js';
import { parsePayload,deviceInfo,modernChannels,legacyChannels,storage } from './parse.js';
import { DiagnosticError } from '../../../diagnostics/errors.js';
import {searchHddEvents} from './hdd-events.js';
export async function runHikvisionDiagnostic({transport,signal,secrets=[],source='manual',now=()=>new Date()}) {
  const attempts=[];const result={version:1,source,device:{state:'unverified',authenticated:false},storage:{state:'unverified',disks:[]},channels:[],attempts};
  async function read(path,parse){
    const started=now();let category='normal',authentication_reason;
    try {if(signal?.aborted)throw new DiagnosticError('timeout','Plazo total agotado.');const response=await transport.get(path);const value=parse(parsePayload(response.body));return {value,authenticated:response.authenticated};}
    catch(error){category=error instanceof DiagnosticError?error.category:'invalid_response';authentication_reason=error.authentication_reason;throw Object.assign(new DiagnosticError(category,'La consulta no pudo completarse.'),{authentication_reason});}
    finally{const finished=now();attempts.push({path,started_at:started.toISOString(),finished_at:finished.toISOString(),duration_ms:Math.max(0,finished-started),category,...(authentication_reason?{authentication_reason}:{})});}
  }
  try{
    const info=await read(PATHS.info,data=>deviceInfo(data,{redact:secrets}));result.device={state:'normal',authenticated:info.authenticated===true,identity:info.value.identity};
  }catch(error){
    result.device={state:['no_connection','timeout'].includes(error.category)?'no_connection':error.category==='unsupported'?'unverified':'error',authenticated:false,category:error.category};
    if(error.category!=='unsupported')return {...result,category:error.category,status:'error'};
  }
  try{
    try{result.channels=(await read(PATHS.channels,modernChannels)).value;result.channels_method='chanStatus';}
    catch(error){if(!['unsupported','invalid_response'].includes(error.category))throw error;result.channels=(await read(PATHS.legacyChannels,legacyChannels)).value;result.channels_method='video_inputs';}
  }catch(error){result.channels_category=error.category;if(error.category==='authentication')return {...result,category:'authentication',status:'error'};}
  // Un intento por endpoint: como máximo tres consultas lógicas, todas GET,
  // sujetas al plazo total existente. Sin reintentos de red/autenticación.
  const storageQueries=[[PATHS.storage,'storage'],[PATHS.storageHdd,'storage_hdd'],[PATHS.hdd,'hdStatus']];
  let storageResolved=false,unknownStorage,formatCategory='unsupported';
  for(const [path,method] of storageQueries){
    try{
      const value=(await read(path,storage)).value;
      if(value.state!=='unverified'){
        result.storage=value;result.storage_method=method;storageResolved=true;break;
      }
      // Una lista vacía o un estado desconocido no son una falla ni prueban normalidad.
      if(!unknownStorage||value.disks.length>unknownStorage.value.disks.length)unknownStorage={value,method};
    }catch(error){
      if(['unsupported','invalid_response'].includes(error.category)){
        if(error.category==='invalid_response')formatCategory='invalid_response';
        continue;
      }
      const communication=['no_connection','timeout','tls','authentication'].includes(error.category);
      result.storage={state:'unverified',disks:[],category:error.category,error_type:communication?'communication':'query'};
      storageResolved=true;break;
    }
  }
  if(!storageResolved){
    result.storage=unknownStorage?{...unknownStorage.value,category:'unverified'}:{state:'unverified',disks:[],category:formatCategory};
    if(unknownStorage)result.storage_method=unknownStorage.method;
  }
  const eventStarted=now();
  const eventResult=await searchHddEvents(transport,{now:eventStarted});
  result.storage.hdd_events=eventResult;
  const eventFinished=now();
  const eventCategory=eventResult.state==='verified'?'normal':eventResult.reason==='endpoint_unavailable'?'unsupported':eventResult.reason||'invalid_response';
  attempts.push({path:PATHS.logSearch,started_at:eventStarted.toISOString(),finished_at:eventFinished.toISOString(),duration_ms:Math.max(0,eventFinished-eventStarted),category:eventCategory});
  const storagePaths=new Set(storageQueries.map(([path])=>path));
  const eventPaths=new Set([PATHS.logSearch]);
  // Conservar todos los intentos y fechas, sin convertir un formato HDD no
  // reconocido (incluso si se agotaron alternativas) en un defecto del dispositivo.
  const recoveredChannels=result.channels_method==='video_inputs'&&!result.channels_category;
  const failed=attempts.find(a=>!(recoveredChannels&&a.path===PATHS.channels&&a.category==='invalid_response')&&!['normal','unsupported'].includes(a.category)&&!(storagePaths.has(a.path)&&a.category==='invalid_response')&&!eventPaths.has(a.path));
  const hddEventFailure=result.storage.hdd_events?.events?.some(event=>event.state==='failure')===true;
  const critical=result.channels.some(c=>c.state==='no_video')||result.storage.state==='error'&&!result.storage.category||hddEventFailure;
  const partial=result.channels_category||result.storage.state==='unverified'||result.device.state==='unverified'||!result.device.authenticated||result.channels.length===0||result.channels.some(c=>c.state==='unverified'||c.state==='no_connection');
  return {...result,category:failed?.category||'normal',status:failed?'error':critical?'critical':partial?'warning':'ok'};
}

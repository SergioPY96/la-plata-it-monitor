import { PATHS } from './transport.js';
import { isDeepStrictEqual } from 'node:util';
import { parsePayload,deviceInfo,modernChannels,legacyChannels,storage } from './parse.js';
import { DiagnosticError } from '../../../diagnostics/errors.js';
import {searchHddEvents} from './hdd-events.js';
import {takeChannelReply} from '../../../diagnostics/channel-evidence.js';
export async function runHikvisionDiagnostic({transport,signal,secrets=[],source='manual',now=()=>new Date(),cache=null,cacheBinding=null,channelEvidence,experimentalChanStatusList=false}={}) {
  const attempts=[];const result={version:1,source,device:{state:'unverified',authenticated:false},storage:{state:'unverified',disks:[]},channels:[],attempts};
  const enabled=typeof cacheBinding==='string'&&/^[a-f0-9]{64}$/.test(cacheBinding);
  const saved=enabled&&cache?.version===1&&cache.binding===cacheBinding?{...cache}:{};
  const next={version:1,binding:cacheBinding},metrics={version:1,identity_hit:false,events_skipped:false,preferred_channels:false};
  const fresh=(row,ttl)=>source==='automatic'&&Number.isFinite(Date.parse(row?.at))&&+now()>=Date.parse(row.at)&&+now()-Date.parse(row.at)<ttl;
  const validIdentity=value=>value&&typeof value==='object'&&!Array.isArray(value)&&Object.entries(value).every(([k,v])=>['manufacturer','model','serial_number','firmware_version','firmware_release_date','device_name'].includes(k)&&(v===null||typeof v==='string'&&v.length<=160));
  let freshAuthentication=false,cachedIdentity=false;
  const parseChannels=data=>{
    const channels=modernChannels(data,{experimentalChanStatusList,profile:result.device.identity});
    // An unvalidated experiment must not replace established legacy evidence,
    // especially a confirmed NO VIDEO. Keep the existing fallback and calls.
    if(channels.some(c=>c.experimental_signal?.profile_validated===false))throw new DiagnosticError('invalid_response','Perfil de señal experimental sin validar.');
    return channels;
  };
  const complete=value=>{if(enabled){value._cache=next;value.cache_metrics={...metrics,logical_attempts:attempts.length};}return value;};
  const disconnected=error=>{result.device={state:['no_connection','timeout'].includes(error.category)?'no_connection':'error',authenticated:false,category:error.category};delete next.identity;delete next.channels;delete next.events;return complete({...result,category:error.category,status:'error'});};
  async function read(path,parse){
    const started=now();let category='normal',authentication_reason,reply;
    try {if(signal?.aborted)throw new DiagnosticError('timeout','Plazo total agotado.');const response=await transport.get(path);reply=response;if(response.authenticated===true)freshAuthentication=true;const value=parse(parsePayload(response.body));return {value,authenticated:response.authenticated};}
    catch(error){category=error instanceof DiagnosticError?error.category:'invalid_response';authentication_reason=error.authentication_reason;reply||=takeChannelReply(error);throw Object.assign(new DiagnosticError(category,'La consulta no pudo completarse.'),{authentication_reason});}
    finally{const finished=now();attempts.push({path,started_at:started.toISOString(),finished_at:finished.toISOString(),duration_ms:Math.max(0,finished-started),category,...(authentication_reason?{authentication_reason}:{})});if(source==='automatic'&&path===PATHS.channels&&typeof channelEvidence==='function'){try{channelEvidence({source,category,reply,model:result.device.identity?.model,firmware:result.device.identity?.firmware_version,profile_source:cachedIdentity?'cached':'observed'});}catch{/* Optional evidence must never change diagnosis or retries. */}}}
  }
  // PostgreSQL jsonb can reorder keys. Only an actual identity value/key change
  // invalidates compatibility; identity refresh must not extend compatibility TTLs.
  const identify=async()=>{const info=await read(PATHS.info,data=>deviceInfo(data,{redact:secrets}));const at=now().toISOString();if(saved.identity&&!isDeepStrictEqual(saved.identity.value,info.value.identity)){delete saved.channels;delete saved.events;delete next.channels;delete next.events;}result.device={state:'normal',authenticated:info.authenticated===true,identity:info.value.identity,identity_observed_at:at,identity_cached:false};if(info.authenticated===true)next.identity={at,value:info.value.identity};};
  try{
    if(enabled&&fresh(saved.identity,3600000)&&validIdentity(saved.identity.value)){cachedIdentity=true;metrics.identity_hit=true;next.identity=saved.identity;result.device={state:'unverified',authenticated:false,identity:saved.identity.value,identity_observed_at:saved.identity.at,identity_cached:true};}
    else await identify();
  }catch(error){
    result.device={state:['no_connection','timeout'].includes(error.category)?'no_connection':error.category==='unsupported'?'unverified':'error',authenticated:false,category:error.category};
    if(error.category!=='unsupported')return disconnected(error);
  }
  try{
    const preferred=enabled&&fresh(saved.channels,21600000)&&saved.channels.method==='video_inputs';metrics.preferred_channels=preferred;
    if(preferred){try{result.channels=(await read(PATHS.legacyChannels,data=>legacyChannels(data,{redact:secrets}))).value;result.channels_method='video_inputs';next.channels=saved.channels;}
      catch(error){delete next.identity;delete next.events;if(!['unsupported','invalid_response'].includes(error.category))throw error;cachedIdentity=false;metrics.identity_hit=false;await identify();result.channels=(await read(PATHS.channels,parseChannels)).value;result.channels_method='chanStatus';next.channels={method:'chanStatus',at:now().toISOString()};}}
    else{try{result.channels=(await read(PATHS.channels,parseChannels)).value;result.channels_method='chanStatus';}
      catch(error){if(!['unsupported','invalid_response'].includes(error.category))throw error;result.channels=(await read(PATHS.legacyChannels,data=>legacyChannels(data,{redact:secrets}))).value;result.channels_method='video_inputs';}
      next.channels={method:result.channels_method,at:now().toISOString()};
      if(cachedIdentity&&saved.channels?.method&&saved.channels.method!==result.channels_method){cachedIdentity=false;metrics.identity_hit=false;delete next.events;await identify();}}
  }catch(error){delete next.channels;delete next.identity;result.channels_category=error.category;if(error.category==='authentication'||cachedIdentity&&['no_connection','timeout','tls'].includes(error.category))return disconnected(error);}
  // Identity is metadata. Only a response from this cycle can confirm communication/authentication.
  if(cachedIdentity&&!freshAuthentication){try{cachedIdentity=false;metrics.identity_hit=false;await identify();}catch(error){return disconnected(error);}}
  if(freshAuthentication){result.device.state='normal';result.device.authenticated=true;}
  if(next.channels){const numbers=result.channels.map(c=>c.number).sort((a,b)=>a-b);if(cachedIdentity&&Array.isArray(saved.channels?.numbers)&&JSON.stringify(numbers)!==JSON.stringify(saved.channels.numbers)){try{cachedIdentity=false;metrics.identity_hit=false;await identify();}catch(error){return disconnected(error);}}if(next.channels)next.channels={...next.channels,numbers};}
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
  const skipEvents=enabled&&fresh(saved.events,21600000)&&saved.events.reason==='unsupported';metrics.events_skipped=skipEvents;
  const eventResult=skipEvents?{state:'unverified',complete:false,reason:'cached_unsupported',last_attempt_at:saved.events.at,events:[]}:await searchHddEvents(transport,{now:eventStarted});
  if(skipEvents)next.events=saved.events;else if(eventResult.reason==='unsupported')next.events={at:now().toISOString(),reason:'unsupported'};
  result.storage.hdd_events=eventResult;
  const eventFinished=now();
  const eventCategory=eventResult.state==='verified'?'normal':eventResult.reason==='endpoint_unavailable'?'unsupported':eventResult.reason||'invalid_response';
  if(!skipEvents)attempts.push({path:PATHS.logSearch,started_at:eventStarted.toISOString(),finished_at:eventFinished.toISOString(),duration_ms:Math.max(0,eventFinished-eventStarted),category:eventCategory});
  const storagePaths=new Set(storageQueries.map(([path])=>path));
  const eventPaths=new Set([PATHS.logSearch]);
  // Conservar todos los intentos y fechas, sin convertir un formato HDD no
  // reconocido (incluso si se agotaron alternativas) en un defecto del dispositivo.
  const recoveredChannels=result.channels_method==='video_inputs'&&!result.channels_category;
  const failed=attempts.find(a=>!(recoveredChannels&&a.path===PATHS.channels&&a.category==='invalid_response')&&!['normal','unsupported'].includes(a.category)&&!(storagePaths.has(a.path)&&a.category==='invalid_response')&&!eventPaths.has(a.path));
  const hddEventFailure=result.storage.hdd_events?.events?.some(event=>event.state==='failure')===true;
  const critical=result.channels.some(c=>c.state==='no_video')||result.storage.state==='error'&&!result.storage.category||hddEventFailure;
  const partial=result.channels_category||result.storage.state==='unverified'||result.device.state==='unverified'||!result.device.authenticated||result.channels.length===0||result.channels.some(c=>c.state==='unverified'||c.state==='no_connection');
  if(!freshAuthentication||['authentication','no_connection','timeout','tls'].includes(result.storage.category)){delete next.identity;delete next.events;}
  return complete({...result,category:failed?.category||'normal',status:failed?'error':critical?'critical':partial?'warning':'ok'});
}

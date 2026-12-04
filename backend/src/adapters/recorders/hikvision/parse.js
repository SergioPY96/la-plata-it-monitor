import { XMLParser, XMLValidator } from 'fast-xml-parser';
import { tagRecordingError } from './recording-technical.js';
import { DiagnosticError } from '../../../diagnostics/errors.js';
const invalid=()=>new DiagnosticError('invalid_response','Respuesta ISAPI no válida.');
const xml=new XMLParser({ignoreAttributes:true,removeNSPrefix:true,parseTagValue:false,processEntities:false,ignoreDeclaration:true,ignorePiTags:true});
export function parsePayload(body,{search=false}={}) {
  if(typeof body!=='string'||!body.trim()||Buffer.byteLength(body)>262144)throw invalid();
  let data;
  try {
    if(body.trim().startsWith('<')){
      if(/<!DOCTYPE|<!ENTITY/i.test(body)||XMLValidator.validate(body)!==true)throw invalid();
      data=xml.parse(body);
    }else data=JSON.parse(body);
    const stack=[[data,0]];let nodes=0;
    while(stack.length){const [node,depth]=stack.pop();if(++nodes>20000||depth>32)throw invalid();if(node&&typeof node==='object')for(const value of Object.values(node))stack.push([value,depth+1]);}
  }catch{throw invalid();}
  if(!data||typeof data!=='object'||Array.isArray(data))throw invalid();
  const response=data.ResponseStatus||data;
  if(response.statusCode!==undefined&&String(response.statusCode)!=='1'){
    if(['badAuthorization','notAuthorized','unauthorized'].includes(response.subStatusCode))throw new DiagnosticError('authentication','Autenticación rechazada.');
    if(search&&['5','6'].includes(String(response.statusCode)))throw tagRecordingError(invalid(),{reason:'request_format_rejected'});
    const unsupported=['notSupport','notSupported','methodNotAllowed'].includes(response.subStatusCode);
    throw new DiagnosticError(unsupported?'unsupported':'device_error',unsupported?'Consulta no compatible.':'El equipo informó un error.');
  }
  return data;
}
const array=value=>value==null?[]:Array.isArray(value)?value:[value];
const bit=value=>value===0||value===1?value:null;
const integer=value=>{const n=typeof value==='string'&&/^\d+$/.test(value)?Number(value):value;return Number.isInteger(n)&&n>=1&&n<=65535?n:null;};
function validatedChannels(items,read){
  if(!Array.isArray(items)||items.length>1024)throw invalid();const seen=new Set();
  return items.map(item=>{if(!item||typeof item!=='object')throw invalid();const result=read(item);if(result.number===null||seen.has(result.number))throw invalid();seen.add(result.number);return result;});
}
export function deviceInfo(data,{redact=[]}={}) {
  const info=data.DeviceInfo;if(!info||typeof info!=='object'||typeof info.model!=='string'||!info.model.trim())throw invalid();
  const safe=value=>typeof value==='string'&&value.trim().length>0&&value.trim().length<=160&&!/[\x00-\x1f\x7f]/.test(value)&&!redact.some(secret=>typeof secret==='string'&&secret&&value.includes(secret))?value.trim():null;
  return {state:'normal',identity:{model:safe(info.model),manufacturer:safe(info.manufacturer),serial_number:safe(info.serialNumber),firmware_version:safe(info.firmwareVersion),firmware_release_date:safe(info.firmwareReleasedDate),device_name:safe(info.deviceName)}};
}
// Local experiment only: no environment/API switch. These profiles were compared
// with contemporary legacy signal evidence, not inferred from PAL/Lite settings.
const channelListProfiles=new Map([
  ['DS-7108HGHI-M1|V4.83.610',{count:8,validated:true}],
  ['DS-7104HGHI-M1/T|V4.83.600',{count:4,validated:true}],
  ['DS-7104HGHI-M1/T|V4.83.614',{count:4,validated:false}]
]);
function experimentalChannelList(data,profile){
  const object=v=>v!==null&&typeof v==='object'&&!Array.isArray(v);
  if(!object(data)||Object.hasOwn(data,'ChanStatus'))throw invalid();
  const envelope=data.ChanStatusList;
  if(!object(envelope)||!Array.isArray(envelope.ChanStatus)||Object.keys(data).length!==1)throw invalid();
  const specification=channelListProfiles.get(profile?.model+'|'+profile?.firmware_version);
  if(!specification)throw invalid(); // Unknown profiles keep the established legacy fallback.
  const items=envelope.ChanStatus;
  if(items.length!==specification.count||items.some(item=>!object(item)||!Number.isInteger(item.chanNo)||item.chanNo<1||item.chanNo>items.length))throw invalid();
  // validatedChannels also rejects duplicate IDs; each unknown flag affects only
  // its own channel. Never turn enable/resolution/record alone into video signal.
  return validatedChannels(items,item=>{
    const online=bit(item.online),signal=bit(item.signal),record=bit(item.record),enabled=bit(item.enable);
    const invalidEnable=Object.hasOwn(item,'enable')&&enabled===null;
    let state='unverified',reason='insufficient_signal_evidence';
    if(!specification.validated)reason='profile_requires_signal_validation';
    else if(invalidEnable)reason='invalid_enable_flag';
    else if(enabled===0)reason='channel_disabled';
    else if(online===1&&signal===0){state='normal';reason='explicit_signal_flags';}
    else if(online===1&&signal===1){state='no_video';reason='explicit_video_loss';}
    else if(online===0&&signal===0){state='no_connection';reason='explicit_offline_flag';}
    // Conflicting or absent online/signal cannot establish signal or recovery.
    return {number:item.chanNo,state,online,record,signal,enabled:enabled===null?null:enabled===1,
      experimental_signal:{version:1,source:'ChanStatusList',profile_validated:specification.validated,reason}};
  });
}
export function modernChannels(data,{experimentalChanStatusList=false,profile}={}) {
  if(experimentalChanStatusList===true&&Object.hasOwn(data,'ChanStatusList'))return experimentalChannelList(data,profile);
  if(!Array.isArray(data.ChanStatus))throw invalid();
  return validatedChannels(data.ChanStatus,item=>{
    const online=bit(item.online),record=bit(item.record),signal=bit(item.signal),enabled=bit(item.enable);
    const state=enabled===0?'unverified':signal===1?'no_video':online===0?'no_connection':signal===0&&online===1?'normal':'unverified';
    return {number:integer(item.chanNo),state,online,record,signal,enabled:enabled===null?null:enabled===1};
  });
}
// Valores resDesc confirmados para F1 y DS-7116HGHI-K1; ampliar solo con evidencia.
// No aceptar patrones abiertos HD*, resoluciones de configuración ni texto arbitrario.
const legacySignalFormats=new Set(['HD720P25','HD720P30','1280*720(HD720P)P25','1280*720(HD720P)P30']);
export function legacyChannels(data,{redact=[]}={}) {
  const list=data.VideoInputChannelList;
  if(list==='')return [];
  if(!list||typeof list!=='object')throw invalid();
  return validatedChannels(array(list.VideoInputChannel),item=>{
    const description=typeof item.resDesc==='string'?item.resDesc.trim().toUpperCase():'';
    const loss=/^NO[ _-]*VIDEO$/.test(description);
    const state=loss?'no_video':legacySignalFormats.has(description)?'signal_present':'unverified';
    // Señal de entrada no implica grabación. Este endpoint no confirma record/online.
    const text=v=>typeof v==='string'&&v.length<=96&&!/[\x00-\x1f\x7f]/.test(v)&&!redact.some(s=>typeof s==='string'&&s&&v.includes(s))?v:null;
    const flag=item.videoInputEnabled,enabled=flag===true||flag===1||flag==='true'||flag==='1'?true:flag===false||flag===0||flag==='false'||flag==='0'?false:null;
    const reason=loss?'explicit_no_video':state==='signal_present'?'validated_signal_format':!Object.hasOwn(item,'resDesc')?'resolution_missing':typeof item.resDesc!=='string'?'resolution_invalid_type':!item.resDesc.trim()?'resolution_empty':'resolution_not_validated';
    // Metadata explains the observation; it does not change signal/record states,
    // mark a channel free, or suppress existing incident rules.
    const legacy_metadata={version:1,source:'video_inputs',reason,res_desc:text(item.resDesc),video_format:text(item.videoFormat),input_port:integer(item.inputPort),video_input_enabled:enabled,enabled_reported:enabled===null?null:flag};
    return {number:integer(item.id),state,online:null,record:null,signal:null,legacy_metadata};
  });
}
// Inventory only: a configured stream is not proof of signal or recording.
export function streamingChannels(data) {
  const list=data.StreamingChannelList;
  if(!list||typeof list!=='object'||Array.isArray(list))throw invalid();
  const items=array(list.StreamingChannel);
  if(!items.length||items.length>4096)throw invalid();
  const streams=new Set(),inputs=new Set();
  for(const item of items){
    if(!item||typeof item!=='object')throw invalid();
    const stream=integer(item.id),explicit=item.Video?.videoInputChannelID;
    if(!stream||streams.has(stream))throw invalid();
    streams.add(stream);
    const encoded=Math.floor(stream/100),slot=stream%100;
    const number=explicit===undefined?(encoded>=1&&slot>=1&&slot<=3?encoded:null):integer(explicit);
    if(!number||number>1024||explicit!==undefined&&encoded>=1&&encoded!==number)throw invalid();
    inputs.add(number);
  }
  return [...inputs].sort((a,b)=>a-b).map(number=>({number}));
}
const nonnegative=value=>{const n=typeof value==='string'&&/^\d+(?:\.\d+)?$/.test(value)?Number(value):value;return typeof n==='number'&&Number.isFinite(n)&&n>=0?n:null;};
// Solo rutas de almacenamiento conocidas. No buscar hdd de forma recursiva:
// una notificación de eventos o una capacidad no prueba salud del disco.
function storageItems(data) {
  const object=value=>value!==null&&typeof value==='object'&&!Array.isArray(value);
  if(!object(data))throw invalid();
  const roots=['Storage','storage','hddList','HDDList','HDStatus'].filter(key=>Object.hasOwn(data,key));
  if(roots.length!==1)throw invalid();
  const root=roots[0];
  if(root==='HDStatus'){
    if(!Array.isArray(data.HDStatus))throw invalid();
    return {items:data.HDStatus,idKey:'hdNo'};
  }
  let list=data[root];
  if(root==='Storage'||root==='storage'){
    if(list==='')return {items:[],idKey:'id'};
    if(!object(list))throw invalid();
    list=list.hddList;
    if(list===undefined)return {items:[],idKey:'id'};
  }
  if(list==='')return {items:[],idKey:'id'};
  if(!object(list))throw invalid();
  const value=list.hdd;
  if(value===undefined||value===null)return {items:[],idKey:'id'};
  const items=Array.isArray(value)?value:[value];
  if(items.some(item=>!object(item)))throw invalid();
  return {items,idKey:'id'};
}
export function storage(data) {
  const {items,idKey}=storageItems(data);
  if(items.length>128)throw invalid();
  const seen=new Set();
  const disks=items.map(item=>{
    if(!item||typeof item!=='object'||Array.isArray(item))throw invalid();
    const id=integer(item[idKey]);
    if(!id||seen.has(id))throw invalid();
    seen.add(id);
    const raw=typeof item.status==='string'?item.status.trim().toLowerCase():null;
    // Unformatted/idle/offline y valores no interpretados no prueban daño físico.
    // Tampoco lo prueban la capacidad, el espacio libre ni una respuesta inválida.
    const state=['ok','normal'].includes(raw)?'normal':['error','abnormal','smartfailed'].includes(raw)?'error':'unverified';
    return {id,state,capacity:nonnegative(item.capacity),free_space:nonnegative(item.freeSpace)};
  });
  return {state:disks.some(d=>d.state==='error')?'error':disks.length&&disks.every(d=>d.state==='normal')?'normal':'unverified',disks};
}

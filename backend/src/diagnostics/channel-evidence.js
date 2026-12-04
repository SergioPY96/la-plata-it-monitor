import {createHmac,randomBytes} from 'node:crypto';
import {XMLParser,XMLValidator} from 'fast-xml-parser';

export const CHANNEL_EVIDENCE_LIMITS=Object.freeze({bodyBytes:16384,recordBytes:8192,records:256,totalBytes:1048576,retentionMs:86400000,captureMs:86400000,samples:32,nodes:2048,depth:10,budgetMs:5});
const replies=new WeakMap();
export function evidenceContentType(value){if(typeof value!=='string'||value==='missing')return 'missing';const t=value.split(';',1)[0].trim().toLowerCase();return ['application/json','application/xml','text/xml','text/plain','text/html'].includes(t)?t:'other';}
// Private, bounded side channel. Never an enumerable field on an error/check.
export function rememberChannelReply(error,reply){if(error&&typeof error==='object')replies.set(error,{http_status:reply.http_status,content_type:evidenceContentType(reply.content_type),body:typeof reply.body==='string'&&Buffer.byteLength(reply.body)<=CHANNEL_EVIDENCE_LIMITS.bodyBytes?reply.body:undefined,body_bytes:reply.body_bytes??(typeof reply.body==='string'?Buffer.byteLength(reply.body):0),complete:reply.complete!==false});return error;}
export function takeChannelReply(error){const reply=replies.get(error);replies.delete(error);return reply;}
export function channelEvidenceConfiguration(env=process.env,now=Date.now()){
 if(env.ISAPI_CHANNEL_EVIDENCE_ENABLED!=='true')return {enabled:false,reason:'not_enabled'};
 const until=env.ISAPI_CHANNEL_EVIDENCE_UNTIL,expires=typeof until==='string'&&/^\d{4}-\d\d-\d\dT\d\d:\d\d:\d\d(?:\.\d{3})?Z$/.test(until)?Date.parse(until):NaN;
 if(!Number.isFinite(expires)||expires-now>CHANNEL_EVIDENCE_LIMITS.captureMs)return {enabled:false,reason:'configuration_invalid'};
 return expires<=now?{enabled:false,reason:'expired'}:{enabled:true,until:new Date(expires).toISOString()};
}
const roots=new Set(['ChanStatus','ChanStatusList','ChannelStatus','ChannelStatusList','VideoInputChannelList','VideoInputChannel','ResponseStatus']);
const fields=['chanNo','id','inputPort','online','signal','record','enable','enabled','videoInputEnabled','resDesc','videoFormat','statusCode','subStatusCode'];
const formats=new Set(['PAL','NTSC','NO VIDEO','HD720P25','HD720P30','1280*720(HD720P)P25','1280*720(HD720P)P30','1080P25 LITE','1080P30 LITE','960*1080(1080PLITE)P25','960*1080(1080PLITE)P30','960*1080(HD1080PLITE)P25']);
const subcodes=new Set(['notSupport','notSupported','methodNotAllowed','badAuthorization','notAuthorized','unauthorized','badXmlContent','badJsonContent','InvalidOperation']);
const models=new Set(['DS-7104HGHI-F1','DS-7108HGHI-F1/N','DS-7108HGHI-M1','DS-7108HGHI-K1','DS-7116HGHI-K1','DS-7104HGHI-M1','DS-7104HGHI-K1','DS-7104HGHI-M1/T']);
const type=v=>v===null?'null':Array.isArray(v)?'array':typeof v;
const sensitive=(value,secrets)=>typeof value==='string'&&secrets.some(s=>typeof s==='string'&&s.length>0&&value.includes(s));
function atom(key,value,secrets){
 const entry={type:type(value)};
 if(sensitive(String(value),secrets))return {...entry,value:'redacted'};
 if(['chanNo','id','inputPort'].includes(key)){const n=typeof value==='string'&&/^\d{1,4}$/.test(value)?Number(value):value;entry.value=Number.isInteger(n)&&n>=0&&n<=1024?n:'other';}
 else if(['online','signal','record','enable','enabled','videoInputEnabled'].includes(key))entry.value=[0,1,true,false,'0','1','true','false'].some(v=>v===value)?value:'other';
 else if(key==='resDesc'||key==='videoFormat')entry.value=typeof value==='string'&&formats.has(value.trim().toUpperCase())?value.trim().toUpperCase():'other';
 else if(key==='statusCode')entry.value=/^[1-7]$/.test(String(value))?Number(value):'other';
 else if(key==='subStatusCode')entry.value=subcodes.has(value)?value:'other';
 return entry;
}
const parser=new XMLParser({ignoreAttributes:true,removeNSPrefix:true,parseTagValue:false,processEntities:false,ignoreDeclaration:true,ignorePiTags:true});
export function summarizeChannelReply(reply={},category='invalid_response',secrets=[]){
 const start=performance.now(),status=Number.isInteger(reply.http_status)&&reply.http_status>=100&&reply.http_status<=599?reply.http_status:null;
 const base={http_status:status,http_class:status?Math.floor(status/100)+'xx':'unavailable',content_type:evidenceContentType(reply.content_type),category:['normal','unsupported','invalid_response','authentication','no_connection','timeout','tls','device_error'].includes(category)?category:'other',response_kind:'unavailable',format:'unknown'};
 if(category==='authentication'||[401,403].includes(status))return {...base,response_kind:'authentication'};
 if(Number(reply.body_bytes)>CHANNEL_EVIDENCE_LIMITS.bodyBytes)return {...base,response_kind:'size_limited'};
 if(reply.complete===false)return {...base,response_kind:'incomplete'};
 if(typeof reply.body!=='string')return {...base,response_kind:Number(reply.body_bytes)>CHANNEL_EVIDENCE_LIMITS.bodyBytes?'size_limited':'unavailable'};
 if(Buffer.byteLength(reply.body)>CHANNEL_EVIDENCE_LIMITS.bodyBytes)return {...base,response_kind:'size_limited'};
 if(!reply.body.trim())return {...base,response_kind:'empty'};
 let data;const body=reply.body.trim();base.format=body.startsWith('<')?'xml':'json';
 try{if(base.format==='xml'){if(/<!DOCTYPE|<!ENTITY/i.test(body)||XMLValidator.validate(body)!==true)return {...base,response_kind:'malformed'};data=parser.parse(body);}else data=JSON.parse(body);}catch{return {...base,response_kind:'malformed'};}
 if(!data||typeof data!=='object'||Array.isArray(data))return {...base,response_kind:'unrecognized'};
 const top=Object.keys(data),structure={roots:top.map(k=>roots.has(k)&&!sensitive(k,secrets)?k:'other').slice(0,8),root_shapes:top.slice(0,8).map(k=>({name:roots.has(k)&&!sensitive(k,secrets)?k:'other',type:type(data[k]),...(Array.isArray(data[k])?{count:Math.min(data[k].length,1024)}:{})})),root_count:top.length,samples:[],unknown_fields:0,truncated:false};
 let count=0;const stack=[[data,0,'document']];
 while(stack.length){
  if(++count>CHANNEL_EVIDENCE_LIMITS.nodes||performance.now()-start>CHANNEL_EVIDENCE_LIMITS.budgetMs)return {...base,response_kind:'analysis_limited'};
  const [node,depth,parent]=stack.pop();if(depth>CHANNEL_EVIDENCE_LIMITS.depth){structure.truncated=true;continue;}
  if(!node||typeof node!=='object')continue;
  if(!Array.isArray(node)){
   const keys=Object.keys(node),recognized=fields.filter(k=>Object.hasOwn(node,k));structure.unknown_fields+=keys.filter(k=>!fields.includes(k)&&!roots.has(k)).length;
   if(recognized.length&&structure.samples.length<CHANNEL_EVIDENCE_LIMITS.samples){const entry={container:roots.has(parent)?parent:'other',fields:{}};for(const k of recognized)entry.fields[k]=atom(k,node[k],secrets);structure.samples.push(entry);}
   else if(recognized.length)structure.truncated=true;
  }
  for(const [key,value]of Object.entries(node))if(value&&typeof value==='object'&&(Array.isArray(node)||roots.has(key)))stack.push([value,depth+1,Array.isArray(node)?parent:key]);
 }
 const responseCode=data.ResponseStatus?.statusCode;
 const incompatible=category==='unsupported'||['notSupport','notSupported','methodNotAllowed'].includes(data.ResponseStatus?.subStatusCode);
 const hasSignalFields=structure.samples.some(s=>Object.hasOwn(s.fields,'chanNo')&&Object.hasOwn(s.fields,'signal')&&Object.hasOwn(s.fields,'online'));
 return {...base,response_kind:incompatible?'incompatible':responseCode!==undefined&&String(responseCode)!=='1'?'device_response':category==='normal'?(hasSignalFields?'valid':'incomplete_schema'):structure.samples.length?'unrecognized_schema':'unrecognized',structure};
}
export function createChannelEvidenceStore(config=channelEvidenceConfiguration(),{now=Date.now,monotonicNow=()=>performance.now(),cleanupTimer=true}={}){
 const key=randomBytes(32),until=Date.parse(config.until),started=now(),monoStart=monotonicNow();let entries=[],bytes=0,dropped=0,closed=false;
 const valid=config.enabled===true&&Number.isFinite(until)&&until>started&&until-started<=CHANNEL_EVIDENCE_LIMITS.captureMs;
 const hash=id=>createHmac('sha256',key).update(String(id)).digest('hex').slice(0,24);
 const purge=()=>{const cutoff=monotonicNow()-CHANNEL_EVIDENCE_LIMITS.retentionMs;entries=entries.filter(e=>{if(e.mono<=cutoff){bytes-=e.bytes;return false;}return true;});};
 const active=()=>!closed&&valid&&now()<until&&monotonicNow()-monoStart<until-started;
 const timer=valid&&cleanupTimer?setInterval(purge,60000):null;timer?.unref();
 return {active,
  record(deviceId,event,secrets=[]){
   if(!active()||event.source!=='automatic')return false;purge();
   const model=typeof event.model==='string'&&models.has(event.model)&&!sensitive(event.model,secrets)?event.model:'other';
   const firmware=typeof event.firmware==='string'&&/^V\d{1,2}\.\d{1,2}\.\d{1,4}$/.test(event.firmware)&&!sensitive(event.firmware,secrets)?event.firmware:'other';
   const time=now(),record={version:1,observed_at:new Date(time).toISOString(),expires_at:new Date(time+CHANNEL_EVIDENCE_LIMITS.retentionMs).toISOString(),device_key:hash(deviceId),model,firmware,profile_source:['observed','cached','inventory'].includes(event.profile_source)?event.profile_source:'inventory',...summarizeChannelReply(event.reply,event.category,secrets)};
   const size=Buffer.byteLength(JSON.stringify(record));if(size>CHANNEL_EVIDENCE_LIMITS.recordBytes){dropped++;return false;}
   while(entries.length&&(entries.length>=CHANNEL_EVIDENCE_LIMITS.records||bytes+size>CHANNEL_EVIDENCE_LIMITS.totalBytes)){bytes-=entries.shift().bytes;dropped++;}
   entries.push({time,mono:monotonicNow(),record,bytes:size});bytes+=size;return true;
  },
  list(deviceId,{limit=20,offset=0}={}){if(!Number.isInteger(limit)||limit<1||limit>50||!Number.isInteger(offset)||offset<0||offset>2147483647)throw Error('Invalid evidence pagination');purge();const rows=entries.filter(e=>e.record.device_key===hash(deviceId));return {read_only:true,network_requests:0,ephemeral:true,capture_enabled:active(),capture_until:valid?new Date(until).toISOString():null,reason:valid?(active()?'collecting':'expired'):['not_enabled','configuration_invalid','expired'].includes(config.reason)?config.reason:'disabled',retention_hours:24,limits:{record_bytes:CHANNEL_EVIDENCE_LIMITS.recordBytes,total_records:CHANNEL_EVIDENCE_LIMITS.records,total_serialized_bytes:CHANNEL_EVIDENCE_LIMITS.totalBytes},dropped_records:dropped,total:rows.length,limit,offset,records:JSON.parse(JSON.stringify(rows.slice(offset,offset+limit).map(e=>e.record)))};},
  close(){closed=true;if(timer)clearInterval(timer);entries=[];bytes=0;key.fill(0);}
 };
}

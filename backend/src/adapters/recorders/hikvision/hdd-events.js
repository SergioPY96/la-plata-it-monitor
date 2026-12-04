import {createHash,randomUUID} from 'node:crypto';
import {parsePayload} from './parse.js';
import {DiagnosticError} from '../../../diagnostics/errors.js';

export const HDD_LOG_PATH='/ISAPI/ContentMgmt/logSearch';
const MAX_MATCHES=100,LOOKBACK_MS=24*60*60*1000;
const invalid=()=>new DiagnosticError('invalid_response','La respuesta de eventos HDD no es interpretable.');
const text=value=>typeof value==='string'&&value.length<=4096?value.trim():'';

export function buildHddLogSearch({now=new Date(),lookbackMs=LOOKBACK_MS,searchId=randomUUID(),format='metaId'}={}){
 const end=now instanceof Date?now:new Date(now),start=new Date(end.getTime()-lookbackMs);
 if(!Number.isFinite(end.getTime())||!Number.isFinite(start.getTime())||lookbackMs<60000||lookbackMs>7*24*60*60*1000||!/^[0-9a-f-]{36}$/i.test(searchId))throw invalid();
 if(!['metaId','legacy'].includes(format))throw invalid();
 const stamp=value=>value.toISOString().replace(/\.\d{3}Z$/,'Z');
 const filter=format==='metaId'?'<metaId>log.std-cgi.com</metaId>':'<languageID>0</languageID><channelID>0</channelID><LogTypeList><logType>ALL</logType></LogTypeList>';
 return `<?xml version="1.0" encoding="UTF-8"?><CMSearchDescription version="2.0" xmlns="http://www.isapi.org/ver20/XMLSchema"><searchID>${searchId}</searchID>${filter}<timeSpanList><timeSpan><startTime>${stamp(start)}</startTime><endTime>${stamp(end)}</endTime></timeSpan></timeSpanList><searchResultPostion>0</searchResultPostion><maxResults>${MAX_MATCHES}</maxResults></CMSearchDescription>`;
}

function failureCode(code,content){
 const normalized=code.toLowerCase().replace(/[^a-z0-9]/g,'');const evidence=code+' '+content;
 if(/hdd\s+read\s+and\s+write\s+error\s+(?:start|end|stop|clear|recovered)/i.test(evidence))return 'read_write_error';
 if(['diskerror','hdderror','severehdfailure','hdbadblock'].includes(normalized))return 'disk_error';
 if(['diskunformat','raidexception'].includes(normalized))return 'storage_error';
 if(/(?:hard.?disk|hdd|disk)\s+(?:read\s*\/\s*write|read|write)?\s*(?:error|failure|failed|bad\s*block)/i.test(evidence))return 'disk_error';
 return null;
}
function transition(content,eventState){
 // El texto explícito del log prevalece sobre eventState: Hikvision puede
 // presentar un evento "Start" como inactivo al consultar el registro luego.
 if(/\b(?:read\s+and\s+write\s+error\s+)?(?:end|stop|clear(?:ed)?|recover(?:ed|y)?)\b/i.test(content))return 'recovery';
 if(/\b(?:read\s+and\s+write\s+error\s+)?(?:start|error|failure|failed|bad\s*block|abnormal)\b/i.test(content))return 'failure';
 if(eventState.toLowerCase()==='inactive')return 'recovery';
 if(eventState.toLowerCase()==='active')return 'failure';
 return null;
}
function entry(value){
 if(!value||typeof value!=='object'||Array.isArray(value))throw invalid();
 // The DVR 08 returns descriptors inside searchMatchItem, not flat log entries.
 if(value.logDescriptor!==undefined){
  if(!value.logDescriptor||typeof value.logDescriptor!=='object'||Array.isArray(value.logDescriptor))throw invalid();
  value=value.logDescriptor;
 }
 const code=text(value.eventType||value.type||value.logType||value.metaID||value.metaId);
 const content=text(value.content||value.description||value.eventDescription||value.eventTypeDescription||value.infoContent);
 if(!code&&!content)throw invalid();
 const time=text(value.dateTime||value.Time||value.time||value.eventTime||value.startTime||value.StartDateTime);
 const milliseconds=Date.parse(time);if(!/^\d{4}-\d{2}-\d{2}T\d{2}:\d{2}:\d{2}(?:\.\d+)?(?:Z|[+-]\d{2}:\d{2})$/.test(time)||!Number.isFinite(milliseconds))throw invalid();
 const calendar=Date.parse(time.slice(0,10)+'T00:00:00Z');
 if(!Number.isFinite(calendar)||new Date(calendar).toISOString().slice(0,10)!==time.slice(0,10))throw invalid();
 // Do not guess that a proprietary metadata ID means a read/write failure.
 // A known diskerror token is generic; the specific English text is independent evidence.
 const token=/^log\.(?:hikvision|std-cgi)\.com\/[A-Za-z]+\/([A-Za-z]+)(?:\/\d+)?$/.exec(code)?.[1];
 const matched=failureCode(token||code,content);
 if(!matched){if(/hdd|disk|storage|hderror|read.*write/i.test(code+' '+content))throw invalid();return null;}
 const state=transition(content+' '+code,text(value.eventState||value.state));if(!state)throw invalid();
 const disk=text(value.diskID||value.diskId||value.hddID||value.hddId)||((content.match(/\b(?:disk|hdd)\s*#?\s*(\d+)\b/i)||[])[1]||null);
 if(disk!==null&&!/^[A-Za-z0-9_.-]{1,32}$/.test(disk))throw invalid();
 const channel=text(value.channelID||value.chanNo||value.channelNo);
 if(channel&&!/^[A-Za-z0-9_.-]{1,32}$/.test(channel))throw invalid();
 // localId is a log resource identifier; no validated evidence makes it a disk or camera ID.
 const local=text(value.localId);if(local&&!/^[A-Za-z0-9_.-]{1,32}$/.test(local))throw invalid();
 const identity=[matched,state,new Date(milliseconds).toISOString(),disk||'',channel||''];if(local)identity.push(local);
 const fingerprint=createHash('sha256').update(identity.join('|')).digest('hex');
 return {code:matched,state,event_at:new Date(milliseconds).toISOString(),disk_id:disk,channel_id:channel,fingerprint,...(local?{source_local_id:local}:{})};
}

export function parseHddLogResult(data){
 const root=data?.CMSearchResult||data?.LogSearchResult||null;if(!root||typeof root!=='object'||Array.isArray(root))throw invalid();
 const status=text(root.responseStatusStrg||root.statusString||root.status).toUpperCase();
 const bool=String(root.responseStatus).toLowerCase();
 if(!['true','false'].includes(bool))throw invalid();
 if(bool==='false'&&status!=='NO MATCHES')throw new DiagnosticError('device_error','El DVR rechazó la búsqueda de eventos.');
 if(!['OK','MORE','TRUE','SUCCESS','NO MATCHES'].includes(status))throw invalid();
 const list=root.matchList||root.logList||root.logs||{};
 if(typeof list!=='object'||Array.isArray(list))throw invalid();
 if(Object.keys(list).some(k=>!['matchElement','searchMatchItem','log','Log'].includes(k)))throw invalid();
 if(Object.keys(list).filter(k=>['matchElement','searchMatchItem','log','Log'].includes(k)).length>1)throw invalid();
 let raw=list.matchElement??list.searchMatchItem??list.log??list.Log??[];
 if(raw===''||raw===null||raw===undefined)raw=[];else if(!Array.isArray(raw))raw=[raw];
 if(raw.length>MAX_MATCHES)throw invalid();
 const count=root.numOfMatches??root.totalMatches??root.totalCount;
 if(typeof count!=='number'&&(typeof count!=='string'||!/^\d+$/.test(count)))throw invalid();
 const declared=Number(count);
 if(!Number.isSafeInteger(declared)||declared<0||declared>10000000)throw invalid();
 if(status==='NO MATCHES'&&(declared!==0||raw.length!==0))throw invalid();
 const events=[];let uninterpreted=0;
 for(const value of raw){try{const event=entry(value);if(event)events.push(event);}catch{uninterpreted++;}}
 const complete=status!=='MORE'&&declared===raw.length&&uninterpreted===0;
 return {state:complete?'verified':'partial',complete,declared_count:declared,received_count:raw.length,events,...(uninterpreted?{uninterpreted_count:uninterpreted}: {})};
}

export async function searchHddEvents(transport,{now=new Date(),lookbackMs=LOOKBACK_MS,format='metaId'}={}){
 if(!transport||typeof transport.searchLogs!=='function')return {state:'unverified',complete:false,reason:'endpoint_unavailable',events:[]};
 const started=now instanceof Date?now:new Date(now),body=buildHddLogSearch({now:started,lookbackMs,format});
 try{
  const response=await transport.searchLogs(body),parsed=parseHddLogResult(parsePayload(response.body,{search:true}));
  return {...parsed,window:{start:new Date(started.getTime()-lookbackMs).toISOString(),end:started.toISOString()},authenticated:response.authenticated===true};
 }catch(error){
  const category=error instanceof DiagnosticError?error.category:['unsupported','authentication','tls','no_connection','timeout','device_error'].includes(error?.category)?error.category:'invalid_response';
  return {state:['unsupported','authentication','tls','no_connection','timeout'].includes(category)?'unverified':'partial',complete:false,reason:category,events:[],window:{start:new Date(started.getTime()-lookbackMs).toISOString(),end:started.toISOString()}};
 }
}

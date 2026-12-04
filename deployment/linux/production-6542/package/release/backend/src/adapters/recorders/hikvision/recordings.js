import { searchShape,dateShape,wireShape,safeReason,failRecording,tagRecordingError,recordingErrorTechnical } from './recording-technical.js';
import { randomUUID } from 'node:crypto';
import { parsePayload } from './parse.js';
import { PATHS } from './transport.js';
import { DiagnosticError } from '../../../diagnostics/errors.js';
import { parseDvrInstant,dateParts,timeZone,displayDvrDate } from './recording-time.js';
const invalid=()=>new DiagnosticError('invalid_response','Respuesta de grabaciones no interpretable.');
const object=value=>value!==null&&typeof value==='object'&&!Array.isArray(value);
const items=value=>value==null?[]:Array.isArray(value)?value:[value];
const integer=value=>typeof value==='number'&&Number.isInteger(value)?value:typeof value==='string'&&/^\d+$/.test(value.trim())?Number(value):null;
export const RECORDING_PERIODS=Object.freeze({'15m':Object.freeze({minutes:15,chunk:15,label:'15 minutos'}),'24h':Object.freeze({minutes:1440,chunk:360,label:'24 horas'}),'7d':Object.freeze({minutes:10080,chunk:1440,label:'7 días'})});
export function recordingPeriod(value='15m'){if(typeof value!=='string'||!Object.hasOwn(RECORDING_PERIODS,value))throw new DiagnosticError('configuration','Seleccione 15 minutos, 24 horas o 7 días.',400);return RECORDING_PERIODS[value];}
export function recordingWindow(data,now=new Date(),period='15m'){
  const selected=recordingPeriod(period),time=data.Time;if(!object(time)||typeof time.localTime!=='string')throw invalid();
  const zone=typeof time.timeZone==='string'?time.timeZone.trim():time.timeZone??null;if(zone!==null&&(typeof zone!=='string'||zone.length>128||/[\x00-\x1f]/.test(zone)))throw invalid();
  const clock=parseDvrInstant(time.localTime,time.timeType==='UTC'?'UTC':zone),start=clock.ms-selected.minutes*60000;
  return {start:new Date(start).toISOString(),end:new Date(clock.ms).toISOString(),local_start:displayDvrDate(start,zone,clock.offset),local_end:displayDvrDate(clock.ms,zone,clock.offset),dvr_local_time:time.localTime.trim(),time_zone:zone,utc_offset_minutes:clock.offset,display_utc_offset_minutes:timeZone(zone)?.offsetAt(clock.ms)??clock.offset,clock_difference_seconds:Math.round((clock.ms-now.getTime())/1000),duration_minutes:selected.minutes,period,period_label:selected.label};
}
export function recordingIntervals(window){const selected=recordingPeriod(window.period);const result=[];for(let end=Date.parse(window.end),start=Date.parse(window.start);end>start;){const begin=Math.max(start,end-selected.chunk*60000);result.push({...window,start:new Date(begin).toISOString(),end:new Date(end).toISOString()});end=begin;}return result;}
export function recentRecordingIntervals(window){const total=recordingPeriod(window.period).minutes,end=Date.parse(window.end),cuts=window.period==='7d'?[15,60,1440,total]:[15,60,360,total],result=[];let previous=0;for(const minutes of [...new Set(cuts.map(x=>Math.min(total,x)))]){if(minutes<=previous)continue;result.push({...window,start:new Date(end-minutes*60000).toISOString(),end:new Date(end-previous*60000).toISOString()});previous=minutes;}return result;}
export function recordingTrack(number){if(!Number.isInteger(number)||number<1||number>65535)throw invalid();return number*100+1;}
export function searchDescription({searchId,track,window,variant='trackList',position=0,maxResults=1,positionTag=variant==='trackList'?'searchResultPostion':'searchResultPosition',xmlNamespace='none'}){
  if(!['none','isapi'].includes(xmlNamespace)||track%100!==1||track>6553501||!['searchResultPosition','searchResultPostion'].includes(positionTag)||!/^[a-f0-9-]{36}$/i.test(searchId)||!Number.isInteger(track)||track<101||!['trackList','trackIDList'].includes(variant)||!Number.isInteger(position)||position<0||position>10000||!Number.isInteger(maxResults)||maxResults<1||maxResults>40)throw invalid();
  if(!window||Date.parse(window.end)<=Date.parse(window.start)||window.timestamp_basis==='dvr_local'&&(!Number.isInteger(window.utc_offset_minutes)||Math.abs(window.utc_offset_minutes)>840))throw invalid();
  const wire=stamp=>new Date(parseDvrInstant(stamp).ms+(window.timestamp_basis==='dvr_local'?window.utc_offset_minutes*60000:0)).toISOString().replace('.000Z','Z');const start=wire(window.start),end=wire(window.end);
  return '<?xml version="1.0" encoding="UTF-8"?><CMSearchDescription'+(xmlNamespace==='isapi'?' version="2.0" xmlns="http://www.isapi.org/ver20/XMLSchema"':'')+'><searchID>'+searchId+'</searchID><'+variant+'><trackID>'+track+'</trackID></'+variant+'><timeSpanList><timeSpan><startTime>'+start+'</startTime><endTime>'+end+'</endTime></timeSpan></timeSpanList>'+ (variant==='trackIDList'?'<contentTypeList><contentType>video</contentType></contentTypeList>':'')+'<maxResults>'+maxResults+'</maxResults><'+positionTag+'>'+position+'</'+positionTag+'><metadataList><metadataDescriptor>//recordType.meta.std-cgi.com</metadataDescriptor></metadataList></CMSearchDescription>';
}
export function parseRecordingSearch(data,{searchId,track,window,videoOnly=false,position=0,expectedTotal=null}){
  const summary={...searchShape(data,searchId),zone_supported:timeZone(window.time_zone)!==null},result=data?.CMSearchResult;
  const reject=reason=>{throw failRecording(reason,summary);};
  if(!object(result))reject('root_unrecognized');
  if(!summary.search_id_matches)reject('search_id_mismatch');
  if(summary.flag==='other')reject('response_flag_invalid');
  const success=summary.flag==='true',status=summary.status;
  if(status==='INVALID TRACK ID')throw failRecording('track_unsupported',summary,'unsupported');
  if(!['OK','MORE','NO MATCHES'].includes(status)||!success&&status!=='NO MATCHES')reject('response_status_invalid');
  const declared=integer(result.numOfMatches),countValid=declared!==null&&declared>=0&&declared<=1000000;
  let list=result.matchList,extra=summary.extra_list_fields;
  if(Array.isArray(list)){
    if(list.length>256)reject('page_size_limit');
    const flattened=[];
    for(const entry of list){
      if(!object(entry))reject('list_unrecognized');
      if(Object.hasOwn(entry,'searchMatchItem')&&Object.hasOwn(entry,'matchElement'))reject('list_ambiguous');
      const key=Object.hasOwn(entry,'searchMatchItem')?'searchMatchItem':Object.hasOwn(entry,'matchElement')?'matchElement':null;
      if(!key)reject('list_unrecognized');extra+=Object.keys(entry).filter(k=>k!==key).length;
      const records=items(entry[key]);if(records.length+flattened.length>256)reject('page_size_limit');flattened.push(...records);
    }
    list={searchMatchItem:flattened};
  }
  if(list!==undefined&&list!==''&&!object(list))reject('list_unrecognized');
  if(object(list)&&Object.hasOwn(list,'searchMatchItem')&&Object.hasOwn(list,'matchElement'))reject('list_ambiguous');
  if(object(list)&&Object.keys(list).length&&!Object.hasOwn(list,'searchMatchItem')&&!Object.hasOwn(list,'matchElement'))reject('list_unrecognized');
  const matches=items(list?.searchMatchItem??list?.matchElement);
  if(matches.length>256)reject('page_size_limit');
  summary.received_count=matches.length;summary.requested_page_exceeded=matches.length>40;
  // numOfMatches is a page count on some firmware and a total on others.
  // MORE plus a larger count establishes a total hint, not a malformed page.
  const totalHint=expectedTotal??(countValid&&status==='MORE'&&declared>matches.length?declared:null);
  summary.position=position;
  if(totalHint!==null)summary.expected_total=totalHint;
  const echoed=['searchResultPosition','searchResultPostion'].filter(key=>Object.hasOwn(result,key));
  const offsetInvalid=echoed.some(key=>integer(result[key])!==position);
  const countIssue=!countValid?'count_missing_or_invalid':
    declared!==matches.length&&!(status==='MORE'&&declared>matches.length)&&!(expectedTotal!==null&&declared===expectedTotal)?'count_mismatch':
    expectedTotal!==null&&declared!==matches.length&&declared!==expectedTotal?'count_mismatch':
    totalHint!==null&&(position+matches.length>totalHint||(status==='MORE'?position+matches.length>=totalHint:position+matches.length!==totalHint))?'count_mismatch':null;
  const envelopeIssue=offsetInvalid?'position_mismatch':countIssue|| (extra?'list_unrecognized':null);
  if(matches.length===0){
    if(envelopeIssue)reject(envelopeIssue);
    if(status==='MORE')reject('response_status_invalid');
    return {state:'not_found',matches:0,segments:[],has_more:false,invalid_items:0,technical:{...summary,reason:'ok'}};
  }
  if(!success||status==='NO MATCHES')reject('response_status_invalid');
  const segments=[],issues=[];let invalidItems=0;const instant=value=>{if(window.timestamp_basis!=='dvr_local')return parseDvrInstant(value,window.time_zone).ms;const p=dateParts(value);return p.offset===null||p.offset===0?p.wall-window.utc_offset_minutes*60000:parseDvrInstant(value,window.time_zone).ms;};
  const issue=(reason,field,index,value)=>{invalidItems++;if(issues.length<8)issues.push({reason,field,index,...(field==='start_time'||field==='end_time'?{date:dateShape(value)}:{})});};
  for(let index=0;index<matches.length;index++){
    const item=matches[index];
    if(!object(item)){issue('item_invalid','item',index);continue;}
    if(integer(item.trackID)!==track){issue('track_mismatch','track',index);continue;}
    const span=item.timeSpan??item,media=item.mediaSegmentDescriptor;
    if(!object(span)||media!==undefined&&media!==''&&!object(media)){issue('item_invalid','item',index);continue;}
    const type=media?.contentType??media?.contenType??item.contentType;
    if(type!==undefined?typeof type!=='string'||type.trim().toLowerCase()!=='video':!videoOnly){issue('media_type_invalid','media_type',index);continue;}
    let start,end;
    try{start=instant(span.startTime);}
    catch(error){issue(safeReason(error.recording_reason),'start_time',index,span.startTime);continue;}
    try{end=instant(span.endTime);}
    catch(error){issue(safeReason(error.recording_reason),'end_time',index,span.endTime);continue;}
    if(end<=start){issue('segment_order_invalid','time_span',index);continue;}
    if(start>=Date.parse(window.end)||end<=Date.parse(window.start)){issue('segment_outside_interval','time_span',index);continue;}
    segments.push({segment_start:new Date(start).toISOString(),segment_end:new Date(end).toISOString()});
  }
  const reason=envelopeIssue||issues[0]?.reason||'ok';
  const technical={...summary,reason,valid_segments:segments.length,invalid_segments:invalidItems,issues,...(matches[0]?{first_segment_time_shapes:{start:dateShape((matches[0].timeSpan??matches[0]).startTime),end:dateShape((matches[0].timeSpan??matches[0]).endTime)}}:{})};
  if(!segments.length)throw failRecording(reason==='ok'?'item_invalid':reason,technical);
  segments.sort((a,b)=>Date.parse(b.segment_start)-Date.parse(a.segment_start)||Date.parse(b.segment_end)-Date.parse(a.segment_end));
  return {state:'found',expected_total:totalHint,matches:matches.length,...segments[0],segments,has_more:status==='MORE',invalid_items:invalidItems,...(envelopeIssue?{incomplete_reason:envelopeIssue}:{}),technical};
}
export async function runRecordingVerification({transport,channels,signal,now=()=>new Date(),searchLimit=256,period='15m',pageLimit=8,channelLimit=16,recentFirst=false,timestampBasis='protocol'}){
  recordingPeriod(period);if(!['protocol','dvr_local'].includes(timestampBasis))throw invalid();
  const result={version:3,source:'manual',kind:'recordings',scope:'main_stream',period,status:'warning',category:'normal',window:null,channels:channels.map(number=>({number,track_id:recordingTrack(number),state:'unverified',search_complete:false,latest_verified:false,last_recording_at:null})),attempts:[]};
  async function read(path,method,work,parse,number,query){
    const started=now();let category='normal',technical;
    try{
      if(signal?.aborted)throw new DiagnosticError('timeout','Plazo total agotado.');
      const response=await work(),wire=wireShape(response);let data;
      try{data=parsePayload(response.body,{search:method==='POST'});}
      catch(error){technical={...wire,...(recordingErrorTechnical(error)||{}),reason:recordingErrorTechnical(error)?.reason|| (error.category==='authentication'?'authentication_rejected':error.category==='unsupported'?'endpoint_unsupported':error.category==='device_error'?'device_response_error':wire.xml_forbidden_declaration?'xml_forbidden_declaration':wire.xml_well_formed===false?'xml_malformed':'payload_invalid')};throw error;}
      try{const value=parse(data);technical={...wire,...(value.technical||{reason:'ok'})};return value;}
      catch(error){technical={...wire,...(method==='POST'?searchShape(data):{}),...(recordingErrorTechnical(error)||{reason:safeReason(error.recording_reason)})};throw error;}
    }catch(error){
      category=error instanceof DiagnosticError?error.category:'invalid_response';
      technical=technical||recordingErrorTechnical(error)||{reason:'transport_error'};
      throw tagRecordingError(new DiagnosticError(category,'No se pudo verificar la grabación.'),technical);
    }finally{
      const finished=now();result.attempts.push({path,method,...(number?{channel_number:number}:{}),...(query||{}),category,...(technical?{technical}:{}),started_at:started.toISOString(),finished_at:finished.toISOString(),duration_ms:Math.max(0,finished-started)});
    }
  }
  if(!channels.length){result.category='inventory_empty';return result;}
  try{result.window=await read(PATHS.time,'GET',()=>transport.get(PATHS.time),data=>recordingWindow(data,now(),period));result.window.timestamp_basis=timestampBasis;if(timestampBasis==='dvr_local'){result.window.local_start=displayDvrDate(Date.parse(result.window.start),null,result.window.utc_offset_minutes);result.window.local_end=displayDvrDate(Date.parse(result.window.end),null,result.window.utc_offset_minutes);result.window.display_utc_offset_minutes=result.window.utc_offset_minutes;}}
  catch(error){result.category=error.category==='invalid_response'?'invalid_time':error.category;result.status='error';for(const channel of result.channels){channel.category=result.category;channel.technical=recordingErrorTechnical(error);}return result;}
  const profiles=[{variant:'trackList',positionTag:'searchResultPosition'},{variant:'trackIDList',positionTag:'searchResultPosition'},{variant:'trackList',positionTag:'searchResultPostion'},{variant:'trackList',positionTag:'searchResultPostion',xmlNamespace:'isapi'}];
  let queries=0,profile=0,stop;const intervals=recentFirst?recentRecordingIntervals(result.window):recordingIntervals(result.window);
  for(const channel of result.channels){
    channel.intervals=[];let channelQueries=0,problem=false,latestConfirmed=false;
    const pending=intervals.map(interval=>({...interval}));
    while(pending.length&&!latestConfirmed){
      const interval=pending.shift();
      const coverage={start:interval.start,end:interval.end,pages:0,complete:false};channel.intervals.push(coverage);
      // XX01 identifica el flujo principal. Cada perfil separa el contenedor y el nombre del desplazamiento.
      const args={searchId:randomUUID(),track:channel.track_id,window:interval,videoOnly:true},seen=new Set(),seenSegments=new Set();let position=0,finished=false,expectedTotal=null,subdivide=false,intervalLatest=null;
      for(let page=0;page<pageLimit;page++){
        let observation,candidate=profile;
        for(let attempt=0;attempt<profiles.length;attempt++){
          const limit=stop||(signal?.aborted?'timeout':queries>=searchLimit||channelQueries>=channelLimit?'query_limit':null);
          if(limit){channel.category=limit;channel.technical={reason:limit==='query_limit'?'query_limit':'transport_error'};problem=true;break;}
          try{
            queries++;channelQueries++;
            observation=await read(PATHS.search,'POST',()=>transport.search(searchDescription({...args,...profiles[candidate],position,maxResults:40})),data=>parseRecordingSearch(data,{...args,position,expectedTotal}),channel.number,{interval_start:interval.start,interval_end:interval.end,position,schema_variant:profiles[candidate].variant,position_tag:profiles[candidate].positionTag,xml_namespace:profiles[candidate].xmlNamespace||'none'});
            profile=candidate;break;
          }catch(error){
            channel.category=error.category;channel.technical=recordingErrorTechnical(error);
            if(error.category==='invalid_response'&&['request_format_rejected','root_unrecognized','payload_invalid','xml_malformed'].includes(channel.technical?.reason)&&position===0&&attempt<profiles.length-1){candidate=(candidate+1)%profiles.length;delete channel.category;continue;}
            if(['authentication','no_connection','tls','timeout'].includes(error.category))stop=error.category;
            problem=true;break;
          }
        }
        if(!observation)break;
        coverage.pages++;
        if(observation.state==='found'){
          if(!intervalLatest||Date.parse(observation.segment_start)>Date.parse(intervalLatest))intervalLatest=observation.segment_start;
          channel.state='found';
          if(!channel.last_recording_at||Date.parse(observation.segment_start)>Date.parse(channel.last_recording_at)){channel.last_recording_at=observation.segment_start;}
        }
        for(const segment of observation.segments||[]){if(!channel.last_recording_end_at||Date.parse(segment.segment_end)>Date.parse(channel.last_recording_end_at))channel.last_recording_end_at=segment.segment_end;}
        if(observation.invalid_items||observation.incomplete_reason){channel.category='invalid_response';channel.technical=observation.technical;problem=true;break;}
        const fingerprint=JSON.stringify(observation.segments);
        if(position>0&&observation.segments.length&&(seen.has(fingerprint)||observation.segments.some(segment=>seenSegments.has(JSON.stringify(segment))))){channel.category='pagination_stalled';channel.technical={reason:'pagination_stalled',position};problem=true;break;}seen.add(fingerprint);for(const segment of observation.segments)seenSegments.add(JSON.stringify(segment));
        expectedTotal=observation.expected_total;
        if(!observation.has_more){
          coverage.complete=true;finished=true;
          if(observation.state==='found'){
            // A complete newest matching interval proves the latest, not full-period coverage.
            if(channel.last_recording_at===intervalLatest)latestConfirmed=true;
            else{channel.category='invalid_response';channel.technical={reason:'interval_inconsistent'};problem=true;}
          }
          break;
        }
        // Do not spend eight pages on a dense broad interval. Restart with its newer half.
        if(page===0&&expectedTotal!==null&&expectedTotal>pageLimit*40){subdivide=true;break;}
        position+=observation.matches;
      }
      if(!finished&&!problem){
        const start=Date.parse(interval.start),end=Date.parse(interval.end);
        if((subdivide||coverage.pages===pageLimit)&&end-start>=120000&&channelQueries<channelLimit&&queries<searchLimit&&!signal?.aborted){
          const midpoint=new Date(Math.floor((start+end)/2)).toISOString();
          coverage.superseded=true;
          pending.unshift({...interval,start:midpoint},{...interval,end:midpoint});
          continue;
        }
        channel.category=signal?.aborted?'timeout':channelQueries>=channelLimit||queries>=searchLimit?'query_limit':'page_limit';
        channel.technical={reason:channel.category==='timeout'?'transport_error':channel.category};problem=true;
      }
      if(problem)break;
    }
    // Empty subqueries cannot erase confirmed evidence from their parent interval.
    if(!problem&&!pending.length&&channel.state==='found'&&!latestConfirmed){
      channel.category='invalid_response';channel.technical={reason:'interval_inconsistent'};problem=true;
    }
    channel.search_queries=channelQueries;
    channel.search_complete=!problem&&pending.length===0&&channel.intervals.filter(i=>!i.superseded).every(i=>i.complete);
    channel.latest_verified=!problem&&latestConfirmed;
    channel.pending_intervals=[...channel.intervals.filter(i=>!i.superseded&&!i.complete).map(({start,end})=>({start,end})),...pending.map(({start,end})=>({start,end}))];
    channel.coverage_status=channel.search_complete?'complete':channel.latest_verified?'latest_confirmed':'partial';
    if(channel.search_complete||channel.latest_verified){if(channel.state!=='found')channel.state='not_found';delete channel.category;delete channel.technical;}
  }
  const partial=result.channels.some(c=>!c.search_complete),communication=result.channels.find(c=>['authentication','no_connection','timeout','tls'].includes(c.category));
  result.category=communication?.category||result.channels.find(c=>c.category)?.category||'normal';
  // La ausencia de coincidencias es un resultado de consulta, no una falla ni alerta.
  result.status=communication?'error':partial?'warning':'ok';
  result.search_queries=queries;result.search_limit=searchLimit;result.page_limit=pageLimit;result.channel_query_limit=channelLimit;return result;
}
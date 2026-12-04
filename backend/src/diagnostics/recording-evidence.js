import {parsePayload} from '../adapters/recorders/hikvision/parse.js';
import {parseDvrInstant,dateParts} from '../adapters/recorders/hikvision/recording-time.js';
import {recordingWindow,parseRecordingSearch,runRecordingVerification,recordingTrack} from '../adapters/recorders/hikvision/recordings.js';

// Observe the responses of the existing algorithm; never requests an endpoint
// independently and never returns raw bodies, URLs or credentials.
export async function captureRecordingInterruptionEvidence({transport,channels,period='24h',timestampBasis='protocol',timeProfileId,now=()=>new Date(),signal,...limits}){
 if(!Array.isArray(channels)||channels.length>1024||channels.some(n=>!Number.isInteger(n)||n<1||n>65535)||new Set(channels).size!==channels.length||typeof timeProfileId!=='string'||!timeProfileId||timeProfileId.length>128||!['protocol','dvr_local'].includes(timestampBasis))throw Error('invalid_recording_evidence_scope');
 const tracks=new Map(channels.map(n=>[recordingTrack(n),n])),buckets=new Map(channels.map(n=>[n,{coverage:[],segments:[],groups:new Map(),error:null,truncated:false}]));let window=null,clockAuthenticated=false,searches=0;
 const wrapped={
  async get(path){const response=await transport.get(path);try{window=recordingWindow(parsePayload(response.body),now(),period);clockAuthenticated=response.authenticated===true&&response.fromCache!==true;}catch{/* the operational adapter retains its own error */}return response;},
  async search(xml){searches++;let request;
   try{request=parsePayload(xml).CMSearchDescription;}catch{/* operational parser will decide */}
   const track=Number(request?.trackList?.trackID??request?.trackIDList?.trackID),bucket=buckets.get(tracks.get(track));
   let response;
   try{response=await transport.search(xml);}catch(e){if(bucket)bucket.error=e?.category==='timeout'?'timeout':'query_unverifiable';throw e;}
   try{
    if(!bucket||!window||!request?.timeSpanList?.timeSpan)throw Error();
    const decoded=value=>{if(timestampBasis!=='dvr_local')return parseDvrInstant(value,window.time_zone).ms;const p=dateParts(value);return p.offset===null||p.offset===0?p.wall-window.utc_offset_minutes*60000:parseDvrInstant(value,window.time_zone).ms;};
    const span=request.timeSpanList.timeSpan,start=decoded(span.startTime),end=decoded(span.endTime),position=Number(request.searchResultPosition??request.searchResultPostion),searchId=request.searchID;
    if(!Number.isInteger(position)||!Number.isFinite(start)||!Number.isFinite(end)||start>=end||start<Date.parse(window.start)||end>Date.parse(window.end))throw Error();
    const key=String(searchId),old=bucket.groups.get(key);
    if(bucket.groups.size>=256&&!old){bucket.truncated=true;return response;}
    const parsed=parseRecordingSearch(parsePayload(response.body,{search:true}),{searchId,track,window:{...window,start:new Date(start).toISOString(),end:new Date(end).toISOString(),timestamp_basis:timestampBasis},videoOnly:true,position,expectedTotal:old?.expectedTotal??null});
    const group=old||{start,end,position:0,expectedTotal:null,valid:true};
    if(group.start!==start||group.end!==end||position!==group.position||response.authenticated!==true||response.fromCache===true||parsed.invalid_items||parsed.incomplete_reason)group.valid=false;
    group.position=position+parsed.matches;group.expectedTotal=parsed.expected_total??group.expectedTotal;bucket.groups.set(key,group);
    if(!group.valid){bucket.error='collection_unverifiable';return response;}
    for(const s of parsed.segments||[]){if(bucket.segments.length>=256){bucket.truncated=true;break;}bucket.segments.push({start:s.segment_start,end:s.segment_end});}
    if(!parsed.has_more&&group.valid){if(bucket.coverage.length>=256)bucket.truncated=true;else bucket.coverage.push({start:new Date(start).toISOString(),end:new Date(end).toISOString(),complete:true,authenticated:true});}
   }catch{if(bucket)bucket.error='collection_unverifiable';}
   return response;
  }
 };
 const result=await runRecordingVerification({transport:wrapped,channels,period,timestampBasis,now,signal,...limits});
 const evidence=channels.map(number=>{const bucket=buckets.get(number),raw=result.channels.find(c=>c.number===number);return {number,actualSearch:raw?.search_queries>0,authenticated:clockAuthenticated,clockDifferenceSeconds:window?.clock_difference_seconds??null,timeProfileId,timestampBasis,windowStart:window?.start??null,windowEnd:window?.end??null,coverage:bucket.coverage,segments:bucket.segments,searchIds:[...bucket.groups.keys()],truncated:bucket.truncated,error:bucket.error||raw?.category||null};});
 return {result,evidence,logicalSearches:searches};
}

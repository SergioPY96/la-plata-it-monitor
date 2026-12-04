import { XMLValidator } from 'fast-xml-parser';
import { DiagnosticError } from '../../../diagnostics/errors.js';
const reports=new WeakMap();
export const TECHNICAL_REASONS=Object.freeze(['ok','response_size_limit','request_format_rejected','http_response_rejected','authentication_rejected','endpoint_unsupported','device_response_error','root_unrecognized','search_id_mismatch','response_flag_invalid','response_status_invalid','track_unsupported','count_missing_or_invalid','count_mismatch','list_unrecognized','list_ambiguous','page_size_limit','item_invalid','track_mismatch','media_type_invalid','date_missing','date_format_invalid','date_calendar_invalid','date_offset_invalid','timezone_missing_or_unsupported','local_time_ambiguous','local_time_nonexistent','segment_order_invalid','segment_outside_interval','payload_invalid','xml_malformed','xml_forbidden_declaration','transport_error','interval_inconsistent','position_mismatch','pagination_stalled','page_limit','query_limit']);
export const safeReason=value=>TECHNICAL_REASONS.includes(value)?value:'payload_invalid';
export function failRecording(reason,summary={},category='invalid_response'){const error=new DiagnosticError(category,'Respuesta de grabaciones no interpretable.');reports.set(error,{...summary,reason:safeReason(reason)});return error;}
export function tagRecordingError(error,technical){reports.set(error,technical);return error;}
export const recordingErrorTechnical=error=>reports.get(error);
const object=value=>value!==null&&typeof value==='object'&&!Array.isArray(value);
const bounded=value=>{const n=typeof value==='string'&&/^\d+$/.test(value.trim())?Number(value):value;return Number.isInteger(n)&&n>=0&&n<=1000000?n:null;};
export function dateShape(value){
 const text=typeof value==='string'?value.trim():'';
 const fraction=/\.(\d+)(?:Z|[+-]\d{2}:?\d{2})?$/i.exec(text);
 return {present:value!==undefined&&value!==null,scalar:typeof value==='string',iso_layout:/^\d{4}-\d{2}-\d{2}T/i.test(text),fraction_digits:Math.min(64,fraction?.[1].length||0),offset:/Z$/i.test(text)?'utc':/[+-]\d{2}:\d{2}$/.test(text)?'colon':/[+-]\d{4}$/.test(text)?'compact':'absent_or_unknown'};
}
export function searchShape(data,searchId){
 const result=object(data?.CMSearchResult)?data.CMSearchResult:null;
 if(!result)return {root_recognized:false};
 const status=typeof result.responseStatusStrg==='string'?result.responseStatusStrg.trim().toUpperCase():'';
 const id=value=>typeof value==='string'?value.trim().replace(/^\{([^{}]+)\}$/,'$1').toLowerCase():null;
 const flag=typeof result.responseStatus==='string'?result.responseStatus.trim().toLowerCase():result.responseStatus;
 const list=result.matchList;
 return {root_recognized:true,search_id_matches:id(result.searchID)!==null&&id(result.searchID)===id(searchId),status:['OK','MORE','NO MATCHES','INVALID TRACK ID'].includes(status)?status:'other',flag:[true,false,1,0,'true','false','1','0'].includes(flag)?(flag===true||flag===1||flag==='true'||flag==='1'?'true':'false'):'other',declared_count:bounded(result.numOfMatches),list_shape:Array.isArray(list)?'array':object(list)?'object':list===undefined?'absent':list===''?'empty':'other',item_container:object(list)?Object.hasOwn(list,'searchMatchItem')&&Object.hasOwn(list,'matchElement')?'ambiguous':Object.hasOwn(list,'searchMatchItem')?'searchMatchItem':Object.hasOwn(list,'matchElement')?'matchElement':'other':'other',extra_list_fields:object(list)?Math.min(256,Object.keys(list).filter(k=>!['searchMatchItem','matchElement'].includes(k)).length):0};
}
export function wireShape(response){
 const body=typeof response?.body==='string'?response.body:'';
 const format=body.trimStart().startsWith('<')?'xml':/^[\[{]/.test(body.trimStart())?'json':body?'other':'empty';
 const forbidden=format==='xml'&&/<!DOCTYPE|<!ENTITY/i.test(body);
 return {format,response_bytes:Math.min(262145,Buffer.byteLength(body)),...(Number.isInteger(response?.http_status)&&response.http_status>=100&&response.http_status<=599?{http_status:response.http_status}:{}),...(format==='xml'?{xml_well_formed:!forbidden&&XMLValidator.validate(body)===true,xml_forbidden_declaration:forbidden}:{})};
}
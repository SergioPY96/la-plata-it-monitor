import { DiagnosticError } from '../../../diagnostics/errors.js';
const invalid=(reason='date_format_invalid')=>{const error=new DiagnosticError('invalid_response','Fecha o zona horaria no interpretable.');error.recording_reason=reason;return error;};
const minutes=(hours,mins='0',seconds='0')=>{const h=Number(hours),m=Number(mins),s=Number(seconds);return h<=14&&m<=59&&s===0&&h*60+m<=840?h*60+m:null;};
export function dateParts(value){
  if(typeof value!=='string'||!value.trim())throw invalid('date_missing');if(value.length>64)throw invalid('date_format_invalid');
  const m=/^(\d{4})-(\d{2})-(\d{2})T(\d{2}):(\d{2}):(\d{2})(?:\.(\d{1,9}))?(Z|[+-]\d{2}:?\d{2})?$/i.exec(value.trim());
  if(!m||Number(m[1])<1970)throw invalid();
  const n=m.slice(1,7).map(Number),wall=Date.UTC(n[0],n[1]-1,n[2],n[3],n[4],n[5],Number((m[7]||'').padEnd(3,'0').slice(0,3))),d=new Date(wall);
  if([d.getUTCFullYear(),d.getUTCMonth()+1,d.getUTCDate(),d.getUTCHours(),d.getUTCMinutes(),d.getUTCSeconds()].some((v,i)=>v!==n[i]))throw invalid('date_calendar_invalid');
  let offset=null;
  if(m[8]){if(m[8].toUpperCase()==='Z')offset=0;else{const s=m[8].replace(':',''),v=minutes(s.slice(1,3),s.slice(3));if(v===null)throw invalid('date_offset_invalid');offset=(s[0]==='-'?-1:1)*v;}}
  return {wall,offset};
}
function posixOffset(text){const m=/^([+-]?)(\d{1,2})(?::(\d{1,2}))?(?::(\d{1,2}))?$/.exec(text);if(!m)return null;const v=minutes(m[2],m[3],m[4]);return v===null?null:(m[1]==='-'?v:-v);}
function rule(text){const m=/^M(\d{1,2})\.([1-5])\.([0-6])(?:\/(\d{1,2})(?::(\d{1,2}))?(?::(\d{1,2}))?)?$/.exec(text);if(!m||Number(m[1])<1||Number(m[1])>12||Number(m[4]??2)>24||Number(m[5]||0)>59||Number(m[6]||0)>59)return null;return {month:Number(m[1]),week:Number(m[2]),day:Number(m[3]),seconds:Number(m[4]??2)*3600+Number(m[5]||0)*60+Number(m[6]||0)};}
function transition(year,r,offset){const first=new Date(Date.UTC(year,r.month-1,1)).getUTCDay(),last=new Date(Date.UTC(year,r.month,0)).getUTCDate();let day=1+(r.day-first+7)%7+(r.week-1)*7;if(day>last)day-=7;return Date.UTC(year,r.month-1,day)+r.seconds*1000-offset*60000;}
export function timeZone(zone){
  if(typeof zone!=='string')return null;zone=zone.trim();if(!zone||zone.length>128||/[\x00-\x1f]/.test(zone))return null;
  if(['UTC','GMT','Z'].includes(zone))return {offsetAt:()=>0,candidates:()=>[0]};
  const fixed=/^[A-Za-z]{3,}([+-]?\d{1,2}(?::\d{1,2}){0,2})$/.exec(zone);
  if(fixed){const offset=posixOffset(fixed[1]);return offset===null?null:{offsetAt:()=>offset,candidates:()=>[offset]};}
  const dst=/^([A-Za-z]{3,})([+-]?\d{1,2}(?::\d{1,2}){0,2})([A-Za-z]{3,})([+-]?\d{1,2}(?::\d{1,2}){0,2})?,([^,]+),([^,]+)$/.exec(zone);
  if(dst){const standard=posixOffset(dst[2]);let daylight;
    if(dst[3]==='DST'){if(!dst[4])return null;const advance=posixOffset(dst[4]);daylight=advance===null?null:standard-advance;}
    else daylight=dst[4]?posixOffset(dst[4]):standard+60;
    const start=rule(dst[5]),end=rule(dst[6]);if(standard===null||daylight===null||Math.abs(daylight)>840||!start||!end)return null;
    return {offsetAt(ms){const year=new Date(ms).getUTCFullYear(),a=transition(year,start,standard),b=transition(year,end,daylight);return (a<b?ms>=a&&ms<b:ms>=a||ms<b)?daylight:standard;},candidates:()=>[standard,daylight]};
  }
  if(!zone.includes('/'))return null;
  try{const format=new Intl.DateTimeFormat('en-CA',{timeZone:zone,year:'numeric',month:'2-digit',day:'2-digit',hour:'2-digit',minute:'2-digit',second:'2-digit',hourCycle:'h23'});
    const offsetAt=ms=>{const fields=Object.fromEntries(format.formatToParts(new Date(ms)).map(p=>[p.type,p.value]));return (Date.UTC(Number(fields.year),Number(fields.month)-1,Number(fields.day),Number(fields.hour),Number(fields.minute),Number(fields.second))-Math.floor(ms/1000)*1000)/60000;};
    return {offsetAt,candidates:wall=>[offsetAt(wall-86400000),offsetAt(wall),offsetAt(wall+86400000)]};
  }catch{return null;}
}
export function parseDvrInstant(value,zone){const {wall,offset}=dateParts(value);if(offset!==null)return {ms:wall-offset*60000,offset};
  const resolver=timeZone(zone);if(!resolver)throw invalid('timezone_missing_or_unsupported');const valid=[...new Set(resolver.candidates(wall))].filter(o=>resolver.offsetAt(wall-o*60000)===o);if(valid.length!==1)throw invalid(valid.length?'local_time_ambiguous':'local_time_nonexistent');return {ms:wall-valid[0]*60000,offset:valid[0]};
}
export function displayDvrDate(ms,zone,fallback){const offset=timeZone(zone)?.offsetAt(ms)??fallback;if(!Number.isFinite(offset))throw invalid();const sign=offset<0?'-':'+';const absolute=Math.abs(offset);return new Date(ms+offset*60000).toISOString().slice(0,19)+sign+String(Math.floor(absolute/60)).padStart(2,'0')+':'+String(absolute%60).padStart(2,'0');}
import {alertCategories} from './incident-cards.js';

export function categoryHistoryTypes(category,type=''){
 const group=alertCategories.find(g=>g.id===category);
 if(!category)return type?[type]:null;
 if(!group)throw Error('Unknown history category');
 return type?(group.types.includes(type)?[type]:[]):group.types;
}
// Uses the existing SQL ordering keys at the timestamp precision of the API,
// including numeric bigint IDs (not lexical IDs).
export function compareHistoryRows(a,b){
 const date=r=>{const value=Date.parse(r.first_detected_at||r.opened_at);if(!Number.isFinite(value))throw Error('Invalid history date');return value;};
 return Number(a.status==='resolved')-Number(b.status==='resolved')||Number(b.priority)-Number(a.priority)||Number(a.branch_number)-Number(b.branch_number)||date(a)-date(b)||(BigInt(a.id)>BigInt(b.id)?-1:BigInt(a.id)<BigInt(b.id)?1:0);
}
// The API accepts one type per GET. Merge two sorted, paginated streams in RAM,
// retaining at most two 100-row buffers and the requested output page.
export async function readCategoryHistory(call,query,category,current=()=>true){
 if(!category)return call('/incidents?'+query);
 const types=categoryHistoryTypes(category,query.get('type')||''),limit=Number(query.get('limit')||50),offset=Number(query.get('offset')||0);
 if(!types.length)return {incidents:[],total:0,limit,offset};
 const validate=(data,type,max)=>{
  if(!Array.isArray(data?.incidents)||!Number.isSafeInteger(data.total)||data.total<0||data.incidents.length>max||data.incidents.some(r=>!/^\d+$/.test(String(r.id))||r.problem_type!==type))throw Error('Invalid scoped history');
 };
 if(types.length===1){const q=new URLSearchParams(query);q.set('type',types[0]);const data=await call('/incidents?'+q);if(!current())return null;validate(data,types[0],limit);return data;}
 const started=performance.now(),streams=types.map(type=>({type,offset:0,total:null,rows:[],index:0,last:null,signature:null}));
 async function head(stream){
  if(!current())return null;
  if(stream.index<stream.rows.length)return stream.rows[stream.index];
  if(stream.total!==null&&stream.offset>=stream.total)return null;
  if(performance.now()-started>20000)throw Error('History merge time limit; narrow the filters');
  const q=new URLSearchParams(query);q.set('type',stream.type);q.set('limit','100');q.set('offset',String(stream.offset));
  const data=await call('/incidents?'+q);if(!current())return null;validate(data,stream.type,100);
  if(stream.total!==null&&stream.total!==data.total)throw Error('History changed during pagination');
  stream.total=data.total;
  if(!data.incidents.length&&stream.offset<data.total)throw Error('Incomplete scoped history');
  const signature=data.incidents.map(row=>String(row.id)).join(',');if(signature&&signature===stream.signature)throw Error('Repeated history page');stream.signature=signature;
  for(const row of data.incidents){if(!Number.isFinite(Number(row.priority))||!Number.isFinite(Number(row.branch_number)))throw Error('Invalid history order');if(stream.last){const a=stream.last,distinct=Number(a.status==='resolved')!==Number(row.status==='resolved')||Number(a.priority)!==Number(row.priority)||Number(a.branch_number)!==Number(row.branch_number)||Date.parse(a.first_detected_at||a.opened_at)!==Date.parse(row.first_detected_at||row.opened_at);if(String(a.id)===String(row.id)||distinct&&compareHistoryRows(a,row)>0)throw Error('Repeated or unordered history page');}stream.last=row;}
  stream.rows=data.incidents;stream.index=0;stream.offset+=data.incidents.length;
  return stream.rows[0]||null;
 }
 const result=[];let skipped=0;
 while(current()){
  const heads=await Promise.all(streams.map(head));if(!current())return null;
  const available=heads.map((row,index)=>({row,index})).filter(x=>x.row).sort((a,b)=>compareHistoryRows(a.row,b.row));if(!available.length)break;
  const next=available[0];streams[next.index].index++;
  if(skipped++>=offset)result.push(next.row);
  if(result.length===limit)break;
 }
 return {incidents:result,total:streams.reduce((n,s)=>n+(s.total||0),0),limit,offset};
}

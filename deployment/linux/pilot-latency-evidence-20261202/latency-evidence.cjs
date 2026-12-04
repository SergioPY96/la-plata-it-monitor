// Local candidate. Bounded evidence from completed stored checks, never live device calls.
const MAX_EVIDENCE=12,VERSION=2,MAX_READING_GAP_MS=450000;
const finite=n=>typeof n==='number'&&Number.isFinite(n)&&n>=0;
const id=n=>typeof n==='string'&&/^[1-9]\d{0,18}$/.test(n);
const p95=values=>{const v=values.slice().sort((a,b)=>a-b),h=(v.length-1)*.95;return v[Math.floor(h)]+(v[Math.ceil(h)]-v[Math.floor(h)])*(h%1);};
function confirmLatency(state,row,{limit,minimum,required,at}){
 const key=String(row.id),strike='latency_'+key,blockStrike='latency_blocks_'+key;
 state.latencyEvidence||={};
 const saved=state.latencyEvidence[key];
 const reset=()=>{state.strikes[strike]=0;state.strikes[blockStrike]=0;if(saved)saved.block=[];};
 const invalidate=()=>{reset();if(saved){saved.lastFinishedAt=null;saved.assessment='incomplete';}return {unknown:true};};
 const entries=row.latencyEvidence;
 if(!Array.isArray(entries)||!entries.length||entries.length>MAX_EVIDENCE||entries.length!==Math.min(row.n,MAX_EVIDENCE))return invalidate();
 for(let i=0;i<entries.length;i++){
  const e=entries[i];
  if(!e||typeof e!=='object'||!id(e.id)||!finite(e.finishedAt)||e.finishedAt>at||typeof e.realDeviceQuery!=='boolean'||
   !(e.latencyMs===null||finite(e.latencyMs))||i>0&&BigInt(e.id)<=BigInt(entries[i-1].id))return invalidate();
 }
 const last=entries.at(-1);
 if(last.id!==String(row.latestCheckId)||!finite(row.p95Ms))return invalidate();
 // A new version or lost observation continuity seeds a watermark, never confirms old data.
 if(!saved||saved.version!==VERSION){
  reset();
  state.latencyEvidence[key]={version:VERSION,cursor:last.id,lastFinishedAt:last.finishedAt,assessment:'seed_only',block:[]};
  return {seeded:true,unknown:!last.realDeviceQuery||!finite(last.latencyMs)};
 }
 if(!id(saved.cursor)||BigInt(last.id)<BigInt(saved.cursor))return invalidate();
 if(row.n>MAX_EVIDENCE&&BigInt(saved.cursor)<BigInt(entries[0].id))return invalidate();
 const fresh=entries.filter(e=>BigInt(e.id)>BigInt(saved.cursor));
 if(!fresh.length)return {unknown:!last.realDeviceQuery||!finite(last.latencyMs)};
 if(!Array.isArray(saved.block)||saved.block.length>=required||!saved.block.every(finite))return invalidate();
 let unknown=false,crossed=false;
 for(const e of fresh){
  if(finite(saved.lastFinishedAt)&&e.finishedAt<saved.lastFinishedAt)return invalidate();
  if(!finite(saved.lastFinishedAt)||e.finishedAt-saved.lastFinishedAt>MAX_READING_GAP_MS)reset();
  const verified=e.realDeviceQuery===true&&finite(e.latencyMs);
  if(!verified)unknown=true;
  const slow=verified&&row.n>=minimum&&row.p95Ms>limit&&e.latencyMs>limit;
  state.strikes[strike]=slow?(state.strikes[strike]||0)+1:0;
  // Independent non-overlapping groups also catch a persistently bad latency tail,
  // even when fast checks interrupt each slow check. Each ID enters one group only.
  if(!verified||row.n<minimum||row.p95Ms<=limit){state.strikes[blockStrike]=0;saved.block=[];}
  else{
   saved.block.push(e.latencyMs);
   if(saved.block.length===required){state.strikes[blockStrike]=p95(saved.block)>limit?(state.strikes[blockStrike]||0)+1:0;saved.block=[];}
  }
  saved.cursor=e.id;saved.lastFinishedAt=e.finishedAt;
  saved.assessment=!verified?'unverifiable':slow?'fresh_slow':row.p95Ms>limit?'fresh_fast_window_high':'fresh_not_degraded';
  // Never hide a sustained run just because a later check in the same batch recovered.
  if(state.strikes[strike]>=required||state.strikes[blockStrike]>=required)crossed=true;
 }
 return {unknown,rollback:crossed,processed:fresh.length};
}
module.exports={confirmLatency,MAX_EVIDENCE,VERSION};

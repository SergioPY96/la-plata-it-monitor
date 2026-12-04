// Observer core. Explicit adapters only; no production credentials or auto-start.
const {evaluate}=require('./decision.cjs');
const targets=['5','11'];
const defaultPlan=require('./PLAN.json');
function safeMetrics(s){
 const out={};for(const k of ['schedulerP95Ms','schedulerMaxMs','pending','connections','memoryBytes','cpuFractionOfCore','duplicateResults','unrecoveredExpiredLeases','clockGapMaxSeconds','recordingDelayP95Ms'])out[k]=typeof s[k]==='number'&&Number.isFinite(s[k])&&s[k]>=0?s[k]:null;
 for(const k of ['guardianOk','httpsOk','databaseOk'])out[k]=typeof s[k]==='boolean'?s[k]:null;
 out.devices=targets.map(id=>{const r=s.devices?.find(x=>String(x.id)===id)||{},x={id};for(const k of ['n','p95Ms','timeouts','lastFinishedAt','firstDueAt'])x[k]=typeof r[k]==='number'&&Number.isFinite(r[k])&&r[k]>=0?r[k]:null;x.latestCheckId=/^\d{1,19}$/.test(String(r.latestCheckId))?String(r.latestCheckId):null;
 x.latencyEvidence=Array.isArray(r.latencyEvidence)?r.latencyEvidence.slice(-12).map(value=>{const e=value&&typeof value==='object'?value:{};return {id:/^[1-9]\d{0,18}$/.test(e.id)?e.id:null,latencyMs:typeof e.latencyMs==='number'&&Number.isFinite(e.latencyMs)&&e.latencyMs>=0?e.latencyMs:null,finishedAt:typeof e.finishedAt==='number'&&Number.isFinite(e.finishedAt)&&e.finishedAt>=0?e.finishedAt:null,realDeviceQuery:typeof e.realDeviceQuery==='boolean'?e.realDeviceQuery:null};}):null;
 return x;});return out;
}
function createObserver({store,collect,rollback,notify=event=>console.warn(JSON.stringify(event)),now=Date.now,plan=defaultPlan}){
 let running=false;
 async function step(){
  if(running)throw Error('observer_overlap');running=true;
  try{
   let state=await store.read();if(!state||state.version!==1||!Number.isFinite(state.start)||state.end!==state.start+86400000||JSON.stringify(state.targets)!==JSON.stringify(targets))throw Error('invalid_observer_receipt');
   if(['completed_restored','blocked_requires_operator'].includes(state.phase))return state;
   const time=now();if(time<state.start||time<(state.lastAt||0))throw Error('clock_rollback_requires_review');
   if(state.phase!=='rollback_pending'&&time===state.lastAt)return state;
   const closing=time>=state.end;
   if(time-(state.lastAt??state.start)>90000)state.observedGaps=(state.observedGaps||0)+1;
   if(state.phase!=='rollback_pending'){
    let sample;
    try{sample=await collect({start:state.start,cutoff:Math.min(time,state.end),end:state.end});state.collectionErrors=0;}
    catch{state.collectionErrors=(state.collectionErrors||0)+1;state.collectionFailuresTotal=(state.collectionFailuresTotal||0)+1;state.lastAt=time;await store.append({at:time,error:'readonly_collection_failed'});if(state.collectionErrors<3&&!closing){await store.write(state);return state;}state.phase='rollback_pending';state.reason=closing?'window_ended_without_final_sample':'observation_failed';}
    if(sample){
     sample={...sample,at:time,windowEnded:closing};const result=evaluate(state.policy||{},sample,plan);state.policy=result.state;state.lastAt=time;
     await store.append({at:time,cutoff:Math.min(time,state.end),action:result.action,reasons:result.reasons,metrics:safeMetrics(sample),latencyConfirmations:targets.map(id=>({id,strikes:result.state.strikes['latency_'+id]||0,independentBlockStrikes:result.state.strikes['latency_blocks_'+id]||0,cursor:result.state.latencyEvidence?.[id]?.cursor||null,assessment:result.state.latencyEvidence?.[id]?.assessment||null}))});
     if(result.action==='blocked_requires_operator'){state.phase=result.action;state.reason='scope_release_or_authorization_changed';}
     else if(['rollback_required','restore_at_window_end'].includes(result.action)){state.phase='rollback_pending';state.reason=result.action;}
    }
    await store.write(state); // Durable intent before any restoration request.
   }
   if(state.phase!=='rollback_pending')return state;
   if(!rollback||rollback.atomicConditional!==true){state.phase='blocked_requires_operator';state.reason='atomic_rollback_adapter_unavailable';await store.write(state);return state;}
   state.results||={};
   for(const id of targets){
    if(['restored','already_restored'].includes(state.results[id]))continue;
    try{
     const result=await rollback.restore({id,from:300,to:900,witness:state.witnesses?.[id],operationId:state.operationId});
     if(!['restored','already_restored','conflict'].includes(result))throw Error('invalid_rollback_result');state.results[id]=result;
     if(result==='conflict'){
      state.conflicts=[...new Set([...(state.conflicts||[]),id])];state.phase='blocked_requires_operator';state.reason='concurrent_change_'+id;await store.write(state);
      await store.append({at:time,action:'pilot_restore_conflict',deviceId:id,notification:'operator_required'});
      try{await notify({event:'pilot_restore_conflict',device_id:id,action:'operator_required'});}catch{state.notificationFailed=true;await store.write(state);}
      continue; // A conflict fences this DVR; other owned DVRs may be restored.
     }
     await store.write(state); // Crash afterwards is reconciled idempotently by adapter.
    }catch{state.rollbackErrors=(state.rollbackErrors||0)+1;state.reason='rollback_unavailable';if(state.rollbackErrors>=3)state.phase='blocked_requires_operator';await store.write(state);return state;}
   }
   if(state.conflicts?.length){state.phase='blocked_requires_operator';await store.write(state);return state;}
   try{if(await rollback.verify({targets,interval:900,operationId:state.operationId,witnesses:state.witnesses})!==true)throw Error('not_verified');}
   catch{state.phase='blocked_requires_operator';state.reason='final_restore_not_verified';await store.write(state);return state;}
   state.phase='completed_restored';state.closedAt=time;state.observationComplete=closing&&!state.collectionErrors&&!state.collectionFailuresTotal&&!state.observedGaps;await store.write(state);return state;
  }finally{running=false;}
 }
 return {step};
}
// Existing production endpoint has no atomic revision precondition. Fail closed.
function unsupportedProductionRollback(){return {atomicConditional:false,async restore(){throw Error('atomic_rollback_not_supported');}};}
module.exports={createObserver,unsupportedProductionRollback};

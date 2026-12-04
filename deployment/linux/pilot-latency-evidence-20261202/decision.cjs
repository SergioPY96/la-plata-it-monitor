// Isolated decision specification. No network, SQL, credentials or action executor.
const config=require('./PLAN.json');
const {confirmLatency}=require('./latency-evidence.cjs');
const finite=n=>typeof n==='number'&&Number.isFinite(n)&&n>=0;
function evaluate(previous={},sample,configOverride=config){
 const config=configOverride;
 const state=structuredClone(previous),critical=[],unknown=[],soft=[],warming=[];state.strikes||={};state.cursor||={};state.at??=null;
 const result=(action,reasons)=>({action,reasons,state,productionWrites:0});
 if(!sample||!finite(sample.at)||state.at!==null&&sample.at<=state.at)return result('ignore_duplicate_or_old_sample',[]);
 if(state.at!==null&&sample.at-state.at>config.thresholds.maxSampleGapSeconds*1000){state.strikes={};state.cursor={};state.latencyEvidence={};unknown.push('observation_gap');}
 state.at=sample.at;
 if(sample.scopeMatches!==true||sample.authorized!==true||sample.releaseMatches!==true)return result('blocked_requires_operator',['scope_release_or_authorization_changed']);
 if(sample.windowEnded===true)return result('restore_at_window_end',['collect_final_evidence_before_restore']);
 const t=config.thresholds;
 const flag=(key,bad,fresh=true)=>{if(!fresh)return;state.strikes[key]=bad?(state.strikes[key]||0)+1:0;if(state.strikes[key]>=t.softStrikes)soft.push(key);};
 for(const key of ['guardianOk','httpsOk','databaseOk'])if(sample[key]===false)critical.push(key);else if(sample[key]!==true)unknown.push(key);
 for(const key of ['duplicateResults','unrecoveredExpiredLeases'])if(!finite(sample[key]))unknown.push(key);else if(sample[key]>0)critical.push(key);
 for(const [key,limit]of [['schedulerP95Ms',t.maxSchedulerP95Ms],['schedulerMaxMs',t.maxSchedulerMs],['pending',t.maxPending],['connections',t.maxConnections],['memoryBytes',t.maxMemoryBytes],['cpuFractionOfCore',t.maxCpuFractionOfCore]]){
  if(!finite(sample[key])){unknown.push(key);delete state.strikes[key];continue;}flag(key,sample[key]>limit);
 }
 if(finite(sample.schedulerMaxMs)&&sample.schedulerMaxMs>t.criticalSchedulerMs)critical.push('scheduler_critical_delay');
 if(!finite(sample.clockGapMaxSeconds))unknown.push('clock_cadence_unknown');else if(sample.clockGapMaxSeconds>450)critical.push('clock_cadence_degraded');
 for(const target of config.targets){
  const row=sample.devices?.find(r=>String(r.id)===target.deviceId),key=target.deviceId;
  if(row?.n===0&&finite(row.firstDueAt)&&sample.at<=row.firstDueAt+60000){warming.push(key);continue;}
  if(!row||!/^\d+$/.test(String(row.latestCheckId))||!finite(row.n)){unknown.push('device_'+key);continue;}
  if(!finite(row.lastFinishedAt)||row.lastFinishedAt>sample.at){unknown.push('device_timestamp_'+key);continue;}
  if(sample.at-row.lastFinishedAt>450000)critical.push('stale_general_'+key);
  if(row.n<t.minimumLatencyChecks)warming.push(key);
  const latency=confirmLatency(state,row,{limit:Math.min(t.maxP95Ms,target.reference.p95Ms*t.maxP95BaselineFactor),minimum:t.minimumLatencyChecks,required:t.softStrikes,at:sample.at});
  if(latency.unknown)unknown.push('latency_evidence_'+key);
  if(latency.rollback)soft.push('latency_'+key);
  const fresh=state.cursor[key]===undefined||BigInt(row.latestCheckId)>BigInt(state.cursor[key]);
  if(!fresh)continue;state.cursor[key]=String(row.latestCheckId);
  if(row.n>=t.minimumRateChecks){if(finite(row.timeouts)&&row.timeouts<=row.n)flag('timeouts_'+key,row.timeouts>=t.minimumTimeoutEvents&&row.timeouts/row.n>t.maxTimeoutRate);else{unknown.push('timeouts_'+key);delete state.strikes['timeouts_'+key];}}
 }
 flag('incomplete_observation',unknown.length>0);
 if(critical.length)return result('rollback_required',critical);
 if(soft.length)return result('rollback_required',soft);
 return result(unknown.length?'observation_incomplete':warming.length?'observation_warmup':'observe',unknown);
}
module.exports={evaluate};

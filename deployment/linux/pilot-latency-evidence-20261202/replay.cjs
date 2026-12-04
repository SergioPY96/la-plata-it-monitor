// Offline only: historical metadata and synthetic perturbations, no SQL or network.
const fs=require('node:fs'),assert=require('node:assert/strict');
const evidence=require('../pilot-readonly-review-20261202/EVIDENCIA.json');
const timings=require('../pilot-latency-diagnosis-20261202/TIMINGS.json');
const original=require('../five-minute-pilot-0103-20261128/decision.cjs');
const candidate=require('./decision.cjs');
const samples=evidence.observerSamples.filter(s=>s.metrics),plan=evidence.plan;
const percentile=v=>{if(!v.length)return null;v=v.slice().sort((a,b)=>a-b);const h=(v.length-1)*.95;return v[Math.floor(h)]+(v[Math.ceil(h)]-v[Math.floor(h)])*(h%1);};
function rebuild(s,rows){
 const sample={...structuredClone(s.metrics),at:s.at,scopeMatches:true,authorized:true,releaseMatches:true,windowEnded:false};
 sample.devices=['5','11'].map(id=>{
  const a=rows.filter(c=>c.device_id===id&&c.phase==='pilot'&&Date.parse(c.started_at)>=Math.max(evidence.state.start,s.cutoff-7200000)&&Date.parse(c.started_at)<s.cutoff&&Date.parse(c.finished_at)<=s.cutoff).sort((a,b)=>BigInt(a.id)<BigInt(b.id)?-1:1);
  return {id,n:a.length,p95Ms:percentile(a.map(c=>c.latency_ms)),timeouts:a.filter(c=>c.category==='timeout').length,latestCheckId:a.at(-1)?.id||null,lastFinishedAt:a.length?Math.max(...a.map(c=>Date.parse(c.finished_at))):null,firstDueAt:evidence.state.start+300000,latencyEvidence:a.slice(-12).map(c=>({id:c.id,latencyMs:c.latency_ms,finishedAt:Date.parse(c.finished_at),realDeviceQuery:c.real_device_query}))};
 });return sample;
}
function replay(rows=timings.data.checks,{old=false,change}={}){
 let state,firstRollback=null;const evaluations=[];
 for(const s of samples){const sample=rebuild(s,rows);if(change)change(sample);const r=(old?original:candidate).evaluate(state,sample,plan);state=JSON.parse(JSON.stringify(r.state));if(old)assert.equal(r.action,s.action);
  if(r.action==='rollback_required'&&!firstRollback)firstRollback={at:new Date(s.at).toISOString(),reasons:r.reasons};
  if(s.at>=Date.parse('2026-12-01T22:47:00Z'))evaluations.push({at:new Date(s.at).toISOString(),action:r.action,p95Ms:sample.devices[1].p95Ms,latestCheckId:sample.devices[1].latestCheckId,latencyStrikes:r.state.strikes.latency_11,independentBlockStrikes:r.state.strikes.latency_blocks_11,assessment:r.state.latencyEvidence?.['11']?.assessment});
 }return {samples:samples.length,firstRollback,evaluations,lastStrikes:state.strikes};
}
function analyze(){
 const old=replay(timings.data.checks,{old:true}),actual=replay();
 assert.equal(old.firstRollback.at,'2026-12-01T22:57:02.115Z');assert.equal(actual.firstRollback,null);
 const slowRows=structuredClone(timings.data.checks),injected=['1471496','1471740','1471962'];
 for(const c of slowRows)if(injected.includes(c.id))c.latency_ms=1600;
 const sustained=replay(slowRows);assert.equal(sustained.firstRollback.at,'2026-12-01T22:57:02.115Z');assert.deepEqual(sustained.firstRollback.reasons,['latency_11']);
 const intermittentRows=structuredClone(timings.data.checks),lastNine=intermittentRows.filter(c=>c.device_id==='11'&&c.phase==='pilot').slice(-9);
 for(let i=0;i<lastNine.length;i++)lastNine[i].latency_ms=i%3===0?1600:100;
 const intermittent=replay(intermittentRows);assert.ok(intermittent.firstRollback?.reasons.includes('latency_11'));assert.equal(intermittent.lastStrikes.latency_11,0);assert.equal(intermittent.lastStrikes.latency_blocks_11,3);
 const critical=replay(timings.data.checks,{change:s=>{if(s.at>=Date.parse('2026-12-01T22:47:00Z'))s.guardianOk=false;}});assert.equal(critical.firstRollback.at,'2026-12-01T22:47:02.092Z');
 const saturation=replay(timings.data.checks,{change:s=>{if(s.at>=Date.parse('2026-12-01T22:47:00Z'))s.connections=9;}});assert.ok(saturation.firstRollback.reasons.includes('connections'));
 const atTriggers=actual.evaluations.filter(s=>['2026-12-01T22:47:02.092Z','2026-12-01T22:52:02.177Z','2026-12-01T22:57:02.115Z'].includes(s.at));assert.deepEqual(atTriggers.map(x=>x.latencyStrikes),[1,0,0]);
 return {readOnly:true,productionChanged:false,storedRows:timings.data.checks.length,samples:actual.samples,originalFirstRollback:old.firstRollback,candidateFirstRollback:actual.firstRollback,triggerComparisons:atTriggers,sustainedSyntheticFirstRollback:sustained.firstRollback,intermittentSyntheticFirstRollback:intermittent.firstRollback,criticalSyntheticFirstRollback:critical.firstRollback,saturationSyntheticFirstRollback:saturation.firstRollback,limits:'Historical operation ended at actual rollback. No claim of passing 24 hours. True scope flags here are replay fixtures, not security attestations.'};
}
if(require.main===module){const result=analyze();fs.writeFileSync(__dirname+'/REPLAY.json',JSON.stringify(result,null,2)+'\n');console.log(JSON.stringify(result,null,2));}
module.exports={analyze,rebuild};

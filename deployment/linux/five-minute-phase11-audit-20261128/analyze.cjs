// Read saved audit files and simulate locally. No database, HTTP or production imports.
const fs=require('node:fs'),path=require('node:path'),assert=require('node:assert/strict'),crypto=require('node:crypto');
const dir=__dirname,root=path.resolve(dir,'../../..'),read=f=>JSON.parse(fs.readFileSync(path.join(dir,f)));
const e=read('EVIDENCIA.json'),s=read('SUPLEMENTO.json');assert.deepEqual(e.errors,[]);assert.deepEqual(s.errors,[]);
assert.equal(e.windowStart,s.windowStart);assert.equal(e.observedUntil,s.windowEnd);
const inv=s.inventory.filter(d=>d.device_enabled&&d.branch_enabled&&d.lifecycle_status==='active');
assert.deepEqual(e.intervals.map(r=>[String(r.device),r.interval_seconds]).sort(),inv.map(r=>[String(r.device),r.interval_seconds]).sort());
const means=e.matchedChecks.after,stats=s.checksByType;
function checkStats(id,type){return means.find(r=>Number(r.device_id)===Number(id)&&r.check_type===type);}
const q=(values,p)=>{if(!values.length)return null;const a=values.slice().sort((a,b)=>a-b),x=(a.length-1)*p,l=Math.floor(x);return a[l]+(a[Math.ceil(x)]-a[l])*(x-l);};
const code=Object.entries(e.codeHashes).map(([file,installed])=>({file,installed,local:crypto.createHash('sha256').update(fs.readFileSync(path.join(root,file))).digest('hex')}));assert.ok(code.every(x=>x.local===x.installed));
const inventory=inv.map(d=>{const c=checkStats(d.device,'automatic_isapi'),g=e.cadences.find(c=>Number(c.device_id)===Number(d.device)&&c.check_type==='automatic_isapi');return {...d,checks_24h:c?.n??0,latency_avg_ms:c?.latency_avg_ms??null,latency_p95_ms:c?.latency_p95_ms??null,errors:c?.errors??null,timeouts:c?.timeouts??null,observed_gap_avg_s:g?.gap_avg_s??null,observed_gap_p95_s:g?.gap_p95_s??null,observed_gap_max_s:g?.gap_max_s??null};});
const countBy=(rows,key)=>rows.reduce((a,r)=>(a[r[key]]=(a[r[key]]||0)+1,a),{});
const logicalGeneral=stats.find(r=>r.check_type==='automatic_isapi').logical_attempts_avg;
const generalHTTP=(s.requestCounts.find(r=>r.kind==='diagnostic').http_requests-stats.find(r=>r.check_type==='automatic_tcp').n)/stats.find(r=>r.check_type==='automatic_isapi').n;
const clockHTTP=s.requestCounts.find(r=>r.kind==='clock').http_avg;
const currentGeneral=inv.reduce((a,d)=>a+3600/d.interval_seconds,0),clock=inv.filter(d=>d.clock_configured).length*12,recordings=inv.filter(d=>d.recordings_enabled).reduce((a,d)=>a+3600/d.recording_interval,0),tcp=4;
const recordedSlotSeconds=e.jobs.reduce((a,r)=>a+r.total*r.execution_avg_ms/1000,0);
const forecast=[['actual63',currentGeneral,clock,recordings],['pilot01_03',currentGeneral+16,clock,recordings],['pilot01_05',currentGeneral+40,clock,recordings],['all63_5m',63*12,63*12,recordings],['all65_5m',65*12,65*12,recordings]].map(([name,g,c,r])=>({name,general_per_h:g,clock_per_h:c,recording_per_h:r,tcp_per_h:tcp,jobs_per_h:g+c+r+tcp,admission_utilization:(g+c+r+tcp)/3600,logical_isapi_per_h:g*logicalGeneral+c+r*stats.find(x=>x.check_type==='automatic_recordings').logical_attempts_avg,physical_isapi_per_h:g*generalHTTP+c*clockHTTP+r*s.requestCounts.find(x=>x.kind==='recordings').http_avg}));
function simulate({name,allFive=false,pilot=[],dvrs=inv.length,stress='none',synchronized=false,seconds=86400}){
 const tasks=[],running=[],completed=[],delays={diagnostic:[],clock:[],recordings:[],tcp:[]},gaps={diagnostic:[],clock:[],recordings:[],tcp:[]},last=new Map(),counts={},busy={};let maxQueue=0,maxOverlap=0,slotSeconds=0,maxWait=0,dispatchAfter=0,manualAt=null,endingPending=0,midPending=0,retries=0;
 for(let i=0;i<dvrs;i++){
  const d=inv[i]||{device:900000+i,branch:1000+i,interval_seconds:900},interval=allFive||pilot.includes(d.branch)?300:d.interval_seconds;
  for(const kind of ['diagnostic','clock',...(d.recordings_enabled?['recordings']:[])]){
   const type={diagnostic:'automatic_isapi',clock:'automatic_clock',recordings:'automatic_recordings'}[kind],m=checkStats(d.device,type),base=(Number(m?.wall_avg_ms)||Number(stats.find(x=>x.check_type===type)?.avg_ms)||250)/1000;
   tasks.push({id:d.device,index:i,kind,interval:kind==='diagnostic'?interval:kind==='clock'?300:d.recording_interval,due:synchronized?0:(i*300/dvrs+(kind==='diagnostic'?7:kind==='clock'?79:121))%300,base:base+.2,p95:(Number(m?.latency_p95_ms)||Number(stats.find(x=>x.check_type===type)?.p95_ms)||250)/1000+.2,ordinal:0});
  }
 }
 tasks.push({id:999999,kind:'tcp',interval:900,due:synchronized?0:17,base:.21,p95:.24,index:999,ordinal:0});
 for(let t=0;t<=seconds+1800;t++){
  for(let i=running.length-1;i>=0;i--)if(running[i].end<=t){running.splice(i,1);}
  if(stress==='manual120'&&manualAt===null&&t>=600&&!running.length)manualAt=t;
  const waiting=tasks.filter(j=>j.due<=t&&j.due<seconds).sort((a,b)=>a.due-b.due||a.id-b.id||a.kind.localeCompare(b.kind));
  if(t<seconds){maxQueue=Math.max(maxQueue,waiting.length);if(waiting.length)maxWait=Math.max(maxWait,t-waiting[0].due);}
  if(t===seconds/2)midPending=waiting.length;if(t===seconds)endingPending=waiting.length;
  if(stress==='sql60'&&t>=3600&&t<3660)continue;
  if(running.length>=2||t<dispatchAfter)continue;
  const j=waiting.find(j=>!running.some(r=>r.id===j.id)&&!(j.kind==='recordings'&&running.some(r=>r.kind==='recordings')));if(!j)continue;
  const delay=t-j.due;dispatchAfter=t+1;
  if(manualAt!==null&&t<manualAt+120){busy[j.kind]=(busy[j.kind]||0)+1;j.due=t+5;retries++;continue;}
  let duration=j.ordinal%20===19?Math.max(j.base,j.p95):j.base;
  if(j.kind!=='tcp'){
   if(stress==='all4s'||stress==='slow15'&&j.index>=10&&j.index<15)duration=Math.max(duration,4.2);
   if(stress==='deadlines'||stress==='slow15'&&j.index<10)duration={diagnostic:20.2,clock:10.2,recordings:45.2}[j.kind];
  }
  if(t<seconds){delays[j.kind].push(delay);counts[j.kind]=(counts[j.kind]||0)+1;slotSeconds+=duration;const key=j.id+':'+j.kind;if(last.has(key))gaps[j.kind].push(t-last.get(key));last.set(key,t);}
  const key=j.id+':'+j.kind+':'+j.ordinal;completed.push(key);running.push({id:j.id,kind:j.kind,end:t+duration});j.due=t<seconds?t+j.interval:Infinity;j.ordinal++;
  maxOverlap=Math.max(maxOverlap,running.length);assert.ok(running.length<=2);assert.equal(new Set(running.map(r=>r.id)).size,running.length);assert.ok(running.filter(r=>r.kind==='recordings').length<=1);
 }
 assert.equal(new Set(completed).size,completed.length);
 return {name,stress,dvrs,allFive,pilot,virtualHours:seconds/3600,counts,maxOverlap,maxQueue,midPending,endingPending,endingPendingAfterDrain:tasks.filter(j=>j.due<seconds).length,maxWaitSeconds:maxWait,modeledSlotUtilization:slotSeconds/(seconds*2),retriesAfterBusy:retries,busy,delays:Object.fromEntries(Object.entries(delays).map(([k,v])=>[k,{p50:q(v,.5),p95:q(v,.95),p99:q(v,.99),max:v.length?Math.max(...v):null}])),gaps:Object.fromEntries(Object.entries(gaps).map(([k,v])=>[k,{p95:q(v,.95),max:v.length?Math.max(...v):null,over450:v.filter(n=>n>450).length}]))};
}
const cases=[{name:'current63'},{name:'pilot01_03',pilot:[1,3]},{name:'pilot01_05',pilot:[1,2,3,4,5]},{name:'all63_5m',allFive:true},{name:'all65_5m',allFive:true,dvrs:65},{name:'all63_10slow_5offline',allFive:true,stress:'slow15'},{name:'all63_disconnected4s',allFive:true,stress:'all4s'},{name:'all63_deadlines',allFive:true,stress:'deadlines'},{name:'all63_synchronized',allFive:true,synchronized:true},{name:'all63_sql_outage60',allFive:true,stress:'sql60'},{name:'all63_manual120',allFive:true,stress:'manual120'}].map(simulate);
const analysis={readOnly:true,dvrRequests:0,databaseWrites:0,window:{start:e.windowStart,end:e.observedUntil},intervalCounts:countBy(inventory,'interval_seconds'),activeDVRs:inv.length,code,measuredSlotUtilization:recordedSlotSeconds/(24*3600*2),recordedSlotSeconds,currentJobsPerHour:currentGeneral+clock+recordings+tcp,forecast,inventory,nativeGlobalCapacity:s.nativeCapacityReceipt,simulation:{assumptions:['One-second heartbeat and DB admission retained; two global slots; per-DVR exclusion; single recordings lane.','Per-device stored check wall means plus synthetic 200ms overhead, p95 substituted every twentieth job; not empirical sampling or a native benchmark.','Slow/offline durations and SQL/manual pauses are hypothetical; no production failure was injected.','SQL60 keeps due work waiting for 60s; does not emulate PostgreSQL transactions or every reconnect path.','Manual120 models busy before a saved check and the existing five-second retry, not a rapid device-failure confirmation.','65-DVR extrapolation retains just two automatic recording jobs/h; unidentified future devices are synthetic.','No network byte sizes, CPU history or native I/O measurement available.'],cases}};
fs.writeFileSync(path.join(dir,'ANALISIS.json'),JSON.stringify(analysis,null,2)+'\n');
const cols=['branch','device','interval_seconds','checks_24h','observed_gap_avg_s','observed_gap_p95_s','observed_gap_max_s','latency_avg_ms','latency_p95_ms','errors','timeouts'];fs.writeFileSync(path.join(dir,'INTERVALOS.csv'),cols.join(',')+'\n'+inventory.map(r=>cols.map(k=>r[k]??'').join(',')).join('\n')+'\n');
console.log(JSON.stringify({activeDVRs:analysis.activeDVRs,intervalCounts:analysis.intervalCounts,measuredSlotUtilization:analysis.measuredSlotUtilization,forecast},null,2));for(const c of cases)console.log(JSON.stringify({name:c.name,util:c.modeledSlotUtilization,queue:c.maxQueue,ending:c.endingPending,clockP95:c.delays.clock.p95,clockMax:c.delays.clock.max,generalP95:c.delays.diagnostic.p95,generalMax:c.delays.diagnostic.max,gapClockMax:c.gaps.clock.max,gapGeneralMax:c.gaps.diagnostic.max,retries:c.retriesAfterBusy}));

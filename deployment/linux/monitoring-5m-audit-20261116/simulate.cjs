// Discrete virtual-time model only: no server, PostgreSQL, credential or DVR access.
const fs=require('node:fs'),assert=require('node:assert/strict'),path=require('node:path');
const evidence=JSON.parse(fs.readFileSync(path.join(__dirname,'EVIDENCIA.json')));
const inv=evidence.snapshot.filter(r=>r.kind==='inventory'&&r.type==='dvr'&&r.lifecycle==='active'&&r.device_enabled&&r.branch_enabled);
const samples=evidence.simulation_quantile_samples_seconds;
function q(a,p){if(!a.length)return null;a=[...a].sort((x,y)=>x-y);const x=(a.length-1)*p,l=Math.floor(x),h=Math.ceil(x);return a[l]+(a[h]-a[l])*(x-l);}
function simulate({name,dvrs=65,concurrency=2,allFive=false,pilot=false,allRecordings=false,stress='none',sync=false,manualBurst=false,seconds=86400}){
  assert.ok([1,2].includes(concurrency));assert.ok(dvrs>=inv.length);let seed=123456;
  const random=()=>{seed=(1664525*seed+1013904223)>>>0;return seed/4294967296;};
  const jobs=[];for(let i=0;i<dvrs;i++){
    const actual=inv[i],branch=actual?.branch??100+i,interval=allFive||pilot&&branch<=5?300:actual?.interval??900;
    const phase=sync?0:(i*300/dvrs+7)%300,clockPhase=sync?0:(i*300/dvrs+79)%300;
    jobs.push({id:i,kind:'diagnostic',interval,due:phase,ordinal:0});jobs.push({id:i,kind:'clock',interval:300,due:clockPhase,ordinal:0});
    if(allRecordings||actual?.recording_enabled)jobs.push({id:i,kind:'recordings',interval:actual?.recording_interval||3600,due:sync?0:(i*3600/dvrs+121)%3600,ordinal:0});
  }
  jobs.push({id:dvrs,kind:'tcp',interval:900,due:17,ordinal:0});
  const types={diagnostic:'automatic_isapi',clock:'automatic_clock',recordings:'automatic_recordings',tcp:'automatic_tcp'};
  const times={diagnostic:20,clock:10,recordings:45,tcp:1.5},running=[],waiting=[],delays={diagnostic:[],clock:[],recordings:[],tcp:[]},counts={diagnostic:0,clock:0,recordings:0,tcp:0};
  const clockLast=new Map(),clockGaps=[],lastStart=new Map(),kindGaps={diagnostic:[],clock:[],recordings:[],tcp:[]};
  let peak=0,maxPending=0,maxLateness=0,slotSeconds=0,recordingSeconds=0,pendingAtEnd=0,activeAtEnd=0,pendingHalf=0,manualStart=null;
  const busy={diagnostic:0,clock:0,recordings:0,tcp:0};
  for(let t=0;t<seconds+1800;t++){
    for(let i=running.length-1;i>=0;i--)if(running[i].end<=t)running.splice(i,1);
    if(manualBurst&&manualStart===null&&t>=600&&!running.length)manualStart=t;
    waiting.length=0;for(const j of jobs)if(j.due<t+1e-9&&j.due<seconds)waiting.push(j);
    waiting.sort((a,b)=>a.due-b.due||a.id-b.id||a.kind.localeCompare(b.kind));
    if(t<seconds){maxPending=Math.max(maxPending,waiting.length);if(waiting.length)maxLateness=Math.max(maxLateness,t-waiting[0].due);}
    if(t===seconds/2)pendingHalf=waiting.length;
    if(t===seconds){pendingAtEnd=waiting.length;activeAtEnd=running.length;}
    if(running.length<concurrency){
      const j=waiting.find(j=>!running.some(r=>r.id===j.id)&&!(j.kind==='recordings'&&running.some(r=>r.kind==='recordings')));
      if(j){
        // Actual scheduler claims advance next_due_at before the shared advisory
        // slot is acquired. A manual-slot collision returns busy, not a queued retry.
        if(manualStart!==null&&t<manualStart+120){busy[j.kind]++;j.due=t+j.interval;continue;}
        const pool=samples[types[j.kind]],base=pool.length?pool[Math.floor(random()*pool.length)]:.01;
        const affected=stress==='slow_and_offline'&&j.id<15||stress==='outage4s'||stress==='deadline20s';
        const duration=(affected&&j.kind!=='tcp'?(stress==='outage4s'||stress==='slow_and_offline'&&j.id>=10?Math.min(4,times[j.kind]):times[j.kind]):base)+.2;
        assert.ok(Number.isFinite(duration)&&duration>0);
        if(t<seconds){counts[j.kind]++;delays[j.kind].push(t-j.due);slotSeconds+=duration;if(j.kind==='recordings')recordingSeconds+=duration;}
        const key=j.id+':'+j.kind;if(lastStart.has(key)&&t<seconds)kindGaps[j.kind].push(t-lastStart.get(key));lastStart.set(key,t);
        if(j.kind==='clock'&&t<seconds){if(clockLast.has(j.id))clockGaps.push(t-clockLast.get(j.id));clockLast.set(j.id,t);}
        running.push({id:j.id,kind:j.kind,end:t+duration});j.due=t<seconds?t+j.interval:Infinity;j.ordinal++;
      }
    }
    peak=Math.max(peak,running.length);
    assert.ok(running.length<=concurrency);assert.equal(new Set(running.map(r=>r.id)).size,running.length);assert.ok(running.filter(r=>r.kind==='recordings').length<=1);
  }
  const pendingAfterDrain=jobs.filter(j=>j.due<seconds).length;
  return {name,seconds,dvrs,concurrency,allFive,pilot,allRecordings,stress,synchronizedStart:sync,manualBurst,manualStart,busy,counts,peak,maxPending,
    pendingHalf,pendingAtEnd,activeAtEnd,pendingAfterDrain,maxLatenessSeconds:maxLateness,
    delays:Object.fromEntries(Object.entries(delays).map(([k,a])=>[k,{p95:q(a,.95),max:a.length?Math.max(...a):null}])),
    clockGapP95:q(clockGaps,.95),clockGapMax:clockGaps.length?Math.max(...clockGaps):null,clockGapsOver450:clockGaps.filter(x=>x>450).length,
    recordingGapMax:kindGaps.recordings.length?Math.max(...kindGaps.recordings):null,
    slotUtilization:slotSeconds/(seconds*concurrency),recordingLaneUtilization:recordingSeconds/seconds,
    jobsPerHour:Object.values(counts).reduce((a,b)=>a+b,0)*3600/seconds};
}
const cases=[];
for(const concurrency of [1,2]){
  for(const layout of [
    {name:'current63',dvrs:inv.length},
    {name:'65_existing_intervals'},
    {name:'65_pilot_01_05',pilot:true},
    {name:'65_general_5m',allFive:true},
    {name:'65_general_5m_recordings65',allFive:true,allRecordings:true},
    {name:'65_general_5m_10slow_5offline',allFive:true,allRecordings:true,stress:'slow_and_offline'},
    {name:'65_general_5m_outage4s',allFive:true,allRecordings:true,stress:'outage4s'},
    {name:'65_general_5m_all_deadlines',allFive:true,allRecordings:true,stress:'deadline20s'},
    {name:'65_general_5m_recordings_burst',allFive:true,allRecordings:true,sync:true}
  ])cases.push(simulate({...layout,concurrency}));
}
cases.push(simulate({name:'65_general_5m_two_manual_searches_120s',concurrency:2,allFive:true,manualBurst:true}));
const report={type:'isolated_analytical_simulation_not_native_capacity_attestation',at:new Date().toISOString(),
  empiricalWindow:evidence.windows.latest24.a+' / '+evidence.windows.latest24.z,
  assumptions:{virtualHours:24,dispatchSeconds:1,deviceLock:true,recordingSlots:1,sourceSamples:'512 empirical duration quantiles per job type',
    extraOverheadSeconds:.2,generalDeadlineSeconds:20,clockDeadlineSeconds:10,recordingDeadlineSeconds:45,
    rearm:'next due = actual start + interval, no unlimited catch-up queue',slowAndOffline:'10 DVR at full deadlines and 5 at 4s for the whole virtual day',
    manualBurst:'Two manual long-period searches occupy both shared advisory slots for 120s once; automatic claims can return busy after advancing due.',
    endpointDvrRequests:0,productionModified:false,limitations:'Does not benchmark cgroup CPU, PostgreSQL transactions, Digest exchanges, disks or real network. General/clock tasks remain separate.'},cases};
for(const c of cases.filter(c=>c.concurrency===2&&c.stress==='none'&&!c.synchronizedStart))assert.equal(c.pendingAfterDrain,0);
fs.writeFileSync(path.join(__dirname,'SIMULACION.json'),JSON.stringify(report,null,2)+'\n');
for(const c of cases)console.log(JSON.stringify({name:c.name,workers:c.concurrency,util:c.slotUtilization,recordingLane:c.recordingLaneUtilization,p95:c.delays.clock.p95,maxDelay:c.maxLatenessSeconds,pending:c.pendingAtEnd,afterDrain:c.pendingAfterDrain,maxQueue:c.maxPending,clockGapsOver450:c.clockGapsOver450,busy:c.busy,jobsPerHour:c.jobsPerHour}));

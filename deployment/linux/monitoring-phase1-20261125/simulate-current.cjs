// Current intervals only. Offline model, no network, SQL or production imports.
const fs=require('node:fs'),path=require('node:path'),assert=require('node:assert/strict');
const ctx=JSON.parse(fs.readFileSync(path.join(__dirname,'../near-realtime-design-20261125/CONTEXTO.json'))),topology=ctx.inventory.slice(1);
const csv=fs.readFileSync(path.join(__dirname,'../monitoring-frequency-audit-20261125/CADENCIAS.csv'),'utf8').trim().split(/\r?\n/).slice(1).map(l=>l.split(','));
const mean=(branch,kind,fallback)=>Number(csv.find(r=>Number(r[0])===branch&&r[2]===kind)?.[8]||fallback)/1000;
const quantile=(arr,p)=>{if(!arr.length)return null;const a=[...arr].sort((a,b)=>a-b),n=(a.length-1)*p;return a[Math.floor(n)]+(a[Math.ceil(n)]-a[Math.floor(n)])*(n%1);};
function run({fixed=false,scenario='normal'}){
 const tasks=[];for(const d of topology){tasks.push({id:d.device,branch:d.branch,kind:'general',interval:d.interval,due:d.branch%60,duration:mean(d.branch,'automatic_isapi',330),completed:[],faulted:false});tasks.push({id:d.device,branch:d.branch,kind:'clock',interval:300,due:(d.branch*3)%300,duration:mean(d.branch,'automatic_clock',193),completed:[],faulted:false});if([8,65].includes(d.branch))tasks.push({id:d.device,branch:d.branch,kind:'recordings',interval:3600,due:100+d.branch,duration:mean(d.branch,'automatic_recordings',4000),completed:[]});}
 const active=[],occupied=new Set();let admission=0,maxPending=0,maxDelay=0,lost=0,retries=0,started=0,maximum=0;
 const horizon=14400,step=.1;
 for(let k=0;k<horizon/step;k++){const now=k*step;
  for(let n=active.length-1;n>=0;n--)if(active[n].end<=now){const {task,fail}=active[n];active.splice(n,1);occupied.delete(task.id);if(fail){lost++;if(fixed){task.due=now+5;retries++;}}else task.completed.push(now);}
  const due=tasks.filter(t=>t.due<=now);maxPending=Math.max(maxPending,due.length);if(scenario==='database_outage'&&now>=3600&&now<3660)continue;
  if(active.length>=2||now<admission)continue;
  const eligible=due.filter(t=>!occupied.has(t.id)&&!(t.kind==='recordings'&&active.some(a=>a.task.kind==='recordings'))).sort((a,b)=>a.due-b.due||a.id-b.id);
  const task=eligible[0];if(!task)continue;maxDelay=Math.max(maxDelay,now-task.due);task.due=now+task.interval;occupied.add(task.id);admission=now+1;started++;
  const fail=scenario==='busy_before_check'&&task.kind==='general'&&task.branch<=5&&now>900&&!task.faulted;if(fail)task.faulted=true;
  const duration=scenario==='15_disconnected'&&task.branch<=15&&task.kind!=='recordings'?4:task.duration;
  active.push({task,fail,end:now+duration});maximum=Math.max(maximum,active.length);
 }
 const gaps=tasks.filter(t=>t.kind==='general').flatMap(t=>t.completed.slice(1).map((at,i)=>at-t.completed[i]));
 assert.ok(maximum<=2);assert.ok(tasks.every(t=>t.kind!=='general'||[300,900].includes(t.interval)));
 return {scenario,engine:fixed?'phase1':'previous',duration_h:4,max_concurrency:maximum,max_pending:maxPending,max_scheduler_delay_s:maxDelay,general_gap_p50_s:quantile(gaps,.5),general_gap_p95_s:quantile(gaps,.95),general_gap_p99_s:quantile(gaps,.99),general_gap_max_s:Math.max(...gaps),lost_before_check:lost,retries_scheduled:retries,started,networkRequests:0,databaseWrites:0};
}
const results=['normal','busy_before_check','database_outage','15_disconnected'].flatMap(scenario=>[false,true].map(fixed=>run({fixed,scenario})));
fs.writeFileSync(path.join(__dirname,'CURRENT-CADENCES.json'),JSON.stringify({method:'Deterministic four-hour model, 100ms resolution; actual configured 300/900-second general, 300-second clocks, 3600-second recording. Recorded mean duration by device. SQL outage and five busy results are synthetic. Not a CPU/DB benchmark.',results},null,2));
for(const r of results)console.log(JSON.stringify(r));

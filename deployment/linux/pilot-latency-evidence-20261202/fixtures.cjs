const plan=require('./PLAN.json');
const T=10000000;
function reading(id,latencyMs=100,finishedAt=T-1000,realDeviceQuery=true){return {id:String(id),latencyMs,finishedAt,realDeviceQuery};}
function sample(at=T){return {at,scopeMatches:true,authorized:true,releaseMatches:true,guardianOk:true,httpsOk:true,databaseOk:true,duplicateResults:0,unrecoveredExpiredLeases:0,schedulerP95Ms:1000,schedulerMaxMs:2000,clockGapMaxSeconds:300,pending:0,connections:4,memoryBytes:70*1024*1024,cpuFractionOfCore:.01,devices:plan.targets.map(d=>({id:d.deviceId,latestCheckId:'100',lastFinishedAt:at-1000,n:24,p95Ms:d.reference.p95Ms,timeouts:0,latencyEvidence:Array.from({length:12},(_,i)=>reading(89+i,100,at-1000-(11-i)*300000))}))};}
function advance(s,id,latencyMs=100,{p95Ms=2500,realDeviceQuery=true,count=1}={}){
 const r=s.devices.find(d=>d.id===id);let latest=BigInt(r.latestCheckId);
 for(let i=0;i<count;i++)r.latencyEvidence.push(reading(++latest,latencyMs,s.at-1000-(count-1-i)*1000,realDeviceQuery));
 r.latencyEvidence=r.latencyEvidence.slice(-12);r.latestCheckId=String(latest);r.lastFinishedAt=s.at-1000;r.p95Ms=p95Ms;
 return s;
}
module.exports={sample,advance,reading,T,plan};

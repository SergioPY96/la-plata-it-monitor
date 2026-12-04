// Offline demand assessment, not a scheduler or deployment tool. No network or DB writes.
const INTERVALS=Object.freeze({connectivity:180,diagnostic:300,clock:300,recordings:900,visual:30});
function assess({dvrs=65,otherDevices=0,recordingDvrs=dvrs,durations,dispatchSeconds=1,concurrency=2,recordingConcurrency=1}={}){
 for(const n of [dvrs,otherDevices,recordingDvrs])if(!Number.isSafeInteger(n)||n<0)throw Error('invalid_inventory');
 if(recordingDvrs>dvrs||!durations||Object.values(durations).some(x=>!Number.isFinite(x)||x<0)||dispatchSeconds<=0||concurrency!==2||recordingConcurrency!==1)throw Error('invalid_limits');
 const counts={connectivity:dvrs+otherDevices,diagnostic:dvrs,clock:dvrs,recordings:recordingDvrs};
 const jobs=Object.fromEntries(Object.entries(counts).map(([kind,n])=>[kind,n*3600/INTERVALS[kind]]));
 const jobsPerHour=Object.values(jobs).reduce((a,b)=>a+b,0),dispatchCapacity=3600/dispatchSeconds;
 const workerSeconds=Object.entries(jobs).reduce((n,[kind,jobs])=>n+jobs*(durations[kind]??NaN),0);
 if(!Number.isFinite(workerSeconds))throw Error('missing_duration');
 const recordingSeconds=jobs.recordings*durations.recordings;
 return {counts,intervals:INTERVALS,jobsPerHourByKind:jobs,jobsPerHour,dispatchCapacity,dispatchUtilization:jobsPerHour/dispatchCapacity,workerUtilization:workerSeconds/(3600*concurrency),recordingLaneUtilization:recordingSeconds/(3600*recordingConcurrency),withinHardCapacity:jobsPerHour<=dispatchCapacity&&workerSeconds<=3600*concurrency&&recordingSeconds<=3600*recordingConcurrency,within20PercentReserve:jobsPerHour<=dispatchCapacity*.8&&workerSeconds<=3600*concurrency*.8&&recordingSeconds<=3600*recordingConcurrency*.8};
}
module.exports={INTERVALS,assess};

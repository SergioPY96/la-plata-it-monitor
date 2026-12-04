const fs=require('node:fs'),https=require('node:https'),crypto=require('node:crypto');
const targets=['5','11'],branches={'5':1,'11':3},tag=v=>typeof v==='string'&&/^"monitor-config-v1-[a-f0-9]{64}"$/.test(v);
const digest=b=>crypto.createHash('sha256').update(b).digest('hex');
function transport({origin,ca,token,canActivate=false}){
 const base=new URL(origin);if(base.protocol!=='https:'||!['127.0.0.1','10.0.111.140'].includes(base.hostname)||base.username||base.password||base.pathname!=='/'||base.search||base.hash)throw Error('invalid_observer_origin');
 return async(method,path,{headers={},body}={})=>{
  const match=/^\/api\/monitoring\/devices\/(5|11)\/configuration$/.exec(path);
  if(method==='GET'&&path==='/api/inventory/access'){}else if(!match||!['GET','PATCH'].includes(method))throw Error('observer_request_denied');
  if(method==='PATCH'&&(!body||body.confirm!=='CONFIGURE_MONITORING'||body.enabled!==true||body.check_method!=='isapi'||![900,...canActivate?[300]:[]].includes(body.interval_seconds)||!tag(headers['If-Match'])||!/^[a-f0-9-]{36}$/.test(headers['Idempotency-Key']||'')||Object.keys(body).sort().join(',')!=='check_method,confirm,enabled,interval_seconds'))throw Error('observer_write_denied');
  const bytes=body?Buffer.from(JSON.stringify(body)):null;
  return new Promise((resolve,reject)=>{let count=0,parts=[];const secret=token();const req=https.request({hostname:base.hostname,port:base.port||443,method,path,ca,minVersion:'TLSv1.2',rejectUnauthorized:true,headers:{Accept:'application/json',Authorization:'Bearer '+secret,...headers,...bytes?{'Content-Type':'application/json','Content-Length':bytes.length}:{}}},res=>{res.on('data',b=>{count+=b.length;if(count>131072){req.destroy();reject(Error('observer_response_limit'));}else parts.push(b);});res.on('end',()=>{try{resolve({status:res.statusCode,headers:res.headers,body:JSON.parse(Buffer.concat(parts))});}catch{reject(Error('observer_invalid_response'));}});});req.setTimeout(8000,()=>req.destroy(Error('observer_https_timeout')));req.once('error',()=>reject(Error('observer_https_unavailable')));req.end(bytes);});
 };
}
function query(start,cutoff){
 if(!Number.isFinite(start)||!Number.isFinite(cutoff)||cutoff<start||cutoff>start+86400000)throw Error('invalid_observation_bounds');
 const a=new Date(start).toISOString(),z=new Date(cutoff).toISOString();
 return `BEGIN ISOLATION LEVEL REPEATABLE READ READ ONLY;
 SET LOCAL statement_timeout='10s'; SET LOCAL lock_timeout='1s'; SET LOCAL max_parallel_workers_per_gather=0;
 WITH bounds AS(SELECT '${a}'::timestamptz a,'${z}'::timestamptz z),
 active AS(SELECT d.id,b.number,d.device_type,d.enabled,b.enabled branch_enabled,d.lifecycle_status,m.interval_seconds,m.check_method,m.next_due_at,r.enabled recording_enabled,r.interval_seconds recording_interval,r.next_due_at recording_due,c.next_due_at clock_due,c.device_id clock_id FROM devices d JOIN branches b ON b.id=d.branch_id LEFT JOIN device_monitoring m ON m.device_id=d.id LEFT JOIN device_recording_monitoring r ON r.device_id=d.id LEFT JOIN device_clock_monitoring c ON c.device_id=d.id),
 executions AS(SELECT e.* FROM active d CROSS JOIN bounds w JOIN monitoring_executions e ON e.device_id=d.id AND e.claimed_at>=greatest(w.a,w.z-interval '20 minutes') AND e.claimed_at<w.z),
 latency_checks AS(SELECT c.id,c.device_id,c.finished_at,c.latency_ms,c.details->>'category' category,CASE WHEN jsonb_typeof(c.details->'real_device_query')='boolean' THEN (c.details->>'real_device_query')::boolean END real_device_query FROM checks c CROSS JOIN bounds w WHERE c.device_id IN(5,11) AND c.check_type='automatic_isapi' AND c.started_at>=greatest(w.a,w.z-interval '2 hours') AND c.started_at<w.z AND c.finished_at<=w.z),
 per_device AS(SELECT d.id::text id,d.number branch,count(c.id)::int n,max(c.id)::text latest_check_id,max(c.finished_at) last_finished_at,percentile_cont(.95) WITHIN GROUP(ORDER BY c.latency_ms) p95_ms,count(c.id) FILTER(WHERE c.category='timeout')::int timeouts,(SELECT coalesce(jsonb_agg(jsonb_build_object('id',e.id::text,'latency_ms',e.latency_ms,'finished_at',e.finished_at,'real_device_query',e.real_device_query) ORDER BY e.id),'[]') FROM(SELECT c2.id,c2.latency_ms,c2.finished_at,c2.real_device_query FROM latency_checks c2 WHERE c2.device_id=d.id ORDER BY c2.id DESC LIMIT 12)e) latency_evidence FROM active d LEFT JOIN latency_checks c ON c.device_id=d.id WHERE d.id IN(5,11) GROUP BY d.id,d.number),
 clock AS(SELECT d.id,max(e.claimed_at) last_at FROM active d CROSS JOIN bounds w LEFT JOIN monitoring_executions e ON e.device_id=d.id AND e.kind='clock' AND e.claimed_at>=w.z-interval '20 minutes' AND e.claimed_at<w.z WHERE d.enabled AND d.branch_enabled AND d.lifecycle_status='active' AND d.clock_id IS NOT NULL GROUP BY d.id),
 parent_duplicates AS(SELECT e.claim_token FROM executions e JOIN LATERAL(SELECT count(*) n FROM checks c WHERE c.details ? 'monitoring_claim_token' AND c.details->>'monitoring_claim_token'=e.claim_token::text AND c.check_type IN('automatic_isapi','automatic_clock','automatic_recordings','automatic_tcp','automatic_icmp'))x ON x.n>1)
 SELECT jsonb_build_object('identity',jsonb_build_object('role',current_user,'database',current_database(),'readonly',current_setting('transaction_read_only'),'superuser',(SELECT rolsuper FROM pg_roles WHERE rolname=current_user)),
 'devices',(SELECT coalesce(jsonb_agg(x),'[]') FROM per_device x),
 'configuration',(SELECT coalesce(jsonb_agg(to_jsonb(d)-'next_due_at'-'clock_id'-'clock_due'-'recording_due'||jsonb_build_object('clock',d.clock_id IS NOT NULL) ORDER BY d.id),'[]') FROM active d),
 'schedulerP95Ms',(SELECT percentile_cont(.95) WITHIN GROUP(ORDER BY scheduler_delay_ms) FROM executions WHERE started_at IS NOT NULL),
 'schedulerMaxMs',(SELECT max(scheduler_delay_ms) FROM executions WHERE started_at IS NOT NULL),
 'executionP95Ms',(SELECT percentile_cont(.95) WITHIN GROUP(ORDER BY duration_ms) FROM executions WHERE finished_at IS NOT NULL),
 'recordingDelayP95Ms',(SELECT percentile_cont(.95) WITHIN GROUP(ORDER BY scheduler_delay_ms) FROM executions WHERE kind='recordings' AND started_at IS NOT NULL),
 'pending',(SELECT coalesce(sum(coalesce((d.next_due_at<w.z)::int,0)+coalesce((d.clock_due<w.z)::int,0)+coalesce((d.recording_enabled AND d.recording_due<w.z)::int,0)),0) FROM active d CROSS JOIN bounds w WHERE d.enabled AND d.branch_enabled AND d.lifecycle_status='active'),
 'connections',(SELECT count(*) FROM pg_stat_activity WHERE datname=current_database()),
 'duplicateResults',(SELECT count(*) FROM parent_duplicates),
 'unrecoveredExpiredLeases',(SELECT count(*) FROM device_monitoring WHERE claim_token IS NOT NULL AND lease_until<clock_timestamp()-interval '60 seconds'),
 'clockGapMaxSeconds',(SELECT CASE WHEN count(*) FILTER(WHERE last_at IS NULL)>0 THEN NULL ELSE max(extract(epoch FROM(w.z-c.last_at))) END FROM clock c CROSS JOIN bounds w),
 'queries',(SELECT coalesce(jsonb_agg(x),'[]') FROM(SELECT kind,count(*) executions,count(*) FILTER(WHERE real_device_query IS TRUE) real_queries,count(*) FILTER(WHERE real_device_query IS FALSE) omitted FROM executions GROUP BY kind)x));
 ROLLBACK;`;
}
function configurationMap(rows,{excludePilotIntervals=false}={}){return rows.map(r=>{const x={id:String(r.id)};for(const k of ['number','device_type','enabled','branch_enabled','lifecycle_status','interval_seconds','check_method','recording_enabled','recording_interval','clock'])x[k]=r[k];if(excludePilotIntervals&&targets.includes(x.id))delete x.interval_seconds;return x;}).sort((a,b)=>BigInt(a.id)<BigInt(b.id)?-1:1);}
function createRuntime({store,request,readSql,host,installedRelease,notify,now=Date.now,core,api,plan}){
 const client=api.createPilotIntervalClient({request,onConflict:notify});let busy=false;
 const save=state=>store.write(state);
 async function arm(approval){
  const state=await store.read();if(state.phase!=='prepared'||approval.approved!==true||approval.release!==plan.expectedRelease||approval.durationSeconds!==86400||approval.targets.join(',')!=='5,11'||!approval.reference||!Number.isFinite(Date.parse(approval.validUntil))||Date.parse(approval.validUntil)<now())throw Error('pilot_not_authorized');
  if(installedRelease()!==plan.expectedRelease)throw Error('release_changed');
  if((await host()).guardianOk!==true)throw Error('guardian_not_ready');
  state.start=now();state.end=state.start+86400000;state.targets=targets;state.phase='activating';state.operationId=crypto.randomUUID();state.intents={};state.witnesses={};
  for(const id of targets){const c=await client.read(id);if(c.interval_seconds!==900)throw Error('pilot_requires_900');state.intents[id]={expectedVersion:c.version,...client.newKeys()};}
  state.approvalHash=digest(JSON.stringify(approval));await save(state);return state;
 }
 async function step({approval,activate=false}={}){
  if(busy)throw Error('runtime_overlap');busy=true;
  try{
   let state=await store.read();if(state.phase==='prepared'&&!activate)return state;
   if(activate&&state.phase==='prepared')state=await arm(approval);else if(activate&&state.phase!=='activating')throw Error('activation_already_started');
   if(state.phase==='activating'){
    const approved=approval?.approved===true&&digest(JSON.stringify(approval))===state.approvalHash&&now()>=state.start&&now()<state.end&&installedRelease()===plan.expectedRelease;
    if(!approved){state.phase='rollback_pending';state.reason='activation_approval_missing_or_changed';await save(state);}
    else{
     for(const id of targets){if(state.witnesses[id])continue;const i=state.intents[id];try{const r=await client.activate({id,...i});if(r.outcome==='conflict'){state.phase='rollback_pending';state.reason='activation_conflict';await save(state);break;}state.witnesses[id]=r.witness;await save(state);}catch{state.activationErrors=(state.activationErrors||0)+1;state.reason='activation_retry_pending';if(state.activationErrors>=3)state.phase='rollback_pending';await save(state);if(state.phase==='activating')return state;break;}}
     if(state.phase==='activating'){state.phase='observing';await save(state);}
    }
   }
   const rollback={atomicConditional:true,async restore({id,from,to,witness}){
    if(installedRelease()!==plan.expectedRelease)throw Error('release_changed');
    if((await host()).guardianOk!==true)throw Error('guardian_not_ready');
    if(!witness){const c=await client.read(id);return c.interval_seconds===900&&c.version===state.intents[id].expectedVersion?'already_restored':'conflict';}
    return client.restore({id,from,to,witness});
   },async verify(){for(const id of targets){const c=await client.read(id),w=state.witnesses[id];if(c.interval_seconds!==900||c.version!==(w?w.restoredVersion:state.intents[id].expectedVersion))return false;}return true;}};
   // Core owns the same durable state object returned by this store wrapper.
   const shared={...store,read:async()=>state,write:async s=>{state=s;await save(s);}};
   const collect=async bounds=>{
    const access=await request('GET','/api/inventory/access',{});if(access.status!==200||access.body.authenticated!==true)return{scopeMatches:true,releaseMatches:installedRelease()===plan.expectedRelease,authorized:false};
    const configs=[];for(const id of targets)configs.push(await client.read(id));
    if(configs.some(c=>c.version!==state.witnesses[c.device_id]?.version)){state.phase='rollback_pending';state.reason='concurrent_configuration_change';await save(state);return{scopeMatches:true,releaseMatches:true,authorized:true,windowEnded:true};}
    const raw=await readSql(query(bounds.start,bounds.cutoff));if(raw.identity.readonly!=='on'||raw.identity.superuser||raw.identity.role!=='lp_monitor_pilot_backup'||raw.identity.database!==plan.database)throw Error('readonly_role_required');
    await store.append({at:now(),action:'collector_timings',executionP95Ms:raw.executionP95Ms,recordingDelayP95Ms:raw.recordingDelayP95Ms,queries:raw.queries});
    const h=await host();const foreign=JSON.stringify(configurationMap(raw.configuration,{excludePilotIntervals:true}))!==JSON.stringify(configurationMap(plan.configuration,{excludePilotIntervals:true}));
    if(foreign){state.phase='rollback_pending';state.reason='external_configuration_change';await save(state);return{scopeMatches:true,releaseMatches:true,authorized:true,windowEnded:true};}
    const devices=raw.devices.map(r=>({id:r.id,n:r.n,latestCheckId:r.latest_check_id,p95Ms:r.p95_ms,timeouts:r.timeouts,lastFinishedAt:r.last_finished_at?Date.parse(r.last_finished_at):null,firstDueAt:state.start+300000,latencyEvidence:Array.isArray(r.latency_evidence)?r.latency_evidence.map(e=>({id:String(e.id),latencyMs:e.latency_ms,finishedAt:e.finished_at?Date.parse(e.finished_at):null,realDeviceQuery:e.real_device_query})):null}));
    return{...raw,...h,devices,scopeMatches:configs.every(c=>branches[c.device_id]===c.branch_number),releaseMatches:installedRelease()===plan.expectedRelease,authorized:true,databaseOk:true,httpsOk:true};
   };
   const observer=core.createObserver({store:shared,collect,rollback,notify,now,plan});return await observer.step();
  }finally{busy=false;}
 }
 return{step};
}
module.exports={transport,query,createRuntime,configurationMap};

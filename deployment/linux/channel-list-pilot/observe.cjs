// Root-authorized pilot. PostgreSQL reads only for observations; the sole write
// is the scoped, expiring server policy in devices.capabilities. No DVR transport.
const fs=require('fs'),path=require('path'),crypto=require('crypto');
const BASE='/var/lib/la-plata-it-monitor-pilot/channel-list-pilot-observer',WORK=BASE+'/data';
const REFERENCE='CHANSTATUSLIST_BRANCH01_20261120';
function peerQuery(sql,values=[],runner=require('child_process').spawnSync){
 const write=/^UPDATE devices SET capabilities=/.test(sql);
 if(!/^SELECT\s/.test(sql)&&!write)throw Error('observer_query_scope');
 if(write&&!/^UPDATE devices SET capabilities=(capabilities-'chanstatuslist_pilot'|jsonb_set\(capabilities,'\{chanstatuslist_pilot\}')/.test(sql))throw Error('observer_write_scope');
 const quoted=v=>v===null?'NULL':"'"+(typeof v==='object'?JSON.stringify(v):String(v)).replaceAll("'","''")+"'";
 const bound=sql.replace(/\$(\d+)/g,(_,n)=>{if(Number(n)<1||Number(n)>values.length)throw Error('observer_parameter_missing');return quoted(values[Number(n)-1]);});
 const query=write?'WITH result AS ('+bound+') SELECT row_to_json(result) FROM result':'SELECT row_to_json(result) FROM ('+bound+') result';
 const input='BEGIN'+(write?'':' READ ONLY')+"; SET LOCAL statement_timeout='10s'; SET LOCAL standard_conforming_strings=on; "+query+'; '+(write?'COMMIT':'ROLLBACK')+';\n';
 const r=runner('/usr/lib/postgresql/16/bin/psql',['-X','-qAt','-v','ON_ERROR_STOP=1','-d','laplata_monitor_pilot'],{input,encoding:'utf8',timeout:15000,maxBuffer:1048576,env:{PATH:'/usr/sbin:/usr/bin:/sbin:/bin',LANG:'C.UTF-8'}});
 if(r.error||r.status!==0)throw Error('observer_peer_query_failed');
 const rows=r.stdout.split(/\r?\n/).filter(s=>s.startsWith('{')).map(s=>JSON.parse(s));return {rows,rowCount:rows.length};
}
function analyzeCheck(check,baseline){
 const channels=check.details?.channels||[];
 if(check.details?.channels_method!=='chanStatus'||!channels.some(c=>c.experimental_signal?.source==='ChanStatusList'))return {experimental:false,complete:false,contradiction:false};
 const complete=channels.length===8&&new Set(channels.map(c=>c.number)).size===8&&channels.every(c=>Number.isInteger(c.number)&&c.number>=1&&c.number<=8);
 let contradiction=!complete;
 for(const c of channels){
  const expected=c.enabled===false?'unverified':c.online===1&&c.signal===0?'normal':c.online===1&&c.signal===1?'no_video':c.online===0&&c.signal===0?'no_connection':'unverified';
  if(c.state!==expected||c.experimental_signal?.profile_validated!==true)contradiction=true;
  const reference=baseline.find(b=>b.number===c.number);
  if(reference&&['signal_present','normal','no_video'].includes(reference.state)&&c.state!==(reference.state==='signal_present'?'normal':reference.state))contradiction=true;
 }
 return {experimental:true,complete:complete&&channels.every(c=>['normal','no_video'].includes(c.state)),contradiction};
}
function safe(file){let p=path.resolve(file);for(;;){const s=fs.lstatSync(p);if(s.isSymbolicLink()||s.uid!==0||(s.mode&0o022))throw Error('unsafe_path');const parent=path.dirname(p);if(parent===p)break;p=parent;}return file;}
function save(name,value){const s=fs.lstatSync(WORK);if(s.isSymbolicLink()||s.uid!==process.getuid()||(s.mode&0o077))throw Error('unsafe_export_directory');const f=WORK+'/'+name,t=f+'.next';fs.writeFileSync(t,JSON.stringify(value,null,2)+'\n',{mode:0o600,flag:'wx'});fs.renameSync(t,f);}
async function main(){
 if(process.platform!=='linux'||process.argv[2]!=='AUTHORIZE_BRANCH01_NATURAL_CYCLES')throw Error('explicit_action_required');
 const config=JSON.parse(fs.readFileSync(safe(BASE+'/approval.json')));if(process.getuid()!==config.observerUid||require('os').userInfo().username!=='postgres')throw Error('observer_identity');
 if(fs.existsSync(WORK+'/PILOT-APPROVAL.json'))throw Error('pilot_already_exists');
 const deployment=config.deployment;if(deployment.stage!=='6.5.42-chanstatuslist-pilot')throw Error('unexpected_release');
 // Short-lived local peer queries never reserve one of the five runtime-role
 // slots needed by the backend/guardian. No PG credentials or role changes.
 const db={query:async(sql,values)=>peerQuery(sql,values),end:async()=>{}};
 const health=async()=>{const p='/run/la-plata-it-monitor-pilot/status.json',s=fs.statSync(p),g=JSON.parse(fs.readFileSync(p)),age=Date.now()-s.mtimeMs;if(g.ok!==true||g.pilotPolicyHash!==config.pilotPolicyHash||age<0||age>config.guardMaxAgeMs)throw Error('guard_not_verified');const r=require('child_process').spawnSync('/usr/bin/systemctl',['is-active','--quiet','la-plata-it-monitor-pilot.service'],{timeout:5000});const control=(await db.query('SELECT enabled FROM monitoring_control')).rows;return {ready:r.status===0,scheduler_status:control.length===1&&control[0].enabled?'active':'paused'};};
 let approved=false,policy,stop=false,lastId='0',baseline=[],checks=[],streak=0,reason='window_finished',finalized=false,phase='preflight';
 process.once('SIGTERM',()=>{stop=true;});process.once('SIGINT',()=>{stop=true;});
 const observations=()=>({exported_at:new Date().toISOString(),reference:REFERENCE,baseline,checks,consecutive:streak,required:4,reason,extraDvrRequests:0,intervalChanged:false,scopeBranch:1,scopeDevice:'5',parserGlobalEnabled:false});
 async function revoke(){
  const r=await db.query("UPDATE devices SET capabilities=capabilities-'chanstatuslist_pilot' WHERE id=5 AND capabilities->'chanstatuslist_pilot'->>'reference'=$1 RETURNING id",[REFERENCE]);
  if(r.rowCount!==1)throw Error('policy_changed_before_revoke');approved=false;
 }
 try{
  const h=await health();if(!h.ready||h.scheduler_status!=='active')throw Error('backend_unhealthy');
  const d=(await db.query("SELECT d.*,b.number AS branch_number,host(d.ip_address) AS address,m.interval_seconds FROM devices d JOIN branches b ON b.id=d.branch_id JOIN device_monitoring m ON m.device_id=d.id WHERE d.id=5",[])).rows[0];
  if(!d||d.branch_number!==1||d.address!=='172.168.101.8'||d.model!=='DS-7108HGHI-M1'||d.firmware_version!=='V4.83.610'||d.lifecycle_status!=='active'||!d.enabled||d.interval_seconds!==900||Object.hasOwn(d.capabilities,'chanstatuslist_pilot'))throw Error('pilot_inventory_changed');
  const others=await db.query("SELECT id FROM devices WHERE capabilities ? 'chanstatuslist_pilot'");if(others.rowCount)throw Error('other_pilot_present');
  const last=(await db.query("SELECT id,finished_at,details FROM checks WHERE device_id=5 AND check_type='automatic_isapi' AND finished_at IS NOT NULL ORDER BY started_at DESC,id DESC LIMIT 1")).rows[0];
  if(!last||!/^[a-f0-9]{64}$/.test(last.details?.target_signature||''))throw Error('baseline_missing');
  baseline=(last.details.channels||[]).map(c=>({number:c.number,state:c.state,resolution:c.legacy_metadata?.res_desc||null}));
  if(baseline.length!==8||baseline.filter(c=>c.number<=2).some(c=>!['signal_present','normal'].includes(c.state)))throw Error('baseline_signal_changed');
  lastId=String(last.id);const now=Date.now(),cacheAt=Date.parse(d.capabilities?.isapi_cache?.channels?.at);
  if(!Number.isFinite(cacheAt)||d.capabilities.isapi_cache.channels.method!=='video_inputs')throw Error('compatibility_baseline_changed');
  const from=Math.max(now,cacheAt+21600000),until=from+5400000;
  if(until-now>28800000)throw Error('pilot_window_limit');
  policy={version:1,enabled:true,scope:'branch01_dvr',device_id:'5',branch_id:String(d.branch_id),target_signature:last.details.target_signature,model:d.model,firmware_version:d.firmware_version,approved_at:new Date(now).toISOString(),not_before:new Date(from).toISOString(),expires_at:new Date(until).toISOString(),reference:REFERENCE};
  const approval=await db.query("UPDATE devices SET capabilities=jsonb_set(capabilities,'{chanstatuslist_pilot}',$1::jsonb,true) WHERE id=5 AND branch_id=$2 AND model='DS-7108HGHI-M1' AND firmware_version='V4.83.610' AND lifecycle_status='active' AND enabled AND host(ip_address)='172.168.101.8' AND capabilities->'isapi_cache'->'channels'->>'at'=$3 AND NOT EXISTS(SELECT 1 FROM devices WHERE capabilities ? 'chanstatuslist_pilot') AND EXISTS(SELECT 1 FROM branches WHERE id=devices.branch_id AND number=1) AND EXISTS(SELECT 1 FROM device_monitoring WHERE device_id=5 AND interval_seconds=900) RETURNING id",[policy,d.branch_id,d.capabilities.isapi_cache.channels.at]);
  if(approval.rowCount!==1)throw Error('pilot_inventory_changed');approved=true;
  const lite=(await db.query("SELECT id,capabilities ? 'chanstatuslist_pilot' AS pilot FROM devices WHERE id=67")).rows[0];if(!lite||lite.pilot)throw Error('lite_not_disabled');
  save('PILOT-APPROVAL.json',{at:new Date().toISOString(),deploymentId:deployment.id,policy,interval:900,baselineCheck:lastId,liteDisabled:true,observationAccess:'short_lived_local_peer_read_only',runtimeConnectionsReserved:0,independentVideoReference:config.videoReference||null});
  console.log(JSON.stringify({approved:true,from:policy.not_before,until:policy.expires_at,device:'5',otherDevicesEnabled:0}));
  while(Date.now()<until&&!stop){
   phase='read_health';
   const h=await health();if(!h.ready||h.scheduler_status!=='active')throw Error('backend_unhealthy');
   phase='read_saved_checks';
   const rows=(await db.query("SELECT id,finished_at,details FROM checks WHERE device_id=5 AND check_type='automatic_isapi' AND id>$1 AND finished_at IS NOT NULL ORDER BY id LIMIT 32",[lastId])).rows;
   for(const check of rows){
    lastId=String(check.id);if(Date.parse(check.finished_at)<from)continue;
    const a=analyzeCheck(check,baseline),channels=(check.details.channels||[]).map(c=>({number:c.number,state:c.state,online:c.online??null,signal:c.signal??null,record:c.record??null,enabled:c.enabled??null,reason:c.experimental_signal?.reason||null}));
    checks.push({id:String(check.id),at:check.finished_at,method:check.details.channels_method||null,category:check.details.category,analysis:a,channels,attempts:(check.details.attempts||[]).map(t=>({path:t.path,category:t.category,duration_ms:t.duration_ms}))});if(checks.length>64)throw Error('observation_limit');
    streak=a.experimental&&a.complete&&!a.contradiction?streak+1:0;if(a.contradiction){reason='contradiction';stop=true;break;}
   }
   phase='save_observations';save('PILOT-OBSERVATIONS.json',observations());
   if(streak>=4){reason='four_consecutive_checks';break;}
   if(!stop)await new Promise(r=>setTimeout(r,60000));
  }
  if(stop&&reason!=='contradiction')reason='stopped_early';
  phase='revoke';await revoke();const finalHealth=await health();if(!finalHealth.ready||finalHealth.scheduler_status!=='active')throw Error('final_health_failed');
  save('PILOT-OBSERVATIONS.json',observations());save('PILOT-FINAL.json',{at:new Date().toISOString(),reason,completed:streak>=4&&!stop,policyRemoved:true,backendGuardHealthy:true,backendHealthy:true,healthMethod:'fresh_guard_and_systemd_and_sql_control',observed:checks.length,consecutive:streak,globalEnabled:false,liteDisabled:true,independentVideoReference:config.videoReference||null,sameCycleVideoConfirmation:false});finalized=true;
 }catch(e){try{if(approved)await revoke();save('PILOT-OBSERVATIONS.json',observations());save('PILOT-STOPPED.json',{at:new Date().toISOString(),disabled:!approved,phase,errorType:['Error','TypeError','ReferenceError','RangeError'].includes(e.name)?e.name:'Error',errorCode:/^[A-Z0-9_]{1,32}$/.test(e.code||'')?e.code:null,reason:['pilot_inventory_changed','baseline_signal_changed','compatibility_baseline_changed','release_changed','backend_unhealthy','policy_changed_before_revoke'].includes(e.message)?e.message:'pilot_validation_failed'});}catch{console.error('PILOT_CLEANUP_REQUIRES_ADMIN_CHECK');}throw Error('pilot_stopped_safely');
 }finally{await db.end();if(!finalized)process.exitCode=1;}
}
module.exports={analyzeCheck,peerQuery};if(require.main===module)main().catch(()=>{console.error('PILOT_OBSERVER_FAILED_SAFELY');process.exitCode=1;});

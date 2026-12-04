const fs=require('node:fs'),https=require('node:https'),assert=require('node:assert/strict');
const TOOLS='/opt/la-plata-it-monitor-pilot/tools/production-6518';
const WORK='/var/lib/la-plata-it-monitor-pilot/clock-local-validation-r2';
const sort=rows=>rows.sort((a,b)=>Number(a.id)-Number(b.id));
const identity=d=>({id:String(d.id),branch_number:d.branch_number,enabled:d.enabled,lifecycle_status:d.lifecycle_status,ip_address:d.ip_address,port:d.port,protocol:d.protocol});
function validateInventory(all,pending,baseline,settings){
 assert.equal(all.read_only,true);assert.equal(all.network_requests,0);assert.equal(all.total,65);
 const original=sort(baseline.map(identity)),current=sort(all.branches.flatMap(b=>b.devices.map(d=>identity({...d,branch_number:b.number}))));
 assert.deepEqual(current,original,'inventory_identity');
 const active=baseline.filter(d=>d.lifecycle_status==='active'),numbers=new Set(active.map(d=>d.branch_number));
 const missing=Array.from({length:65},(_,i)=>i+1).filter(n=>!numbers.has(n));
 assert.deepEqual(pending.branches.map(b=>b.number),missing,'pending_branches');
 assert.equal(pending.read_only,true);assert.equal(pending.network_requests,0);assert.equal(pending.total,missing.length);
 const schedules=new Map(settings.monitoring.map(m=>[String(m.device_id),m]));
 const enabled=active.filter(d=>d.enabled&&settings.branches.some(b=>b.number===d.branch_number&&b.enabled)&&schedules.has(String(d.id))&&(['tcp_connect','icmp_echo'].includes(schedules.get(String(d.id)).check_method)||/hikvision/i.test(d.manufacturer||''))).length;
 assert.equal(all.summary.registered_dvrs,baseline.length);assert.equal(all.summary.current_dvrs,active.length);assert.equal(all.summary.enabled_dvrs,enabled);assert.equal(all.summary.pending_branches,missing.length);
 const intervals={};
 for(const b of all.branches)for(const d of b.devices){const schedule=schedules.get(String(d.id));assert.equal(d.monitoring.interval_seconds,schedule?Number(schedule.interval_seconds):null,'device_interval');intervals[String(d.monitoring.interval_seconds)]=(intervals[String(d.monitoring.interval_seconds)]||0)+1;}
 return {summary:all.summary,pending:missing,intervals};
}
async function verify({before=false}={}){
 const L=require(TOOLS+'/lib.cjs'),C=require(TOOLS+'/client-access.cjs');L.adminFile(L.ADMIN+'/operator.json');
 const operator=JSON.parse(fs.readFileSync(L.ADMIN+'/operator.json')),config=JSON.parse(fs.readFileSync(L.PRIVATE+'/pilot.json')),access=C.configuration(config),ca=fs.readFileSync(L.PRIVATE+'/backend-ca.pem');let checkpoint='authorization';
 const {requestJson}=require('./https-request.cjs');
 const get=path=>requestJson({hostname:access.bindAddress,port:9443,servername:config.clientAccess?'':'monitor-pilot-backend.internal',ca,headers:{Authorization:'Bearer '+operator.token,Accept:'application/json'}},path);
 try{
  const allowed=await get('/api/inventory/access');assert.equal(allowed.authenticated,true);assert.equal(allowed.write_enabled,true);
  checkpoint='scheduler_and_alerts';const runtime=await get('/api/monitoring/runtime'),alerts=await get('/api/incidents/overview');assert.equal(runtime.runtime.active,true);assert.equal(alerts.read_only,true);assert.equal(alerts.network_requests,0);
  if(before){checkpoint='baseline_inventory';const list=await get('/api/devices?device_type=dvr&limit=1000');assert.equal(list.total,list.devices.length);return {authorized:true,tlsVerified:true,schedulerActive:true,alertsReadable:true,inventory:list.devices.map(d=>({...identity(d),manufacturer:d.manufacturer}))};}
  checkpoint='overview';const all=await get('/api/inventory/dvr-overview?limit=65');checkpoint='pending';const pending=await get('/api/inventory/dvr-overview?presence=pending&limit=65');
  checkpoint='inventory_preservation';const original=JSON.parse(fs.readFileSync(WORK+'/PROMOTION-BEFORE.json'));const result=validateInventory(all,pending,original.api.inventory,original.settings);
  for(const issue of ['authentication','connection','diagnostic']){checkpoint='filter_'+issue;const page=await get('/api/inventory/dvr-overview?issue='+issue+'&limit=65');assert.equal(page.read_only,true);assert.equal(page.network_requests,0);assert.ok(page.branches.every(b=>b.devices.some(d=>d.lifecycle_status==='active'&&d.observation.issue===issue)));}
  checkpoint='local_clock_policy';const view=await get('/api/incidents/overview');assert.ok(view.clock_verifications.length>0);assert.ok(view.clock_verifications.every(r=>r.clock_policy==='paraguay-local-clock-15m-v4'&&r.interval_seconds===300&&r.zone.informational===true&&r.zone.confirmed_level==='normal'));return {authorized:true,tlsVerified:true,schedulerActive:true,alertsReadable:true,...result,clock:{policy:'paraguay-local-clock-15m-v4',interval_seconds:300,threshold_seconds:900,devices:view.clock_verifications.length,zoneIncidentsEnabled:false},readOnly:true,networkRequests:0};
 }catch(error){error.checkpoint=checkpoint;throw error;}finally{operator.token='';}
}
module.exports={verify,validateInventory};

const fs=require('node:fs'),https=require('node:https'),assert=require('node:assert/strict');
const TOOLS='/opt/la-plata-it-monitor-pilot/tools/production-6518';
async function verify({before=false}={}){
 const L=require(TOOLS+'/lib.cjs'),C=require(TOOLS+'/client-access.cjs');L.adminFile(L.ADMIN+'/operator.json');
 const operator=JSON.parse(fs.readFileSync(L.ADMIN+'/operator.json')),config=JSON.parse(fs.readFileSync(L.PRIVATE+'/pilot.json')),access=C.configuration(config),ca=fs.readFileSync(L.PRIVATE+'/backend-ca.pem');
 const get=path=>new Promise((resolve,reject)=>{const req=https.get({hostname:access.bindAddress,port:9443,servername:config.clientAccess?'':'monitor-pilot-backend.internal',path,ca,rejectUnauthorized:true,minVersion:'TLSv1.2',headers:{Authorization:'Bearer '+operator.token,Accept:'application/json'},timeout:10000},res=>{let text='';res.on('data',chunk=>{text+=chunk;if(text.length>2000000)req.destroy(Error('response_limit'));});res.on('end',()=>{if(res.statusCode!==200)return reject(Error('api_http_'+res.statusCode));try{resolve(JSON.parse(text));}catch{reject(Error('api_json'));}});});req.on('error',()=>reject(Error('api_transport')));req.on('timeout',()=>req.destroy(Error('timeout')));});
 try{
  const allowed=await get('/api/inventory/access');assert.equal(allowed.authenticated,true);assert.equal(allowed.write_enabled,true);
  const runtime=await get('/api/monitoring/runtime'),alerts=await get('/api/incidents/overview');assert.equal(runtime.runtime.active,true);assert.equal(alerts.read_only,true);assert.equal(alerts.network_requests,0);
  if(before)return {authorized:true,tlsVerified:true,schedulerActive:true,alertsReadable:true};
  const all=await get('/api/inventory/dvr-overview?limit=65'),pending=await get('/api/inventory/dvr-overview?presence=pending&limit=65');
  assert.equal(all.read_only,true);assert.equal(all.network_requests,0);assert.equal(all.total,65);assert.equal(all.summary.registered_dvrs,48);assert.equal(all.summary.enabled_dvrs,48);assert.equal(all.summary.pending_branches,17);
  assert.deepEqual(pending.branches.map(x=>x.number),[46,47,48,49,50,51,52,53,54,55,56,57,58,59,60,62,63]);
  const intervals=all.branches.flatMap(b=>b.devices).reduce((m,d)=>(m[d.monitoring.interval_seconds]=(m[d.monitoring.interval_seconds]||0)+1,m),{});assert.deepEqual(intervals,{'300':3,'900':45});
  for(const issue of ['authentication','connection','diagnostic']){const page=await get('/api/inventory/dvr-overview?issue='+issue+'&limit=65');assert.equal(page.read_only,true);assert.equal(page.network_requests,0);assert.ok(page.branches.every(b=>b.devices.some(d=>d.lifecycle_status==='active'&&d.observation.issue===issue)));}
  return {authorized:true,tlsVerified:true,schedulerActive:true,alertsReadable:true,summary:all.summary,pending:pending.branches.map(x=>x.number),intervals,readOnly:true,networkRequests:0};
 }finally{operator.token='';}
}
module.exports={verify};if(require.main===module)verify({before:process.argv[2]==='before'}).then(r=>console.log(JSON.stringify(r))).catch(()=>{console.error('api_validation_failed');process.exitCode=1;});

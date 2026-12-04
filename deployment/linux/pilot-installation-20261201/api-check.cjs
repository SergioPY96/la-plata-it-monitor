// Controlled rejection probes: bodies can only preserve the current 900 seconds.
const fs=require('fs'),https=require('https'),crypto=require('crypto'),assert=require('assert/strict');
const W='/var/lib/la-plata-it-monitor-pilot/pilot-installation-20261201',CODE='/opt/la-plata-it-monitor-pilot/observer-0103',CONF='/etc/la-plata-it-monitor-pilot/observer-0103';
assert.equal(process.getuid(),0);assert.equal(JSON.parse(fs.readFileSync(CONF+'/APPROVAL.json')).approved,false);assert.equal(fs.existsSync(CONF+'/ACTIVATED.json'),false);
const ca=fs.readFileSync('/etc/la-plata-it-monitor-pilot/private/backend-ca.pem');
const token=JSON.parse(fs.readFileSync('/etc/la-plata-it-monitor-pilot/admin/operator.json')).token;
function request(method,path,{headers={},body}={}){
 if(!/^\/api\/monitoring\/devices\/(5|11)(\/configuration)?$/.test(path)||!['GET','PATCH'].includes(method))throw Error('probe_scope');
 if(method==='PATCH'&&(!path.endsWith('/configuration')||body?.interval_seconds!==900||body?.enabled!==true||body?.check_method!=='isapi'||body?.confirm!=='CONFIGURE_MONITORING'||headers['If-Match']&&headers['If-Match']!=='"monitor-config-v1-'+ '0'.repeat(64)+'"'))throw Error('probe_must_not_change_intervals');
 const bytes=body?Buffer.from(JSON.stringify(body)):null;
 return new Promise((resolve,reject)=>{const req=https.request({hostname:'10.0.111.140',port:9443,path,method,ca,rejectUnauthorized:true,minVersion:'TLSv1.2',headers:{Authorization:'Bearer '+token,Accept:'application/json',...headers,...bytes?{'Content-Type':'application/json','Content-Length':bytes.length}:{}}},res=>{let n=0,parts=[];res.on('data',b=>{n+=b.length;if(n>131072)return req.destroy(Error('probe_response_limit'));parts.push(b)});res.on('end',()=>{try{resolve({status:res.statusCode,headers:res.headers,body:JSON.parse(Buffer.concat(parts))});}catch{reject(Error('probe_invalid_json'));}});});req.setTimeout(8000,()=>req.destroy(Error('probe_timeout')));req.on('error',reject);req.end(bytes);});
}
async function main(){
 const {createPilotIntervalClient}=require(CODE+'/pilot-api.cjs'),client=createPilotIntervalClient({request}),rows=[];
 const intent={at:new Date().toISOString(),scope:'Only 900-second rejection requests; never request 300 seconds',targets:['5','11'],keys:Object.fromEntries(['5','11'].map(id=>[id,{stale:crypto.randomUUID(),missing:crypto.randomUUID()}]))};
 fs.writeFileSync(W+'/API-PROBE-INTENT.json',JSON.stringify(intent,null,2),{mode:0o600,flag:'wx'});
 for(const id of ['5','11']){
  const before=await client.read(id);assert.equal(before.interval_seconds,900);
  const zero='"monitor-config-v1-'+'0'.repeat(64)+'"';assert.notEqual(before.version,zero);
  const body={confirm:'CONFIGURE_MONITORING',enabled:true,interval_seconds:900,check_method:'isapi'};
  const stale=await request('PATCH','/api/monitoring/devices/'+id+'/configuration',{body,headers:{'If-Match':zero,'Idempotency-Key':intent.keys[id].stale}});assert.equal(stale.status,412,'stale_IfMatch_must_be_rejected');
  const missing=await request('PATCH','/api/monitoring/devices/'+id+'/configuration',{body,headers:{'Idempotency-Key':intent.keys[id].missing}});assert.equal(missing.status,428,'missing_IfMatch_must_be_rejected');
  const after=await client.read(id);assert.deepEqual(after,before,'configuration_changed_during_probe');
  const legacy=await request('GET','/api/monitoring/devices/'+id);assert.equal(legacy.status,200);assert.equal(String(legacy.body.monitoring.device_id),id);assert.equal(legacy.body.monitoring.interval_seconds,900);assert.equal(legacy.body.runtime.status,'active');
  rows.push({deviceId:id,branch:before.branch_number,intervalSeconds:after.interval_seconds,strongETag:true,protocol:after.protocol,staleRejected:stale.status,missingRejected:missing.status,versionUnchanged:true,legacyWindowsR5Read:legacy.status});
 }
 const result={at:new Date().toISOString(),passed:true,httpsVerified:true,devices:rows,intervalChanges:0,manualDiagnostics:0,pilotActivated:false,negativeRequests:4,successfulMutationRequests:0};fs.writeFileSync(W+'/API-CHECK.json',JSON.stringify(result,null,2),{mode:0o600,flag:'wx'});console.log(JSON.stringify(result));
}
main().catch(e=>{console.error(e.message);process.exitCode=1;});

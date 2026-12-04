// Exercises the real observer sandbox without any successful mutation.
const fs=require('fs'),crypto=require('crypto'),assert=require('assert/strict');
const C='/etc/la-plata-it-monitor-pilot/observer-0103',D='/var/lib/la-plata-it-monitor-pilot/observer-0103',O='/opt/la-plata-it-monitor-pilot/observer-0103';
assert.equal(JSON.parse(fs.readFileSync(D+'/STATE.json')).phase,'prepared');assert.equal(JSON.parse(fs.readFileSync(C+'/APPROVAL.json')).approved,false);
const ops=require(O+'/ops.cjs'),api=require(O+'/pilot-api.cjs');
const request=ops.transport({origin:'https://10.0.111.140:9443/',ca:fs.readFileSync('/etc/la-plata-it-monitor-pilot/private/backend-ca.pem'),token:()=>JSON.parse(fs.readFileSync('/etc/la-plata-it-monitor-pilot/admin/operator.json')).token,canActivate:false});
async function main(){const client=api.createPilotIntervalClient({request}),keys=Object.fromEntries(['5','11'].map(id=>[id,crypto.randomUUID()]));fs.writeFileSync(D+'/ACTIVATION-PROBE-INTENT.json',JSON.stringify({at:new Date().toISOString(),keys,onlyIntervalSeconds:900}),{flag:'wx',mode:0o600});const rows=[];
 for(const id of ['5','11']){const before=await client.read(id);assert.equal(before.interval_seconds,900);const zero='"monitor-config-v1-'+'0'.repeat(64)+'"';assert.notEqual(zero,before.version);const response=await request('PATCH','/api/monitoring/devices/'+id+'/configuration',{headers:{'If-Match':zero,'Idempotency-Key':keys[id]},body:{confirm:'CONFIGURE_MONITORING',enabled:true,interval_seconds:900,check_method:'isapi'}});assert.equal(response.status,412);assert.deepEqual(await client.read(id),before);rows.push({deviceId:id,status:response.status,versionUnchanged:true});}
 console.log(JSON.stringify({passed:true,realSandbox:true,devices:rows,successfulWrites:0,intervalsChanged:false,diagnosticsExecuted:0}));}
main().catch(e=>{console.error(e.message);process.exitCode=1;});

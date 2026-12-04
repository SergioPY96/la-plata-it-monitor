// Inject an HTTPS-verifying administrative request function. No credentials,
// production address, legacy fallback or automatic activation is embedded.
const {randomUUID}=require('node:crypto');
const scopes={'5':1,'11':3},tag=v=>typeof v==='string'&&/^"monitor-config-v1-[a-f0-9]{64}"$/.test(v),uuid=v=>typeof v==='string'&&/^[a-f0-9]{8}-[a-f0-9]{4}-[a-f0-9]{4}-[a-f0-9]{4}-[a-f0-9]{12}$/.test(v);
function createPilotIntervalClient({request,onConflict=event=>console.warn(JSON.stringify(event))}){
 const scope=id=>{id=String(id);if(!Object.hasOwn(scopes,id))throw Error('pilot_scope_denied');return id;};
 function configuration(response,id){const c=response.body?.configuration;if(response.status!==200||!c||c.protocol!=='atomic-if-match-v1'||String(c.device_id)!==id||c.branch_number!==scopes[id]||!c.device_enabled||!c.branch_enabled||c.lifecycle_status!=='active'||c.check_method!=='isapi'||!c.configured||!tag(c.version)||response.headers.etag!==c.version)throw Error('conditional_configuration_unavailable');return c;}
 async function read(id){id=scope(id);return configuration(await request('GET','/api/monitoring/devices/'+id+'/configuration',{}),id);}
 async function change(id,version,operationId,interval){id=scope(id);if(!tag(version)||!uuid(operationId))throw Error('conditional_witness_required');const r=await request('PATCH','/api/monitoring/devices/'+id+'/configuration',{headers:{'If-Match':version,'Idempotency-Key':operationId},body:{confirm:'CONFIGURE_MONITORING',enabled:true,interval_seconds:interval,check_method:'isapi'}});if(r.status===412){try{await onConflict({event:'pilot_interval_conflict',device_id:id,status:412,action:'operator_review_required'});}catch{/* Conflict must never turn into a retry that overwrites another admin. */}return {outcome:'conflict'};}const c=configuration(r,id);if(c.interval_seconds!==interval)throw Error('interval_verification_failed');return {outcome:'ok',configuration:c,replayed:r.headers['idempotency-replayed']==='true'};}
 return {atomicConditional:true,read,
  // Persist both keys and the expected version BEFORE sending this request.
  newKeys:()=>({operationId:randomUUID(),restoreOperationId:randomUUID()}),
  async activate({id,expectedVersion,operationId,restoreOperationId}){if(!uuid(restoreOperationId))throw Error('persisted_restore_key_required');const current=await read(id);if(current.version===expectedVersion&&current.interval_seconds!==900)throw Error('pilot_requires_initial_900');const result=await change(id,expectedVersion,operationId,300);return result.outcome==='conflict'?result:{...result,witness:{version:result.configuration.version,restoreOperationId}};},
  async restore({id,from,to,witness}){if(from!==300||to!==900||!witness||!uuid(witness.restoreOperationId))throw Error('invalid_pilot_restore');const r=await change(id,witness.version,witness.restoreOperationId,900);if(r.outcome==='conflict')return 'conflict';witness.restoredVersion=r.configuration.version;return r.replayed?'already_restored':'restored';},
  async verify({targets,witnesses}){if(JSON.stringify([...targets].map(String).sort())!==JSON.stringify(['11','5']))return false;for(const id of targets){const current=await read(id);if(current.interval_seconds!==900||current.version!==witnesses?.[id]?.restoredVersion)return false;}return true;}
 };
}
module.exports={createPilotIntervalClient};

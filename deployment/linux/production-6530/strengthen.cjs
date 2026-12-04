const fs=require('fs'),r='C:/Proyectos/la-plata-it-monitor';let p=r+'/database/migrations/014_dvr_target_onboarding.sql',s=fs.readFileSync(p,'utf8');const needle=" IF NOT FOUND THEN\n  IF p_action='revoke'";const insert=` IF FOUND AND target.desired_enabled=target.applied_enabled AND target.revision=target.applied_revision AND target.desired_enabled=(p_action='authorize') AND target.protection=p_protection AND target.ca_selector=p_ca AND target.last_error_code IS NULL THEN
  INSERT INTO device_target_requests(id,target_id,action,target_revision,payload,actor_authorization_id,actor_session_hash,issuer_hash,status,completed_at)
  VALUES(p_request_id,target.id,p_action,target.revision,body,actor,p_session_hash,p_issuer_hash,'applied',now());
  INSERT INTO device_target_audit(target_id,request_id,action,actor_authorization_id) VALUES(target.id,p_request_id,'confirmed_existing_'||p_action,actor);
  RETURN jsonb_build_object('request_id',p_request_id,'target_id',target.id,'status','applied');
 END IF;
 IF NOT FOUND THEN
  IF p_action='revoke'`;
if(!s.includes(needle))throw Error('missing SQL anchor');s=s.replace(needle,insert);s=s.replace(" UPDATE device_target_requests SET status='superseded'",` IF p_action='revoke' THEN
  UPDATE devices SET enabled=false WHERE branch_id=branch_key AND ip_address=p_ip AND port=p_port AND protocol=p_protocol AND device_type IN ('dvr','nvr') AND lifecycle_status='active';
  UPDATE device_onboarding SET status='cancelled',last_error_code='authorization_revoked',lease_token=NULL,lease_until=NULL WHERE device_id IN (SELECT id FROM devices WHERE branch_id=branch_key AND ip_address=p_ip AND port=p_port AND protocol=p_protocol AND device_type IN ('dvr','nvr'));
 END IF;
 UPDATE device_target_requests SET status='superseded'`);fs.writeFileSync(p,s);
p=r+'/backend/src/target-authorizations/service.js';s=fs.readFileSync(p,'utf8').replace('automatic_onboarding:','automatic_onboarding:');s=s.replace("scope:'approved_branch_networks'","scope:'approved_branch_networks',automatic_onboarding:capability.automatic_onboarding===true").replace('return {...rows[0].request,applied:false};',"return {...rows[0].request,applied:rows[0].request.status==='applied'};");fs.writeFileSync(p,s);
p=r+'/deployment/linux/production-6530/tools/target-policy.cjs';s=fs.readFileSync(p,'utf8').replace('function find(c,target){const r=read(c).records', 'function find(c,target,{reader=read}={}){const r=reader(c).records').replace('async function assertDatabaseTarget(client,target,c){const r=find(c,target);','async function assertDatabaseTarget(client,target,c,{reader=read,route=routeCheck}={}){const r=find(c,target,{reader});').replace('routeCheck(c,r.ip_address);return true;','route(c,r.ip_address);return true;');fs.writeFileSync(p,s);
console.log('Revocacion inmediata e idempotencia incorporadas');
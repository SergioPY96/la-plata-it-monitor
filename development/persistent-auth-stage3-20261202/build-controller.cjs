const fs=require('node:fs'),path=require('node:path'),crypto=require('node:crypto');const stage=__dirname,root=path.resolve(stage,'../..'),source=path.join(root,'deployment/linux/production-6530/tools');
let s=fs.readFileSync(path.join(source,'target-controller.cjs'),'utf8');
const pattern=/EXISTS\(SELECT 1 FROM admin_sessions s JOIN admin_authorizations a[\s\S]*?a\.issuer_hash=\$1\) AS actor_valid/;
if(!pattern.test(s))throw Error('CONTROLLER_SOURCE_CHANGED');
s=s.replace(pattern,'monitor_auth.target_actor_valid(r.id,$1) AS actor_valid');
// Preserve attribution for both actor types, without changing the network checks.
s=s.replace('actor_authorization_id,details) VALUES($1,$2,\'rejected\',$3,$4)','actor_authorization_id,actor_grant_id,details) VALUES($1,$2,\'rejected\',$3,$4,$5)').replace('r.actor_authorization_id,{reason:error}','r.actor_authorization_id,r.actor_grant_id,{reason:error}');
s=s.replace('action,actor_authorization_id) VALUES($1,$2,$3,$4)','action,actor_authorization_id,actor_grant_id) VALUES($1,$2,$3,$4,$5)').replace("'applied_'+r.action,r.actor_authorization_id]","'applied_'+r.action,r.actor_authorization_id,r.actor_grant_id]");
fs.writeFileSync(path.join(stage,'backend/target-controller.cjs'),s);fs.copyFileSync(path.join(source,'target-policy.cjs'),path.join(stage,'backend/target-policy.cjs'));
fs.writeFileSync(path.join(stage,'backend/CONTROLLER-SOURCE.json'),JSON.stringify({source:'deployment/linux/production-6530/tools/target-controller.cjs',sha256:crypto.createHash('sha256').update(fs.readFileSync(path.join(source,'target-controller.cjs'))).digest('hex'),changes:['actor validity via SQL function','both actor ids in audit'],unchanged:['root guard','database role identity','scope','route','TLS','nft scoped set','revision','five minute validity','snapshot integrity'],productionApproved:false},null,2));

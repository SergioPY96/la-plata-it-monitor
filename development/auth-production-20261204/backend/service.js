import {randomUUID} from 'node:crypto';
import {hash,secret,passwordHash,passwordMatches,envelope,passwordInput} from './crypto.js';
export class AuthError extends Error{constructor(code,status=401){super(code);this.code=code;this.status=status;}}
const uuid=x=>typeof x==='string'&&/^[0-9a-f]{8}-[0-9a-f]{4}-[1-5][0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i.test(x);
const token=(prefix,x)=>typeof x==='string'&&new RegExp('^'+prefix+'_[A-Za-z0-9_-]{43}$').test(x);
const normalize=x=>typeof x==='string'&&/^[a-z0-9][a-z0-9._-]{2,63}$/.test(x)?x:null;
export function createAuthService({pool,serverId,wrappingKey,dummyPasswordHash,recoveryDelivery}){
 if(!pool||!serverId||!dummyPasswordHash)throw Error('EXPLICIT_AUTH_CONFIGURATION_REQUIRED');
 const box=envelope(wrappingKey,serverId);
 async function tx(fn){const c=await pool.connect();let committed=false;try{await c.query('BEGIN');await c.query("SET LOCAL statement_timeout='3s'; SET LOCAL lock_timeout='1s'");const result=await fn(c);await c.query('COMMIT');committed=true;if(result?.denied)throw new AuthError(result.denied);return result;}catch(e){if(!committed)await c.query('ROLLBACK').catch(()=>{});throw e;}finally{c.release();}}
 const audit=(c,event,g={})=>c.query('INSERT INTO monitor_auth.audit(event,grant_id,username,client_id) VALUES($1,$2,$3,$4)',[event,g.id||null,g.username||null,g.client_id||null]);
 async function activeGrant(c,id,lock=false){
  // Consistent account -> grant locking, also used by password recovery.
  if(lock){const owner=(await c.query('SELECT username FROM monitor_auth.grants WHERE id=$1',[id])).rows[0];if(!owner)return null;await c.query('SELECT username FROM monitor_auth.accounts WHERE username=$1 FOR UPDATE',[owner.username]);}
  return (await c.query(`SELECT g.*,a.enabled,a.revision FROM monitor_auth.grants g JOIN monitor_auth.accounts a ON a.username=g.username WHERE g.id=$1 ${lock?'FOR UPDATE OF g':''}`,[id])).rows[0];
 }
 const active=g=>g&&!g.revoked_at&&g.enabled&&String(g.account_revision)===String(g.revision)&&g.server_id===serverId;
 async function issue(c,kind,clientId,grantId=null){const value=secret(kind==='admin'?'lpaccess':'lpview');const r=await c.query("INSERT INTO monitor_auth.sessions(token_hash,kind,grant_id,client_id,expires_at) VALUES($1,$2,$3,$4,now()+make_interval(secs=>$5)) RETURNING expires_at",[hash(value),kind,grantId,clientId,kind==='admin'?900:300]);return {access_token:value,expires_at:r.rows[0].expires_at,kind};}
 async function session(c,value,kind){if(!token(kind==='admin'?'lpaccess':'lpview',value))throw new AuthError('SESSION_REJECTED');const s=(await c.query('SELECT * FROM monitor_auth.sessions WHERE token_hash=$1 AND kind=$2 AND expires_at>now()',[hash(value),kind])).rows[0];if(!s)throw new AuthError('SESSION_REJECTED');if(kind==='admin'&&!active(await activeGrant(c,s.grant_id)))throw new AuthError('SESSION_REJECTED');return s;}
 async function revoke(c,g,event){await c.query('UPDATE monitor_auth.grants SET revoked_at=COALESCE(revoked_at,now()),previous_hash=NULL,pending_id=NULL,pending_response=NULL WHERE id=$1',[g.id]);await c.query('DELETE FROM monitor_auth.sessions WHERE grant_id=$1',[g.id]);await audit(c,event,g);}
 async function grantForToken(c,value,clientId){if(!uuid(clientId)||!token('lprefresh',value))throw new AuthError('REFRESH_REJECTED');const h=hash(value);const row=(await c.query('SELECT id FROM monitor_auth.grants WHERE refresh_hash=$1 OR previous_hash=$1 UNION SELECT grant_id id FROM monitor_auth.used_refresh WHERE token_hash=$1',[h])).rows[0];if(!row)throw new AuthError('REFRESH_REJECTED');const g=await activeGrant(c,row.id,true);if(!active(g)||g.client_id!==clientId)throw new AuthError('REFRESH_REJECTED');return {g,h};}
 async function checkPassword(username,password){const a=normalize(username)?(await pool.query('SELECT username,password_hash,revision FROM monitor_auth.accounts WHERE username=$1 AND enabled',[username])).rows[0]:null;const ok=await passwordMatches(password,a?.password_hash||dummyPasswordHash);if(!ok||!a)throw new AuthError('LOGIN_REJECTED');return a;}
 async function recoveryContext(c,value,operationId,proofToken,stage){
  if(!uuid(operationId))throw new AuthError('INVALID_OPERATION',400);
  const s=await session(c,value,'admin'),g=await activeGrant(c,s.grant_id,true);
  // Recovery and replenishment serialize on the same account; check again after waiting.
  if(!active(g))throw new AuthError('SESSION_REJECTED');
  if(!token('lpproof',proofToken))throw new AuthError('PROOF_REJECTED',403);
  const proof=await c.query("UPDATE monitor_auth.proofs SET used_at=now() WHERE token_hash=$1 AND grant_id=$2 AND action='recovery_change' AND payload_hash=$3 AND expires_at>now() AND used_at IS NULL RETURNING token_hash",[hash(proofToken),g.id,hash(JSON.stringify([stage,operationId]))]);
  if(!proof.rowCount)throw new AuthError('PROOF_REJECTED',403);
  return g;
 }
 return {
  // Only encrypted deliveries cross the native bridge; codes are never returned in JSON.
  prepareRecovery(value,{operation_id,proof_token}){return tx(async c=>{
   if(typeof recoveryDelivery?.seal!=='function'||!/^[a-f0-9]{64}$/.test(recoveryDelivery.recipientSha256||''))throw new AuthError('RECOVERY_DELIVERY_UNAVAILABLE',503);
   const g=await recoveryContext(c,value,operation_id,proof_token,'prepare');
   const previous=(await c.query('SELECT * FROM monitor_auth.recovery_batches WHERE id=$1',[operation_id])).rows[0];
   if(previous){if(previous.grant_id!==g.id||previous.state!=='pending'||new Date(previous.expires_at)<=new Date())throw new AuthError('RECOVERY_BATCH_CONFLICT',409);return {operation_id,ciphertext:previous.ciphertext,cipher_sha256:previous.cipher_sha256,recipient_sha256:previous.recipient_sha256};}
   await c.query("UPDATE monitor_auth.recovery_batches SET state='expired',ciphertext=NULL,code_hashes=NULL WHERE username=$1 AND state='pending'",[g.username]);
   const codes=Array.from({length:8},()=>secret('lprecovery'));
   const custodyAck=secret('lpcustody');
   const ciphertext=await recoveryDelivery.seal({username:g.username,operation_id,codes,custody_ack:custodyAck});
   if(!Buffer.isBuffer(ciphertext)||ciphertext.length<64||ciphertext.length>65536)throw new AuthError('RECOVERY_DELIVERY_UNAVAILABLE',503);
   const digest=hash(ciphertext),encoded=ciphertext.toString('base64');
   await c.query("INSERT INTO monitor_auth.recovery_batches(id,username,grant_id,account_revision,code_hashes,ciphertext,cipher_sha256,recipient_sha256,custody_ack_hash,expires_at) VALUES($1,$2,$3,$4,$5,$6,$7,$8,$9,now()+interval '24 hours')",[operation_id,g.username,g.id,g.revision,codes.map(hash),encoded,digest,recoveryDelivery.recipientSha256,hash(custodyAck)]);
   await audit(c,'recovery_batch_prepared',g);
   return {operation_id,ciphertext:encoded,cipher_sha256:digest,recipient_sha256:recoveryDelivery.recipientSha256};
  });},
  activateRecovery(value,{operation_id,proof_token,cipher_sha256,recipient_sha256,custody_ack}){return tx(async c=>{
   const g=await recoveryContext(c,value,operation_id,proof_token,'activate');
   const b=(await c.query('SELECT * FROM monitor_auth.recovery_batches WHERE id=$1 FOR UPDATE',[operation_id])).rows[0];
   if(!b||b.grant_id!==g.id||String(b.account_revision)!==String(g.revision)||b.state!=='pending'||new Date(b.expires_at)<=new Date()||b.cipher_sha256!==cipher_sha256||b.recipient_sha256!==recipient_sha256||!token('lpcustody',custody_ack)||hash(custody_ack)!==b.custody_ack_hash)throw new AuthError('RECOVERY_CUSTODY_REJECTED',409);
   await c.query('UPDATE monitor_auth.recovery SET used_at=COALESCE(used_at,now()) WHERE username=$1',[g.username]);
   // No UPSERT: a collision with any old/consumed token aborts the whole transaction.
   for(const digest of b.code_hashes)await c.query('INSERT INTO monitor_auth.recovery(token_hash,username) VALUES($1,$2)',[digest,g.username]);
   await c.query("UPDATE monitor_auth.recovery_batches SET state='activated',ciphertext=NULL,code_hashes=NULL WHERE id=$1",[operation_id]);
   await audit(c,'recovery_batch_activated',g);return {activated:true,count:8};
  });},
  viewer(clientId){if(!uuid(clientId))throw new AuthError('INVALID_CLIENT',400);return tx(c=>issue(c,'viewer',clientId));},
  async login({username,password,client_id}){
   if(!uuid(client_id))throw new AuthError('INVALID_CLIENT',400);const a=await checkPassword(username,password);
   return tx(async c=>{const current=(await c.query('SELECT * FROM monitor_auth.accounts WHERE username=$1 FOR UPDATE',[a.username])).rows[0];if(!current?.enabled||String(a.revision)!==String(current.revision))throw new AuthError('LOGIN_REJECTED');
    const count=(await c.query('SELECT count(*)::int n FROM monitor_auth.grants WHERE username=$1 AND revoked_at IS NULL',[a.username])).rows[0].n;if(count>=32)throw new AuthError('INSTALLATION_LIMIT',409);
    const refresh=secret('lprefresh'),g={id:randomUUID(),username:a.username,client_id};await c.query('INSERT INTO monitor_auth.grants(id,username,client_id,server_id,refresh_hash,account_revision) VALUES($1,$2,$3,$4,$5,$6)',[g.id,g.username,client_id,serverId,hash(refresh),a.revision]);await audit(c,'login',g);return {...await issue(c,'admin',client_id,g.id),refresh_token:refresh,grant_id:g.id,server_id:serverId};});
  },
  refresh({refresh_token,client_id,operation_id}){if(!uuid(operation_id))throw new AuthError('INVALID_OPERATION',400);return tx(async c=>{const {g,h}=await grantForToken(c,refresh_token,client_id);
   if(g.pending_id===operation_id&&(h===g.refresh_hash||h===g.previous_hash))return box.open(g.pending_response);
   if(h!==g.refresh_hash){await revoke(c,g,'refresh_reuse_revoked');return {denied:'REFRESH_REUSE'};}
   if(g.pending_id)throw new AuthError('REFRESH_ACK_REQUIRED',409);
   const next=secret('lprefresh'),response={...await issue(c,'admin',client_id,g.id),refresh_token:next,grant_id:g.id,operation_id,server_id:serverId};
   await c.query('INSERT INTO monitor_auth.used_refresh(token_hash,grant_id) VALUES($1,$2)',[h,g.id]);await c.query('UPDATE monitor_auth.grants SET refresh_hash=$2,previous_hash=$3,pending_id=$4,pending_response=$5 WHERE id=$1',[g.id,hash(next),h,operation_id,box.seal(response)]);await audit(c,'refresh_rotated',g);return response;});},
  acknowledge({refresh_token,client_id,operation_id}){return tx(async c=>{const {g,h}=await grantForToken(c,refresh_token,client_id);if(h!==g.refresh_hash||!uuid(operation_id)||(g.pending_id?g.pending_id!==operation_id:g.last_ack_id!==operation_id))throw new AuthError('ACK_REJECTED');await c.query('UPDATE monitor_auth.grants SET previous_hash=NULL,pending_id=NULL,pending_response=NULL,last_ack_id=$2 WHERE id=$1',[g.id,operation_id]);return {acknowledged:true};});},
  logout({refresh_token,client_id}){return tx(async c=>{const {g}=await grantForToken(c,refresh_token,client_id);await revoke(c,g,'logout');return {revoked:true};});},
  verify(value,{admin=false}={}){return tx(async c=>{const kind=token('lpaccess',value)?'admin':'viewer';if(admin&&kind!=='admin')throw new AuthError('ADMIN_REQUIRED',403);const s=await session(c,value,kind);return {kind,client_id:s.client_id,grant_id:s.grant_id};});},
  async reauthenticate(value,{password,action,payload_hash}){
   if(!['global_monitoring','target_authorization','recovery_change'].includes(action)||! /^[a-f0-9]{64}$/.test(payload_hash||''))throw new AuthError('INVALID_CRITICAL_ACTION',400);
   const s=await tx(c=>session(c,value,'admin')),g=(await pool.query('SELECT username FROM monitor_auth.grants WHERE id=$1',[s.grant_id])).rows[0],a=await checkPassword(g.username,password);
   return tx(async c=>{await session(c,value,'admin');const grant=await activeGrant(c,s.grant_id,true);if(String(grant.revision)!==String(a.revision))throw new AuthError('SESSION_REJECTED');const proof=secret('lpproof');await c.query("INSERT INTO monitor_auth.proofs(token_hash,grant_id,action,payload_hash,expires_at) VALUES($1,$2,$3,$4,now()+interval '5 minutes')",[hash(proof),grant.id,action,payload_hash]);await audit(c,'critical_reauthenticated',grant);return {proof_token:proof};});
  },
  consumeProof(value,{proof_token,action,payload_hash}){return tx(async c=>{const s=await session(c,value,'admin');if(!token('lpproof',proof_token))throw new AuthError('PROOF_REJECTED',403);const r=await c.query('UPDATE monitor_auth.proofs SET used_at=now() WHERE token_hash=$1 AND grant_id=$2 AND action=$3 AND payload_hash=$4 AND expires_at>now() AND used_at IS NULL RETURNING token_hash',[hash(proof_token),s.grant_id,action,payload_hash]);if(!r.rowCount)throw new AuthError('PROOF_REJECTED',403);return {confirmed:true};});},
  async recover({username,recovery_code,new_password}){if(!normalize(username)||!token('lprecovery',recovery_code))throw new AuthError('RECOVERY_REJECTED');passwordInput(new_password);const encoded=await passwordHash(new_password);return tx(async c=>{
   const a=(await c.query('SELECT * FROM monitor_auth.accounts WHERE username=$1 AND enabled FOR UPDATE',[username])).rows[0];if(!a)throw new AuthError('RECOVERY_REJECTED');const r=await c.query('UPDATE monitor_auth.recovery SET used_at=now() WHERE username=$1 AND token_hash=$2 AND used_at IS NULL RETURNING username',[username,hash(recovery_code)]);if(!r.rowCount)throw new AuthError('RECOVERY_REJECTED');await c.query('UPDATE monitor_auth.accounts SET password_hash=$2,revision=revision+1 WHERE username=$1',[username,encoded]);await c.query('UPDATE monitor_auth.recovery SET used_at=COALESCE(used_at,now()) WHERE username=$1',[username]);await c.query("UPDATE monitor_auth.recovery_batches SET state='expired',ciphertext=NULL,code_hashes=NULL WHERE username=$1 AND state='pending'",[username]);await c.query('UPDATE monitor_auth.grants SET revoked_at=COALESCE(revoked_at,now()),previous_hash=NULL,pending_id=NULL,pending_response=NULL WHERE username=$1',[username]);await c.query('DELETE FROM monitor_auth.sessions WHERE grant_id IN(SELECT id FROM monitor_auth.grants WHERE username=$1)',[username]);await audit(c,'password_recovered',{username});return {reset:true,login_required:true,recovery_replenishment_required:true};});}
 };
}

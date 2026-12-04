// Supplement to the immutable r11 candidate. No HTTP provisioning or production defaults.
import {randomUUID} from 'node:crypto';
import {hash,secret,passwordHash} from '../auth-production-20261204/backend/crypto.js';
const uuid=x=>typeof x==='string'&&/^[a-f0-9-]{36}$/.test(x);
const sha=x=>typeof x==='string'&&/^[a-f0-9]{64}$/.test(x);
function anchors(a){if(!a||Object.keys(a).sort().join()!=='legacyHash,pkiPolicyHash,readerPolicyHash'||!Object.values(a).every(sha))throw Error('ANCHORS_REQUIRED');return a;}
const same=(a,b)=>JSON.stringify(a,Object.keys(a).sort())===JSON.stringify(b,Object.keys(b).sort());
export function createRestoreController({pool,store,verifyContext,stopIngress,readAnchors,delivery,verifyLedger}){
 if(!pool||!store||![verifyContext,stopIngress,readAnchors,verifyLedger].every(f=>typeof f==='function')||typeof delivery?.seal!=='function'||!sha(delivery.recipientSha256))throw Error('PROTECTED_ADAPTER_REQUIRED');
 const load=()=>{const f=store.read();if(!f||f.format!=='auth-restore-fence-v1'||!uuid(f.generation)||!['active','quarantined','prepared'].includes(f.phase))throw Error('RESTORE_FENCE_REQUIRED');return f;};
 const mark=async c=>{const r=await c.query("SELECT obj_description('monitor_auth'::regnamespace,'pg_namespace') marker");try{return JSON.parse(r.rows[0].marker);}catch{throw Error('RESTORE_MARKER_MISSING');}};
 async function setMark(c,m){await c.query('COMMENT ON SCHEMA monitor_auth IS '+(await c.query('SELECT quote_literal($1) value',[JSON.stringify(m)])).rows[0].value);}
 async function tx(fn){const c=await pool.connect();try{await c.query('BEGIN');await c.query("SET LOCAL lock_timeout='2s';SET LOCAL statement_timeout='5s'");await c.query("SELECT pg_advisory_xact_lock(hashtext('monitor_auth.historical_restore'))");await verifyLedger(c);const v=await fn(c);await c.query('COMMIT');return v;}catch(e){await c.query('ROLLBACK').catch(()=>{});throw e;}finally{c.release();}}
 async function prepared(c,f,allowActivated=false){if(load().generation!==f.generation||load().phase!==f.phase)throw Error('RESTORE_CONCURRENT_CHANGE');const m=await mark(c);if(m.format!==f.format||m.generation!==f.generation||!['prepared',...(allowActivated?['active']:[])].includes(m.phase)||!m.receipt||m.receipt.username!=='soporte.it')throw Error('RESTORE_PREPARE_MISMATCH');
  const r=m.receipt,a=(await c.query('SELECT * FROM monitor_auth.accounts WHERE username=$1 FOR UPDATE',['soporte.it'])).rows[0];if(!a||a.enabled!==(m.phase==='active')||String(a.revision)!==String(r.revision)||hash(a.password_hash)!==r.passwordHashDigest)throw Error('RESTORE_ACCOUNT_MISMATCH');
  const count=(await c.query("SELECT count(*)::int n FROM monitor_auth.recovery WHERE username='soporte.it' AND used_at IS NULL")).rows[0].n;if(count!==8)throw Error('RESTORE_CODES_MISMATCH');
  if(await store.deliveryHash(f.generation)!==r.cipherSha256)throw Error('RESTORE_DELIVERY_MISMATCH');return r;
 }
 return {
  async enroll(){await verifyContext('initial-enrollment');if(store.read())throw Error('FENCE_ALREADY_EXISTS');const a=anchors(await readAnchors()),generation=randomUUID();await tx(async c=>{const raw=(await c.query("SELECT obj_description('monitor_auth'::regnamespace,'pg_namespace') marker")).rows[0].marker;if(raw!==null)throw Error('MARKER_ALREADY_EXISTS');await setMark(c,{format:'auth-restore-fence-v1',generation,phase:'active'});});
   // DB first. A crash before external publication leaves a marker and no fence: fail closed.
   await store.write({format:'auth-restore-fence-v1',generation,phase:'active',activeAnchors:a});return {enrolled:true};},
  async verifyOnline(){const f=load();if(f.phase!=='active')throw Error('AUTH_RESTORE_REQUIRED');if(!same(anchors(await readAnchors()),f.activeAnchors))throw Error('AUTH_ANCHORS_CHANGED');const m=await mark(pool);if(m.generation!==f.generation||m.phase!=='active'||m.format!==f.format)throw Error('HISTORICAL_AUTH_RESTORE_DETECTED');const after=load();if(after.phase!=='active'||after.generation!==f.generation)throw Error('AUTH_RESTORE_REQUIRED');return {allowed:true};},
  async begin({backupSha256}){if(!sha(backupSha256))throw Error('BACKUP_IDENTITY_REQUIRED');await verifyContext('begin');const f=load();if(f.phase!=='active')throw Error('RESTORE_ALREADY_PENDING');
   if(!same(anchors(await readAnchors()),f.activeAnchors))throw Error('EXTERNAL_POLICY_REAPPROVAL_REQUIRED');
   const next={format:f.format,generation:randomUUID(),phase:'quarantined',backupSha256,previousGeneration:f.generation,previousAnchors:anchors(await readAnchors())};
   await store.write(next);await stopIngress();await verifyContext('offline');return {quarantined:true,generation:next.generation};},
  async prepare({password}){await verifyContext('offline');const f=load();if(f.phase!=='quarantined')throw Error('RESTORE_QUARANTINE_REQUIRED');const encoded=await passwordHash(password);let receipt;
   await tx(async c=>{
    const current=(await c.query('SELECT username,revision FROM monitor_auth.accounts FOR UPDATE')).rows;if(current.length>1||current.some(a=>a.username!=='soporte.it'))throw Error('SINGLE_SUPPORT_ACCOUNT_REQUIRED');
    // A committed preparation must be resumed, never generate a different code set.
    let prior;try{prior=await mark(c);}catch{}if(prior?.generation===f.generation)throw Error('USE_RESTORE_RESUME');
    await c.query('UPDATE monitor_auth.grants SET revoked_at=COALESCE(revoked_at,now()),previous_hash=NULL,pending_id=NULL,pending_response=NULL WHERE revoked_at IS NULL OR pending_id IS NOT NULL');
    await c.query('UPDATE monitor_auth.sessions SET expires_at=now() WHERE expires_at>now()');
    await c.query('UPDATE monitor_auth.proofs SET used_at=now(),expires_at=LEAST(expires_at,now()) WHERE used_at IS NULL');
    await c.query('UPDATE monitor_auth.recovery SET used_at=now() WHERE used_at IS NULL');
    await c.query("UPDATE monitor_auth.recovery_batches SET state='expired',ciphertext=NULL,code_hashes=NULL WHERE state='pending'");
    await c.query('UPDATE public.admin_authorizations SET revoked_at=now() WHERE revoked_at IS NULL');
    await c.query("UPDATE public.admin_sessions SET expires_at=GREATEST(created_at+interval '1 microsecond',now()) WHERE expires_at>now()"); // Parent grant is always revoked, including future-dated rows.
    let revision;if(current.length){revision=(await c.query("UPDATE monitor_auth.accounts SET enabled=false,password_hash=$1,revision=revision+1 WHERE username='soporte.it' RETURNING revision",[encoded])).rows[0].revision;}else{revision=(await c.query("INSERT INTO monitor_auth.accounts(username,password_hash,enabled) VALUES('soporte.it',$1,false) RETURNING revision",[encoded])).rows[0].revision;}
    const codes=Array.from({length:8},()=>secret('lprecovery')),ack=secret('lpcustody');
    const ciphertext=await delivery.seal({format:'auth-dr-custody-v1',generation:f.generation,username:'soporte.it',codes,custody_ack:ack});if(!Buffer.isBuffer(ciphertext)||ciphertext.length<64||ciphertext.length>65536)throw Error('ENCRYPTED_DELIVERY_REQUIRED');
    receipt={username:'soporte.it',revision:String(revision),passwordHashDigest:hash(encoded),cipherSha256:hash(ciphertext),recipientSha256:delivery.recipientSha256,custodyAckHash:hash(ack)};
    await store.writeDelivery(f.generation,ciphertext); // fsync before commit; encrypted only.
    for(const code of codes)await c.query("INSERT INTO monitor_auth.recovery(token_hash,username) VALUES($1,'soporte.it')",[hash(code)]);
    await setMark(c,{format:f.format,generation:f.generation,phase:'prepared',receipt});
    await c.query("INSERT INTO monitor_auth.audit(event,username) VALUES('historical_restore_sanitized','soporte.it')");
   });
   await store.write({...f,phase:'prepared',receipt});return {prepared:true,generation:f.generation,cipherSha256:receipt.cipherSha256,recipientSha256:receipt.recipientSha256};},
  async resume(){await verifyContext('offline');const f=load();if(!['quarantined','prepared'].includes(f.phase))throw Error('RESTORE_NOT_PENDING');const receipt=await tx(c=>prepared(c,f));await store.write({...f,phase:'prepared',receipt});return {prepared:true,cipherSha256:receipt.cipherSha256};},
  async retryPreparation(){await verifyContext('offline');const f=load();if(f.phase!=='quarantined')throw Error('RESTORE_QUARANTINE_REQUIRED');await tx(async c=>{let m;try{m=await mark(c);}catch{}if(m?.generation===f.generation)throw Error('USE_RESTORE_RESUME');});const generation=randomUUID();await store.write({...f,generation,abandonedGeneration:f.generation});return {generation,quarantined:true};},
  async activate({custodyAck}){await verifyContext('offline');const f=load();if(f.phase!=='prepared')throw Error('RESTORE_NOT_PREPARED');const a=anchors(await readAnchors());
   if(a.legacyHash===f.previousAnchors.legacyHash)throw Error('LEGACY_MASTER_ROTATION_REQUIRED');
   // A database restore must not roll back externally maintained reader/PKI revocations.
   if(a.readerPolicyHash!==f.previousAnchors.readerPolicyHash||a.pkiPolicyHash!==f.previousAnchors.pkiPolicyHash)throw Error('EXTERNAL_POLICY_REAPPROVAL_REQUIRED');
   await tx(async c=>{const r=await prepared(c,f,true);if(typeof custodyAck!=='string'||!/^lpcustody_[A-Za-z0-9_-]{43}$/.test(custodyAck)||hash(custodyAck)!==r.custodyAckHash)throw Error('RESTORE_CUSTODY_REJECTED');
    if((await mark(c)).phase==='active')return; // Retry after lost external publication, no duplicate audit.
    await c.query("UPDATE monitor_auth.accounts SET enabled=true WHERE username='soporte.it'");await c.query('UPDATE monitor_auth.target_binding SET issuer_hash=$1',[a.legacyHash]);await setMark(c,{format:f.format,generation:f.generation,phase:'active',receipt:r});await c.query("INSERT INTO monitor_auth.audit(event,username) VALUES('historical_restore_activated','soporte.it')");});
   // Failure here keeps external fence prepared; never revert it to old active state.
   await store.write({...f,phase:'active',activeAnchors:a});return {activated:true,loginRequired:true};}
 };
}

export function restoreMiddleware(controller){return async(_req,res,next)=>{try{await controller.verifyOnline();next();}catch{res.status(503).json({category:'AUTH_RESTORE_REQUIRED'});}};}

// Runtime uses its existing read-only query capabilities, never the privileged controller.
export function createRestoreVerifier({pool,readFence,readAnchors}){return {async verifyOnline(){const f=readFence();if(f?.format!=='auth-restore-fence-v1'||!uuid(f.generation)||f.phase!=='active')throw Error('AUTH_RESTORE_REQUIRED');if(!same(anchors(await readAnchors()),f.activeAnchors))throw Error('AUTH_ANCHORS_CHANGED');const m=JSON.parse((await pool.query("SELECT obj_description('monitor_auth'::regnamespace,'pg_namespace') marker")).rows[0].marker);if(m?.generation!==f.generation||m.phase!=='active'||m.format!==f.format)throw Error('HISTORICAL_AUTH_RESTORE_DETECTED');const after=readFence();if(after?.phase!=='active'||after.generation!==f.generation)throw Error('AUTH_RESTORE_REQUIRED');return {allowed:true};}};}

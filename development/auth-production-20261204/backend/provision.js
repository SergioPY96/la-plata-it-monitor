import {passwordHash,hash,secret} from './crypto.js';
// Privileged local service, NOT an HTTP route. Operator authentication and attestation
// must be supplied by the protected updater, never by a JSON request from the client.
export function createInitialProvisioner({pool,verifyProtectedContext,delivery}){
 if(typeof verifyProtectedContext!=='function'||typeof delivery?.seal!=='function'||!/^[a-f0-9]{64}$/.test(delivery.recipientSha256||''))throw Error('PROTECTED_PROVISION_CONTEXT_REQUIRED');
 async function tx(fn){await verifyProtectedContext();const c=await pool.connect();try{await c.query('BEGIN');await c.query("SET LOCAL lock_timeout='2s'; SET LOCAL statement_timeout='5s'");await c.query("SELECT pg_advisory_xact_lock(hashtext('monitor_auth.initial_account'))");const r=await fn(c);await c.query('COMMIT');return r;}catch(e){await c.query('ROLLBACK').catch(()=>{});throw e;}finally{c.release();}}
 return {
  async prepare(username,password){if(!/^[a-z0-9][a-z0-9._-]{2,63}$/.test(username))throw Error('INVALID_USERNAME');const encoded=await passwordHash(password);return tx(async c=>{
   if((await c.query('SELECT username FROM monitor_auth.accounts LIMIT 1')).rowCount)throw Error('INITIAL_ACCOUNT_ALREADY_EXISTS');
   const codes=Array.from({length:8},()=>secret('lprecovery'));
   const custodyAck=secret('lpcustody');const ciphertext=await delivery.seal({username,codes,custody_ack:custodyAck});if(!Buffer.isBuffer(ciphertext)||ciphertext.length<64||ciphertext.length>65536)throw Error('ENCRYPTED_DELIVERY_REQUIRED');
   await c.query('INSERT INTO monitor_auth.accounts(username,password_hash,enabled) VALUES($1,$2,false)',[username,encoded]);
   for(const code of codes)await c.query('INSERT INTO monitor_auth.recovery(token_hash,username) VALUES($1,$2)',[hash(code),username]);
   const receipt={username,revision:1,password_sha256:hash(encoded),cipher_sha256:hash(ciphertext),recipient_sha256:delivery.recipientSha256,custody_ack_hash:hash(custodyAck)};
   await c.query('INSERT INTO monitor_auth.initial_provision(username,receipt) VALUES($1,$2)',[username,receipt]);
   await c.query("INSERT INTO monitor_auth.audit(event,username) VALUES('initial_admin_prepared',$1)",[username]);
   return {...receipt,ciphertext:ciphertext.toString('base64')};
  });},
  activate({username,cipher_sha256,recipient_sha256,custody_ack}){return tx(async c=>{
   const a=(await c.query('SELECT * FROM monitor_auth.accounts WHERE username=$1 FOR UPDATE',[username])).rows[0];
   const p=(await c.query('SELECT receipt FROM monitor_auth.initial_provision WHERE username=$1 AND activated_at IS NULL FOR UPDATE',[username])).rows[0]?.receipt;
   const count=(await c.query('SELECT count(*)::int n FROM monitor_auth.recovery WHERE username=$1 AND used_at IS NULL',[username])).rows[0].n;
   if(!a||a.enabled||!p||String(a.revision)!==String(p.revision)||hash(a.password_hash)!==p.password_sha256||count!==8||p.cipher_sha256!==cipher_sha256||p.recipient_sha256!==recipient_sha256||typeof custody_ack!=='string'||!/^lpcustody_[A-Za-z0-9_-]{43}$/.test(custody_ack)||hash(custody_ack)!==p.custody_ack_hash)throw Error('CUSTODY_ACK_REJECTED');
   await c.query('UPDATE monitor_auth.accounts SET enabled=true WHERE username=$1',[username]);
   await c.query('UPDATE monitor_auth.initial_provision SET activated_at=now() WHERE username=$1',[username]);
   await c.query("INSERT INTO monitor_auth.audit(event,username) VALUES('initial_admin_activated',$1)",[username]);return {enabled:true};
  });}
 };
}

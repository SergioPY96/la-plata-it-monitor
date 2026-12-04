// LABORATORY MODEL ONLY. Not an Ubuntu installer or a production bootstrap CLI.
import path from 'node:path';
import {passwordHash,secret,hash} from '../../../../development/persistent-auth-20261202/backend/crypto.js';
export async function material(username,password){
 if(!/^[a-z0-9][a-z0-9._-]{2,63}$/.test(username))throw Error('INVALID_USERNAME');
 const codes=Array.from({length:8},()=>secret('lprecovery'));
 return {username,encoded:await passwordHash(password),codes};
}
async function identity(client,expectedDir){
 if(process.platform!=='win32'||path.dirname(expectedDir)!==path.resolve(process.env.TEMP||process.env.TMP)||!path.basename(expectedDir).startsWith('laplata-bootstrap-review-'))throw Error('DISPOSABLE_WINDOWS_LAB_ONLY');
 const r=(await client.query('SELECT * FROM public.bootstrap_review_identity()')).rows[0];
 if(r.db!=='laplata_auth_bootstrap_lab'||r.address!=='127.0.0.1'||r.port===5432||path.resolve(r.dir).toLowerCase()!==path.resolve(expectedDir,'pg').toLowerCase())throw Error('LAB_DATABASE_IDENTITY_REQUIRED');
}
async function transaction(pool,expectedDir,work){const c=await pool.connect();try{await identity(c,expectedDir);await c.query('BEGIN');await c.query("SET LOCAL lock_timeout='1s'; SET LOCAL statement_timeout='3s'");const result=await work(c);await c.query('COMMIT');return result;}catch(e){await c.query('ROLLBACK').catch(()=>{});throw e;}finally{c.release();}}
export function prepare(pool,expectedDir,value,seal){return transaction(pool,expectedDir,async c=>{
 await c.query("SELECT pg_advisory_xact_lock(hashtext('monitor_auth.initial_account'))");
 if((await c.query('SELECT username FROM monitor_auth.accounts LIMIT 1')).rowCount)throw Error('INITIAL_ACCOUNT_ALREADY_EXISTS');
 await c.query('INSERT INTO monitor_auth.accounts(username,password_hash,enabled) VALUES($1,$2,false)',[value.username,value.encoded]);
 for(const code of value.codes)await c.query('INSERT INTO monitor_auth.recovery(token_hash,username) VALUES($1,$2)',[hash(code),value.username]);
 // The only recipient of plaintext codes is this explicit in-memory envelope callback.
 const delivery=await seal({username:value.username,codes:value.codes});
 if(!/^[a-f0-9]{64}$/.test(delivery?.cipherSha256||'')||!/^[a-f0-9]{64}$/.test(delivery?.recipientSha256||''))throw Error('ENCRYPTED_CUSTODY_REQUIRED');
 const audit=(await c.query("INSERT INTO monitor_auth.audit(event,username) VALUES('initial_admin_prepared',$1) RETURNING id",[value.username])).rows[0];
 return {username:value.username,revision:1,auditId:audit.id,encodedSha256:hash(value.encoded),...delivery,enabled:false};
});}
export function activate(pool,expectedDir,receipt,ack){return transaction(pool,expectedDir,async c=>{
 if(ack?.delivered!==true||ack.cipherSha256!==receipt.cipherSha256||ack.recipientSha256!==receipt.recipientSha256)throw Error('CUSTODY_ACK_REQUIRED');
 await c.query("SELECT pg_advisory_xact_lock(hashtext('monitor_auth.initial_account'))");
 const account=(await c.query('SELECT * FROM monitor_auth.accounts WHERE username=$1 FOR UPDATE',[receipt.username])).rows[0];
 const codes=await c.query('SELECT token_hash FROM monitor_auth.recovery WHERE username=$1 AND used_at IS NULL',[receipt.username]);
 if(!account||account.enabled||String(account.revision)!==String(receipt.revision)||hash(account.password_hash)!==receipt.encodedSha256||codes.rowCount!==8)throw Error('INITIAL_ACCOUNT_STATE_CHANGED');
 await c.query('UPDATE monitor_auth.accounts SET enabled=true WHERE username=$1',[receipt.username]);
 await c.query("INSERT INTO monitor_auth.audit(event,username) VALUES('initial_admin_activated',$1)",[receipt.username]);
 return {enabled:true};
});}

// Ephemeral authentication metadata only; never incidents, monitoring or audit history.
export function createAuthMaintenance(){let database,last=0,pending;
 async function purge(){const c=await database.connect();try{await c.query('BEGIN');await c.query("SET LOCAL statement_timeout='250ms';SET LOCAL lock_timeout='100ms'");
  await c.query('DELETE FROM monitor_auth.sessions WHERE token_hash IN(SELECT token_hash FROM monitor_auth.sessions WHERE expires_at<now() ORDER BY expires_at LIMIT 500 FOR UPDATE SKIP LOCKED)');
  await c.query("DELETE FROM monitor_auth.proofs WHERE token_hash IN(SELECT token_hash FROM monitor_auth.proofs WHERE expires_at<now()-interval '24 hours' LIMIT 500 FOR UPDATE SKIP LOCKED)");
  await c.query("UPDATE monitor_auth.recovery_batches SET state='expired',ciphertext=NULL,code_hashes=NULL WHERE state='pending' AND expires_at<=now()");
  await c.query('COMMIT');
 }catch(e){await c.query('ROLLBACK').catch(()=>{});throw e;}finally{c.release();}}
 return {bind(db){database=db;},tick(){if(!database||pending||Date.now()-last<60000||!Number.isInteger(database.idleCount)||database.idleCount<1)return;last=Date.now();pending=purge().catch(()=>process.stderr.write('{"event":"auth_maintenance_failed","retry":"bounded"}\n')).finally(()=>{pending=null;});},settle:()=>pending||Promise.resolve()};
}

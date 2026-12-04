import fs from 'node:fs';import {hash} from './crypto.js';
const policyBytes=fs.readFileSync(new URL('../MIGRATION-POLICY.json',import.meta.url)),policy=JSON.parse(policyBytes);
export async function migrateCandidate(pool,{databaseName,verifyAttestations,expectedSha256,expectedPolicySha256}={}){
 if(typeof verifyAttestations!=='function'||typeof databaseName!=='string'||expectedSha256!==policy.sha256||hash(policyBytes)!==expectedPolicySha256)throw Error('PROTECTED_MIGRATION_CONTEXT_REQUIRED');
 const bytes=fs.readFileSync(new URL('../sql/'+policy.name,import.meta.url));
 if(hash(bytes)!==expectedSha256)throw Error('MIGRATION_INTEGRITY');
 // The caller must be the protected updater. An ordinary HTTP account cannot invoke this module.
 await verifyAttestations({source:20,target:21,sha256:expectedSha256,policySha256:expectedPolicySha256});
 const c=await pool.connect();try{
  await c.query('BEGIN');await c.query("SET LOCAL lock_timeout='2s'; SET LOCAL statement_timeout='30s'");
  await c.query('SELECT pg_advisory_xact_lock(724103501)');
  if((await c.query('SELECT current_database() db')).rows[0].db!==databaseName)throw Error('DATABASE_IDENTITY');
  const ledger=(await c.query('SELECT name,trim(checksum) checksum FROM public.schema_migrations ORDER BY name')).rows;
  if(JSON.stringify(ledger)!==JSON.stringify(policy.baseline))throw Error('EXACT_020_LEDGER_REQUIRED');
  await c.query(bytes.toString('utf8'));
  await c.query('INSERT INTO public.schema_migrations(name,checksum) VALUES($1,$2)',[policy.name,policy.sha256]);
  await c.query('COMMIT');return {source:20,target:21,sha256:policy.sha256};
 }catch(e){await c.query('ROLLBACK').catch(()=>{});throw e;}finally{c.release();}
}

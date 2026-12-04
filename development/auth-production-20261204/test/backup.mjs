import {spawn} from 'node:child_process';import {pipeline} from 'node:stream/promises';import fs from 'node:fs';import path from 'node:path';import {createHash} from 'node:crypto';import assert from 'node:assert/strict';
const bin=process.platform==='win32'?'C:/Program Files/PostgreSQL/18/bin/':'/usr/lib/postgresql/16/bin/';
const exe=name=>bin+name+(process.platform==='win32'?'.exe':'');
const openssl=process.platform==='win32'?'C:/Program Files/Git/mingw64/bin/openssl.exe':'openssl';
const quote=x=>'"'+x.replaceAll('"','""')+'"';
export async function contents(c){
 const tables=(await c.query("SELECT schemaname,tablename FROM pg_tables WHERE schemaname NOT IN ('pg_catalog','information_schema') ORDER BY schemaname,tablename")).rows,rows=[];
 for(const t of tables){const hash=createHash('sha256');let count=0;
  await c.query('DECLARE content_cursor NO SCROLL CURSOR FOR SELECT row_to_json(t)::text payload FROM '+quote(t.schemaname)+'.'+quote(t.tablename)+' t ORDER BY row_to_json(t)::text COLLATE "C"');
  try{while(true){const batch=await c.query('FETCH FORWARD 50 FROM content_cursor');if(!batch.rowCount)break;for(const row of batch.rows){hash.update(row.payload+'\n');count++;}}}finally{await c.query('CLOSE content_cursor');}
  rows.push({table:t.schemaname+'.'+t.tablename,count,sha256:hash.digest('hex')});
 }
 const sequences=[];for(const s of (await c.query("SELECT schemaname,sequencename FROM pg_sequences WHERE schemaname NOT IN ('pg_catalog','information_schema') ORDER BY schemaname,sequencename")).rows){const r=(await c.query('SELECT last_value::text,is_called FROM '+quote(s.schemaname)+'.'+quote(s.sequencename))).rows[0];sequences.push({sequence:s.schemaname+'.'+s.sequencename,...r});}
 return {tables:rows,sequences};
}
function child(command,args,env){const p=spawn(command,args,{windowsHide:true,env,stdio:['pipe','pipe','pipe']});let error='';p.stderr.on('data',b=>{if(error.length<4096)error+=b;});const done=new Promise((resolve,reject)=>{p.once('error',reject);p.once('close',code=>code===0?resolve():reject(Error('LAB_STREAM_CHILD_FAILED '+path.basename(command)+' '+code)));});done.catch(()=>{});return {p,done};}
export async function backupRestore({owner,restored,port,dir}){
 const c=await owner.connect();const env={...process.env,PGHOST:'127.0.0.1',PGPORT:String(port),PGUSER:'auth_lab',PGDATABASE:'laplata_auth_candidate'};delete env.PGPASSWORD;delete env.PGSERVICE;
 let before,after;const archive=path.join(dir,'candidate-backup.cms');
 try{
  await c.query('BEGIN ISOLATION LEVEL REPEATABLE READ READ ONLY');await c.query("SET LOCAL work_mem='4MB'");const snapshot=(await c.query('SELECT pg_export_snapshot() id')).rows[0].id;
  before=await contents(c);
  const dump=child(exe('pg_dump'),['-Fc','--no-owner','--no-acl','--snapshot='+snapshot],env);
  const seal=child(openssl,['cms','-encrypt','-binary','-aes256','-outform','DER',path.join(dir,'recipient.pem')],env);
  await Promise.all([pipeline(dump.p.stdout,seal.p.stdin),pipeline(seal.p.stdout,fs.createWriteStream(archive,{flags:'wx',mode:0o600})),dump.done,seal.done]);await c.query('COMMIT');
  await owner.query('CREATE DATABASE laplata_auth_restored');
  const unseal=child(openssl,['cms','-decrypt','-binary','-inform','DER','-in',archive,'-recip',path.join(dir,'recipient.pem'),'-inkey',path.join(dir,'recipient.key')],env);
  const restore=child(exe('pg_restore'),['--exit-on-error','--no-owner','--no-acl','-d','laplata_auth_restored'],env);
  await Promise.all([pipeline(unseal.p.stdout,restore.p.stdin),unseal.done,restore.done]);
  const r=await restored.connect();try{await r.query('BEGIN ISOLATION LEVEL REPEATABLE READ READ ONLY');after=await contents(r);await r.query('COMMIT');}finally{r.release();}
  assert.deepEqual(after,before);
  const digest=createHash('sha256');for await(const bytes of fs.createReadStream(archive))digest.update(bytes);
  return {cipherSha256:digest.digest('hex'),cipherBytes:fs.statSync(archive).size,allTables:before.tables,allSequences:before.sequences,comparison:'same exported snapshot, all rows, cursor batches of 50; no truncation or sampling',guardianValidated:false};
 }catch(e){await c.query('ROLLBACK').catch(()=>{});throw e;}finally{c.release();}
}

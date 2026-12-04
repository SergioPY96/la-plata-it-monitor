// Privileged CLI child only; no listener, argv SQL, logging, or HTTP entry point.
import fs from 'node:fs';import os from 'node:os';import readline from 'node:readline';import pg from 'pg';
if(process.platform!=='linux'||os.userInfo().username!=='postgres'||process.stdin.isTTY||!/^Uid:\s+0\s/m.test(fs.readFileSync('/proc/'+process.ppid+'/status','utf8')))throw Error('ROOT_PARENT_REQUIRED');
const lines=readline.createInterface({input:process.stdin,crlfDelay:Infinity});let pool,client;
try{for await(const line of lines){if(Buffer.byteLength(line)>1048576)throw Error('PIPE_LIMIT');const x=JSON.parse(line);if(!pool){if(x.database!=='laplata_auth_dr_lab'||os.hostname()!=='monitor-phase11-lab'||fs.readFileSync('/sys/class/dmi/id/sys_vendor','utf8').trim()!=='QEMU')throw Error('ISOLATED_DATABASE_REQUIRED');pool=new pg.Pool({host:'/var/run/postgresql',user:'postgres',database:x.database,max:1,connectionTimeoutMillis:3000,statement_timeout:10000});client=await pool.connect();process.stdout.write('{"ready":true}\n');continue;}
 try{const r=await client.query(x.sql,x.values||[]);process.stdout.write(JSON.stringify({rows:r.rows||[],rowCount:r.rowCount||0})+'\n');}catch(e){process.stdout.write(JSON.stringify({error:/^[A-Z0-9]{5}$/.test(e.code||'')?e.code:'SQL_FAILED'})+'\n');}}
}finally{if(client)client.release(true);if(pool)await pool.end();}

import fs from 'node:fs';import os from 'node:os';import {createHash} from 'node:crypto';import {createRequire} from 'node:module';import {pathToFileURL} from 'node:url';
if(os.userInfo().username!=='postgres'||process.stdin.isTTY||!/^Uid:\s+0\s/m.test(fs.readFileSync('/proc/'+process.ppid+'/status','utf8')))throw Error('root_parent_required');
let raw='';for await(const b of process.stdin){raw+=b;if(raw.length>16384)throw Error('input_limit');}const input=JSON.parse(raw),hash=b=>createHash('sha256').update(b).digest('hex');
const dir='/opt/la-plata-it-monitor-pilot/candidates/auth-release-r1',policy=JSON.parse(fs.readFileSync(dir+'/release/development/auth-production-20261204/MIGRATION-POLICY.json'));
if(input.policySha256!==hash(fs.readFileSync(dir+'/release/development/auth-production-20261204/MIGRATION-POLICY.json')))throw Error('policy_integrity');
const bytes=fs.readFileSync(dir+'/release/database/migrations/'+policy.name);if(hash(bytes)!==policy.sha256)throw Error('migration_integrity');
const {authRoleSql}=await import(pathToFileURL(dir+'/release/development/auth-production-20261204/backend/roles.js'));
const {Pool}=createRequire(dir+'/release/package.json')('pg'),pool=new Pool({host:'/var/run/postgresql',user:'postgres',database:'laplata_monitor_pilot',max:1,connectionTimeoutMillis:5000});const c=await pool.connect();
try{await c.query('BEGIN');await c.query("SET LOCAL lock_timeout='5s';SET LOCAL statement_timeout='60s'");await c.query('SELECT pg_advisory_xact_lock(724103501)');const ledger=(await c.query('SELECT name,trim(checksum) checksum FROM schema_migrations ORDER BY name')).rows;if(JSON.stringify(ledger)!==JSON.stringify(policy.baseline))throw Error('exact_020_required');
 const roles=Object.fromEntries(['runtime','bootstrap','reader','owner','controller','backup'].map(k=>[k,'laplata_auth_'+k]));
 for(const name of Object.values(roles))await c.query('CREATE ROLE '+name+' NOLOGIN NOSUPERUSER NOCREATEDB NOCREATEROLE NOREPLICATION NOBYPASSRLS');
 await c.query(bytes.toString());await c.query(authRoleSql(roles));
 // PG16 defaults a new membership's INHERIT option from the member's NOINHERIT.
 // Grant only these explicit capabilities; never change the login role globally.
 await c.query('GRANT laplata_auth_runtime TO lp_monitor_pilot_runtime WITH INHERIT TRUE, SET FALSE, ADMIN FALSE;GRANT laplata_auth_backup TO lp_monitor_pilot_backup WITH INHERIT TRUE, SET FALSE, ADMIN FALSE;GRANT laplata_auth_controller TO lp_monitor_pilot_target_control WITH INHERIT TRUE, SET FALSE, ADMIN FALSE');
 for(const [member,capability]of [['lp_monitor_pilot_runtime','laplata_auth_runtime'],['lp_monitor_pilot_backup','laplata_auth_backup'],['lp_monitor_pilot_target_control','laplata_auth_controller']]){const r=(await c.query('SELECT inherit_option,set_option,admin_option FROM pg_auth_members WHERE member=$1::regrole AND roleid=$2::regrole',[member,capability])).rows[0];if(!r?.inherit_option||r.set_option||r.admin_option)throw Error('exact_auth_membership_required');}
 await c.query('INSERT INTO monitor_auth.target_binding(server_id,issuer_hash) VALUES($1,$2)',[input.serverId,input.issuerHash]);
 await c.query('INSERT INTO schema_migrations(name,checksum) VALUES($1,$2)',[policy.name,policy.sha256]);await c.query('COMMIT');console.log(JSON.stringify({migrated:true,source:20,target:21,checksum:policy.sha256}));
}catch(e){await c.query('ROLLBACK').catch(()=>{});throw Error('auth_migration_rolled_back:'+String(e.code||e.message));}finally{c.release();await pool.end();}

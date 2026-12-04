// Guardia: verifica seguridad y sincroniza solicitudes de destinos autenticadas. TLS solo sin credenciales; no ejecuta ISAPI.
const fs=require('node:fs'),path=require('node:path'),crypto=require('node:crypto');
const {spawnSync}=require('node:child_process'),{pathToFileURL}=require('node:url'),{createRequire}=require('node:module');
const S=require('./storage.cjs'),N=require('./network.cjs'),limits=require('./limits.cjs'),policy=require('./policy.json');
const ROOT='/opt/la-plata-it-monitor-pilot',PRIVATE='/etc/la-plata-it-monitor-pilot/private',ADMIN='/etc/la-plata-it-monitor-pilot/admin',STATE='/run/la-plata-it-monitor-pilot/status.json';
const digest=b=>crypto.createHash('sha256').update(b).digest('hex');
function fileHash(file){const h=crypto.createHash('sha256'),fd=fs.openSync(file,'r'),buffer=Buffer.alloc(128*1024);try{let n;while((n=fs.readSync(fd,buffer,0,buffer.length,null))>0)h.update(buffer.subarray(0,n));return h.digest('hex');}finally{fs.closeSync(fd);}}
function command(exe,args){const r=spawnSync(exe,args,{encoding:'utf8',timeout:5000,maxBuffer:1024*1024,env:{PATH:'/usr/sbin:/usr/bin:/sbin:/bin',LANG:'C.UTF-8'}});if(r.error||r.status!==0)throw Error('command_unavailable');return r.stdout.trim();}
function approval(){S.securePath(ADMIN+'/host-approval.json',{secret:true});const s=fs.statSync(ADMIN+'/host-approval.json');if(s.mode&0o077)throw Error('admin_permissions');return JSON.parse(fs.readFileSync(ADMIN+'/host-approval.json'));}
function release(){const selector=fs.lstatSync(ROOT+'/current');if(!selector.isSymbolicLink()||selector.uid!==0)throw Error('release_selector');const real=fs.realpathSync(ROOT+'/current'),rel=path.relative(ROOT+'/releases',real);if(!rel||rel.startsWith('..')||rel.includes(path.sep))throw Error('release_outside');S.securePath(real,{directory:true});return real;}
function checkHost(c,{staticOnly=false}={}){
 if(process.platform!=='linux'||process.arch!=='x64'||!/^v24\./.test(process.version)||process.getuid()!==0)throw Error('native_root_node24_required');
 for(const p of [ROOT,ROOT+'/tools',PRIVATE,ADMIN,'/var/lib/la-plata-it-monitor-pilot/logs','/var/backups/la-plata-it-monitor-pilot']){const st=S.securePath(p,{directory:true,secret:p===ADMIN||p===PRIVATE});if(st.dev!==fs.statSync('/').dev)throw Error('unexpected_filesystem');}
 if(Number(fs.statfsSync('/').type)!==0xef53)throw Error('ext4_required');
 const binary=fs.realpathSync('/usr/bin/node');if(!binary.startsWith('/usr/')||fs.lstatSync('/usr/bin/node').uid!==0)throw Error('node_path');S.securePath(binary);if(fileHash(binary)!==c.nodeSha256)throw Error('node_changed');
 require('../authorization.cjs').verifyHost(c);const actualUid=Number(command('/usr/bin/id',['-u','laplata-monitor']));
 const table=command('/usr/sbin/nft',['-j','-nn','list','table','inet','laplata_monitor_pilot']);N.approve(table,c,actualUid,{staticOnly}); const p=JSON.parse(fs.readFileSync(PRIVATE+'/pilot.json')); require('../manual.cjs').approval(p);require('../manual.cjs').approval(c);if(require('../manual.cjs').policyIdentity(p)!==require('../manual.cjs').policyIdentity(c))throw Error('pilot_policy_changed');
 // El administrador valida la semantica y las sondas antes de firmar este hash.
 limits.self('la-plata-it-monitor-pilot-guard.service',c.ioDevice);
 for(const name of ['service.json','backend.env','server-cert.pem','server-key.pem','isapi-aes.key','backend-ca.pem','pilot.json'])S.securePath(PRIVATE+'/'+name,{secret:true});
 if(fs.statSync(PRIVATE+'/isapi-aes.key').size!==32)throw Error('aes_length');
 return actualUid;
}
async function collect(c){
 await require('../commissioning-check.cjs').main(); const real=release();const {loadServiceEnvironment}=await import(pathToFileURL(real+'/backend/src/windows-service/environment.js').href);
 const v=await loadServiceEnvironment(PRIVATE+'/service.json',real);
 if(v.HOST!==require('../client-access.cjs').configuration(c).bindAddress||v.PORT!=='9443'||v.PGHOST!=='127.0.0.1'||v.PGPORT!=='5432'||v.PGDATABASE!=='laplata_monitor_pilot'||v.PGUSER!=='lp_monitor_pilot_runtime')throw Error('database_identity_configuration');
 const {Client}=createRequire(real+'/package.json')('pg');const db=new Client({host:v.PGHOST,port:Number(v.PGPORT),database:v.PGDATABASE,user:v.PGUSER,password:v.PGPASSWORD,ssl:v.PGSSL==='true'?{rejectUnauthorized:true,ca:fs.readFileSync(v.PGSSL_CA_FILE)}:false,connectionTimeoutMillis:3000,query_timeout:5000,options:'-c default_transaction_read_only=on'});
 let database;
 try{await db.connect();const row=(await db.query('SELECT current_database() AS db,current_user AS role,pg_database_size(current_database())::float8 AS bytes')).rows[0];if(row.db!=='laplata_monitor_pilot'||row.role!=='lp_monitor_pilot_runtime')throw Error('database_identity');database=Number(row.bytes);}finally{await db.end();}
 const wal=c.walDirectory;if(!/^\/var\/lib\/postgresql\/16\/[a-zA-Z0-9_-]+\/pg_wal$/.test(wal||''))throw Error('wal_directory_unapproved');
 const machine=fs.readFileSync('/etc/machine-id','utf8').trim();if(!/^[a-f0-9]{32}$/.test(machine))throw Error('machine_id');
 const journal='/var/log/journal/'+machine+'.la-plata-it-monitor-pilot',volatile='/run/log/journal/'+machine+'.la-plata-it-monitor-pilot';if(!fs.existsSync(journal)&&!fs.existsSync(volatile))throw Error('journal_unavailable');
 const stats=fs.statfsSync('/');
 return {freeBytes:Number(stats.bavail)*Number(stats.bsize),freeInodes:Number(stats.ffree),application:S.scan(ROOT,{links:{[ROOT+'/current']:real},immutable:true}),logs:S.scan('/var/lib/la-plata-it-monitor-pilot/logs')+(fs.existsSync(journal)?S.scan(journal):0)+(fs.existsSync(volatile)?S.scan(volatile):0),backups:S.scan('/var/backups/la-plata-it-monitor-pilot'),database,wal:S.scan(wal)};
}
function publish(value){S.securePath('/run/la-plata-it-monitor-pilot',{directory:true});const temp=STATE+'.next';fs.writeFileSync(temp,JSON.stringify(value),{mode:0o644,flag:'wx'});fs.chmodSync(temp,0o644);fs.renameSync(temp,STATE);}
function attestation(unit='la-plata-it-monitor-pilot.service'){
 const backup=unit==='la-plata-it-monitor-pilot-backup.service';const policyFile=backup?ADMIN+'/host-approval.json':PRIVATE+'/pilot.json';const p=JSON.parse(fs.readFileSync(policyFile));require('../manual.cjs').approval(p);const s=S.securePath(STATE);const row=JSON.parse(fs.readFileSync(STATE));
 if((backup?row.hostApprovalHash:row.pilotPolicyHash)!==digest(fs.readFileSync(policyFile))||row.ok!==true||Date.now()-s.mtimeMs>policy.attestationMaxAgeSeconds*1000||s.mtimeMs>Date.now()+1000||row.policySha256!==digest(fs.readFileSync(__dirname+'/policy.json')))throw Error('guard_stale_or_blocked');
 limits.self(unit,row.ioDevice);return {preflightVerified:true,hardQuotas:false};
}
async function main(args){
 if(args.length!==1||!['check','attestation','status'].includes(args[0]))throw Error('arguments');
 if(args[0]==='attestation')return attestation();
 if(args[0]==='status')return JSON.parse(fs.readFileSync(STATE));
 let result;
 try{const c=approval();checkHost(c,{staticOnly:!!c.managedInventory?.targetControl});if(c.managedInventory?.targetControl){await require('../target-controller.cjs').synchronize(c);N.approve(command('/usr/sbin/nft',['-j','-nn','list','table','inet','laplata_monitor_pilot']),c,c.uid);}const snapshot=await collect(c);result={...S.evaluate(snapshot),at:new Date().toISOString(),snapshot,ioDevice:c.ioDevice,hostApprovalHash:digest(fs.readFileSync(ADMIN+'/host-approval.json')),pilotPolicyHash:digest(fs.readFileSync(PRIVATE+'/pilot.json')),policySha256:digest(fs.readFileSync(__dirname+'/policy.json'))};publish(result);}
 catch(error){const allowed=new Set(['nft_changed','network_not_approved','node_changed','authorization_revoked','authorization_invalid','critical_change_unapproved','deployment_integrity_mismatch','tls_invalid','unsafe_path','unsafe_immutable_file','unexpected_filesystem','ext4_required','aes_length','scan_limit','unexpected_link','io_device_missing','io_unbounded','kernel_limits_invalid','wal_directory_unapproved','linux_unit_required','native_root_node24_required']);result={ok:false,reasons:[allowed.has(error.message)?error.message:'preflight_unavailable_or_unsafe'],warnings:[],at:new Date().toISOString()};try{publish(result);}catch{}}
 if(!result.ok)process.exitCode=1;return result;
}
module.exports={main,attestation,release,collect,checkHost,fileHash};
if(require.main===module)main(process.argv.slice(2)).then(r=>console.log(JSON.stringify(r))).catch(()=>{console.error('Guardia no disponible. Inicio bloqueado; no se muestran secretos.');process.exitCode=1;});
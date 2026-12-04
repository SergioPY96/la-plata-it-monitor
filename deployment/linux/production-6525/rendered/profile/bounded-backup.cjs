// Backup acotado: streaming, cifrado, hash incremental y sin borrado automatico.
const fs=require('node:fs'),path=require('node:path'),crypto=require('node:crypto');
const {spawn}=require('node:child_process'),{Transform}=require('node:stream'),{pipeline}=require('node:stream/promises');
const S=require('./storage.cjs'),G=require('./guard.cjs'),policy=require('./policy.json');
const L=require('../lib.cjs'),profiles=require('../backup.cjs');
const ADMIN='/etc/la-plata-it-monitor-pilot/admin',BACKUPS='/var/backups/la-plata-it-monitor-pilot';
function limiter(max,{remaining=()=>Infinity,hash=crypto.createHash('sha256')}={}){
 if(!Number.isSafeInteger(max)||max<=0)throw Error('invalid_budget');let bytes=0;
 const stream=new Transform({transform(chunk,_encoding,callback){try{if(bytes+chunk.length>max||remaining()<chunk.length)throw Error('backup_capacity_exceeded');bytes+=chunk.length;hash.update(chunk);callback(null,chunk);}catch(e){callback(e);}}});
 stream.result=()=>({bytes,sha256:hash.digest('hex')});return stream;
}
async function encryptDump({dump,encrypt,output,capacity,remaining,deadlineMs=policy.backup.deadlineSeconds*1000}){
 const a=spawn(dump[0],dump.slice(1),{env:output.env,stdio:['ignore','pipe','ignore']}),b=spawn(encrypt[0],encrypt.slice(1),{env:output.env,stdio:['pipe','pipe','ignore']});
 const cap=limiter(capacity,{remaining});const sink=fs.createWriteStream(output.file,{flags:'wx',mode:0o600});
 const done=p=>new Promise((resolve,reject)=>{p.once('error',reject);p.once('close',code=>code===0?resolve():reject(Error('backup_child_failed')));});
 const timeout=setTimeout(()=>{a.kill('SIGKILL');b.kill('SIGKILL');sink.destroy(Error('backup_deadline'));},deadlineMs);
 const jobs=[done(a),done(b),pipeline(a.stdout,b.stdin),pipeline(b.stdout,cap,sink)];
 try{await Promise.all(jobs);return cap.result();}
 catch{a.kill('SIGKILL');b.kill('SIGKILL');sink.destroy();await Promise.allSettled(jobs);throw Error('backup_incomplete');}finally{clearTimeout(timeout);}
}
async function main(args){
 if(args.length!==2||args[0]!=='--apply'||args[1]!=='--confirm=BACKUP_MONITOR_BOUNDED')throw Error('confirmation');
 L.linux();G.attestation('la-plata-it-monitor-pilot-backup.service');
 for(const f of ['pg_service.conf','backup.pgpass','backup-recipient.pem'])L.adminFile(ADMIN+'/'+f);
 const profile=profiles.validateProfile(profiles.parseProfile(fs.readFileSync(ADMIN+'/pg_service.conf','utf8'),'lp_monitor_pilot_backup'),false);
 if(profile.host!=='127.0.0.1'||profile.port!=='5432')throw Error('exclusive_local_database_required');
 const env={PATH:'/usr/bin:/bin',LANG:'C.UTF-8',PGSERVICEFILE:ADMIN+'/pg_service.conf'};
 if(L.command('/usr/bin/psql',['-X','-At','--no-password','--dbname=service=lp_monitor_pilot_backup','-c',"SELECT current_database()||':'||current_user"],{env})!=='laplata_monitor_pilot:lp_monitor_pilot_backup')throw Error('backup_database_identity');
 if(!/\(PostgreSQL\) 16\./.test(L.command('/usr/lib/postgresql/16/bin/pg_dump',['--version'])))throw Error('pg_dump_version');
 S.securePath(BACKUPS,{directory:true,secret:true});
 const lock='/run/la-plata-it-monitor-pilot/backup.lock';const fd=fs.openSync(lock,'wx',0o600);fs.closeSync(fd);
 try{
  const snapshot=JSON.parse(fs.readFileSync('/run/la-plata-it-monitor-pilot/status.json')).snapshot;snapshot.backups=S.scan(BACKUPS);const disk=fs.statfsSync('/');snapshot.freeBytes=Number(disk.bavail)*Number(disk.bsize);const capacity=S.backupCapacity(snapshot);
  const file=path.join(BACKUPS,new Date().toISOString().replace(/[-:.]/g,'')+'-'+crypto.randomBytes(4).toString('hex')+'.dump.cms');
  const partial=file+'.partial';
  const remaining=()=>{const s=fs.statfsSync('/');return Number(s.bavail)*Number(s.bsize)-policy.storage.minimumFreeGiB*S.GiB;};
  const info=await encryptDump({dump:['/usr/lib/postgresql/16/bin/pg_dump','--no-password','--dbname=service=lp_monitor_pilot_backup','--format=custom','--no-owner','--no-acl'],encrypt:['/usr/bin/openssl','cms','-encrypt','-binary','-aes256','-outform','DER',ADMIN+'/backup-recipient.pem'],output:{file:partial,env},capacity,remaining});
  fs.renameSync(partial,file);fs.writeFileSync(file+'.json',JSON.stringify({at:new Date().toISOString(),database:'laplata_monitor_pilot',...info,encrypted:'CMS AES-256',keyEscrowRequired:true}),{mode:0o600,flag:'wx'});return {backupCreated:true,bytes:info.bytes,encrypted:true};
 }finally{fs.unlinkSync(lock);}
}
module.exports={limiter,encryptDump,main};if(require.main===module)main(process.argv.slice(2)).then(r=>console.log(JSON.stringify(r))).catch(()=>{console.error('Backup bloqueado/incompleto. Conservar parcial protegido y revisar espacio/custodia.');process.exitCode=1;});
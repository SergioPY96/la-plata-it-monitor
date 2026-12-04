// Synthetic boundary case only. Never production keys or database contents.
const fs=require('fs'),os=require('os'),crypto=require('crypto'),cp=require('child_process'),{once}=require('events');
if(os.hostname()!=='monitor-phase11-lab'||process.getuid()!==0)throw Error('isolated_lab_only');
const size=Math.floor(191.8*1024**2),dir='/var/lib/la-plata-it-monitor-pilot/cms-cap-lab',file=dir+'/synthetic.cms',admin='/etc/la-plata-it-monitor-pilot/admin';
async function generate(write){const c=crypto.createCipheriv('aes-256-ctr',Buffer.alloc(32),Buffer.alloc(16)),b=Buffer.alloc(65536);for(let n=0;n<size;n+=b.length)await write(c.update(b.subarray(0,Math.min(b.length,size-n))));await write(c.final());}
if(process.argv[2]==='--generate'){generate(async b=>{if(!process.stdout.write(b))await once(process.stdout,'drain');}).then(()=>process.stdout.end()).catch(()=>process.exit(1));}
else(async()=>{fs.mkdirSync(dir,{recursive:true,mode:0o700});if(process.argv[2]==='encrypt'){
 const B=require('/opt/la-plata-it-monitor-pilot/tools/production-6518/profile/bounded-backup.cjs');
 const info=await B.encryptDump({dump:[process.execPath,__filename,'--generate'],encrypt:['/usr/bin/openssl','cms','-encrypt','-stream','-binary','-aes256','-outform','DER',admin+'/backup-recipient.pem'],output:{file,env:{PATH:'/usr/bin:/bin'}},capacity:192*1024**2,remaining:()=>{const s=fs.statfsSync('/');return Number(s.bavail)*Number(s.bsize)-12*1024**3;},deadlineMs:300000});
 if(info.bytes<=191.9*1024**2||info.bytes>192*1024**2)throw Error('boundary_not_reached');fs.writeFileSync(dir+'/ENCODE.json',JSON.stringify({plaintextBytes:size,...info}),{mode:0o600});console.log(JSON.stringify(info));
 }else if(process.argv[2]==='decrypt'){
 const expected=crypto.createHash('sha256');await generate(async b=>expected.update(b));const decoded=crypto.createHash('sha256');let bytes=0;
 const child=cp.spawn('/usr/bin/openssl',['cms','-decrypt','-binary','-inform','DER','-in',file,'-recip',admin+'/backup-recipient.pem','-inkey',admin+'/backup-restore.key'],{stdio:['ignore','pipe','ignore']});const done=once(child,'close');for await(const b of child.stdout){bytes+=b.length;decoded.update(b);}const [status]=await done;if(status||bytes!==size||decoded.digest('hex')!==expected.digest('hex'))throw Error('boundary_content_mismatch');
 const result={plaintextBytes:size,decryptedContentMatches:true,plaintextDumpWritten:false,syntheticDataOnly:true,productionModified:false,ciphertextBytes:fs.statSync(file).size};fs.writeFileSync(dir+'/DECODE.json',JSON.stringify(result),{mode:0o600});console.log(JSON.stringify(result));
 }else throw Error('mode');})().catch(e=>{console.error(e.message);process.exitCode=1;});

// Reproduction only; never run against production or with production keys/data.
const fs=require('node:fs'),os=require('node:os'),crypto=require('node:crypto'),cp=require('node:child_process'),{once}=require('node:events');
if(os.hostname()!=='monitor-phase11-lab'||process.getuid()!==0)throw Error('isolated_lab_only');
const size=160*1024*1024,chunk=Buffer.alloc(65536);
async function generate(){const c=crypto.createCipheriv('aes-256-ctr',Buffer.alloc(32),Buffer.alloc(16));for(let n=0;n<size;n+=chunk.length)if(!process.stdout.write(c.update(chunk)))await once(process.stdout,'drain');process.stdout.end(c.final());}
if(process.argv[2]==='--generate'){generate().catch(()=>process.exit(1));}else{
 const kind=process.argv[2];if(!['buffered','stream'].includes(kind))throw Error('mode');const dir='/var/lib/la-plata-it-monitor-pilot/cms-memory-lab-split';fs.mkdirSync(dir,{recursive:true,mode:0o700});const file=dir+'/'+kind+'.cms';
 const B=require('/opt/la-plata-it-monitor-pilot/tools/production-6518/profile/bounded-backup.cjs');
 (async()=>{
  const info=await B.encryptDump({dump:[process.execPath,__filename,'--generate'],encrypt:['/usr/bin/openssl','cms','-encrypt',...kind==='stream'?['-stream']:[],'-binary','-aes256','-outform','DER','/etc/la-plata-it-monitor-pilot/admin/backup-recipient.pem'],output:{file,env:{PATH:'/usr/bin:/bin',LANG:'C.UTF-8'}},capacity:256*1024**2,remaining:()=>20*1024**3,deadlineMs:120000});
  const result={encrypted:true,mode:kind,plaintextBytes:size,...info,productionModified:false};fs.writeFileSync(dir+'/'+kind+'-encryption.json',JSON.stringify(result,null,2),{mode:0o600});console.log(JSON.stringify(result));
 })().catch(e=>{console.error(e.message);process.exitCode=1;});
}

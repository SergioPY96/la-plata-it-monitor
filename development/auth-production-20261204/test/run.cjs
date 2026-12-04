// Creates/stops only a disposable local PostgreSQL 18 fixture. No SSH or services.
const fs=require('fs'),path=require('path'),os=require('os'),cp=require('child_process'),net=require('net');const {Pool}=require('../../../node_modules/pg');
const root=path.resolve(__dirname,'../../..'),stage=path.dirname(__dirname),pg='C:/Program Files/PostgreSQL/18/bin',openssl='C:/Program Files/Git/mingw64/bin/openssl.exe';
for(const key of Object.keys(process.env))if(/^(PG|ISAPI|INVENTORY_ADMIN|LAPLATA|DVR|MONITOR_|LAP_MONITOR_|NODE_OPTIONS)/i.test(key))delete process.env[key];
const free=()=>new Promise((resolve,reject)=>{const s=net.createServer();s.once('error',reject);s.listen(0,'127.0.0.1',()=>{const p=s.address().port;s.close(()=>resolve(p));});});
async function main(){
 if(process.platform!=='win32'||!fs.existsSync(pg+'/initdb.exe'))throw Error('WINDOWS_DISPOSABLE_PG18_LAB_REQUIRED');
 const dir=fs.mkdtempSync(path.join(os.tmpdir(),'laplata-auth-production-')),data=path.join(dir,'pg'),port=await free();if(port===5432)throw Error('UNSAFE_PORT');
 const exec=(exe,args,{input,ignore=false}={})=>{const r=cp.spawnSync(exe,args,{input,encoding:'utf8',windowsHide:true,timeout:60000,...(ignore?{stdio:'ignore'}:{})});if(r.error||r.status!==0)throw Error(path.basename(exe)+'_LAB_FAILED');return r.stdout||'';};
 let started=false,pool;const receipt={productionContact:false,productionModified:false,windowsProductionClientChanged:false,clusterStopped:false,privateLabKeysRemoved:false};
 try{
  const sid=exec('powershell.exe',['-NoProfile','-Command','[Security.Principal.WindowsIdentity]::GetCurrent().User.Value']).trim();if(!/^S-1-[\d-]+$/.test(sid))throw Error('WINDOWS_IDENTITY');exec('icacls.exe',[dir,'/inheritance:r','/grant:r','*'+sid+':(OI)(CI)F','*S-1-5-18:(OI)(CI)F']);
  exec(pg+'/initdb.exe',['-D',data,'-U','auth_lab','--auth=trust','--encoding=UTF8','--no-locale']);
  exec(pg+'/pg_ctl.exe',['-D',data,'-l',path.join(dir,'pg.log'),'-o',`-h 127.0.0.1 -p ${port} -c max_connections=12 -c shared_buffers=16MB`,'-w','start'],{ignore:true});started=true;
  pool=new Pool({host:'127.0.0.1',port,user:'auth_lab',database:'postgres',max:1,connectionTimeoutMillis:2000});const identity=(await pool.query("SELECT current_setting('data_directory') dir,current_setting('server_version') version")).rows[0];if(path.resolve(identity.dir).toLowerCase()!==path.resolve(data).toLowerCase())throw Error('WRONG_CLUSTER');await pool.query('CREATE DATABASE laplata_auth_candidate');await pool.end();pool=null;
  for(const name of ['recipient','other','tls'])exec(openssl,['req','-x509','-newkey','rsa:2048','-nodes','-days','1','-subj','/CN=AuthCandidateLabOnly','-addext','subjectAltName=IP:127.0.0.1','-keyout',path.join(dir,name+'.key'),'-out',path.join(dir,name+'.pem')]);
  fs.copyFileSync(path.join(dir,'tls.key'),path.join(dir,'tls-key.pem'));fs.copyFileSync(path.join(dir,'tls.pem'),path.join(dir,'tls-cert.pem'));
  const tests=cp.spawnSync(process.execPath,['--test',path.join(__dirname,'validation.test.mjs')],{cwd:root,encoding:'utf8',windowsHide:true,timeout:180000,env:{...process.env,AUTH_CANDIDATE_DIR:dir,AUTH_CANDIDATE_PORT:String(port)}});
  fs.writeFileSync(path.join(stage,'LAB.log'),(tests.stdout||'')+(tests.stderr||''));const count=k=>Number(new RegExp('^# '+k+' (\\d+)$','m').exec(tests.stdout||'')?.[1]);Object.assign(receipt,{node:process.version,postgresql:identity.version,port,temporaryDirectory:dir,status:tests.status,passed:count('pass'),failed:count('fail'),skipped:count('skipped')});if(tests.status!==0)process.exitCode=1;
 }finally{
  if(pool)await pool.end();if(started){exec(pg+'/pg_ctl.exe',['-D',data,'-w','-m','fast','stop'],{ignore:true});receipt.clusterStopped=true;}
  // Explicit files in the verified disposable directory; no recursive deletion.
  if(path.dirname(fs.realpathSync(dir))!==path.resolve(os.tmpdir())||!path.basename(dir).startsWith('laplata-auth-production-'))throw Error('CLEANUP_SCOPE');
  for(const name of ['recipient.key','other.key','tls.key','tls-key.pem']){const file=path.join(dir,name);if(fs.existsSync(file)){if(!fs.lstatSync(file).isFile()||fs.lstatSync(file).isSymbolicLink())throw Error('CLEANUP_FILE');fs.unlinkSync(file);}}
  receipt.privateLabKeysRemoved=true;fs.writeFileSync(path.join(stage,'LAB-RESULT.json'),JSON.stringify(receipt,null,2)+'\n');console.log(JSON.stringify(receipt));
 }
}
main().catch(e=>{console.error(e.message);process.exitCode=1;});

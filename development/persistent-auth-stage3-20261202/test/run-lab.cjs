// Own disposable loopback PostgreSQL cluster; refuses the installed/prod database.
const fs=require('node:fs'),path=require('node:path'),os=require('node:os'),cp=require('node:child_process'),net=require('node:net'),crypto=require('node:crypto');
const {Pool}=require('../../../node_modules/pg');
const root=path.resolve(__dirname,'../../..'),stage=path.dirname(__dirname),bins='C:/Program Files/PostgreSQL/18/bin',openssl='C:/Program Files/Git/mingw64/bin/openssl.exe';
async function freePort(){return new Promise((resolve,reject)=>{const s=net.createServer();s.on('error',reject);s.listen(0,'127.0.0.1',()=>{const port=s.address().port;s.close(()=>resolve(port));});});}
async function main(){
 if(process.platform!=='win32'||!fs.existsSync(bins+'/initdb.exe'))throw Error('ISOLATED_WINDOWS_LAB_REQUIRED');
 const dir=fs.mkdtempSync(path.join(os.tmpdir(),'laplata-persistent-auth-')),data=path.join(dir,'pg'),port=await freePort();
 const exec=(exe,args,timeout=45000)=>{const r=cp.spawnSync(exe,args,{encoding:'utf8',windowsHide:true,timeout});if(r.status!==0)throw Error(path.basename(exe)+' failed: '+r.stderr);return r.stdout;};
 let started=false,pool;
 try{
  exec(bins+'/initdb.exe',['-D',data,'-U','auth_lab','--auth=trust','--encoding=UTF8','--no-locale']);
  exec(bins+'/pg_ctl.exe',['-D',data,'-l',path.join(dir,'pg.log'),'-o',`-h 127.0.0.1 -p ${port} -c max_connections=12 -c shared_buffers=16MB`,'-w','start']);started=true;
  pool=new Pool({host:'127.0.0.1',port,user:'auth_lab',database:'postgres',max:1});
  const identity=(await pool.query("SELECT current_setting('data_directory') dir,current_setting('server_version') version")).rows[0];if(path.resolve(identity.dir).toLowerCase()!==path.resolve(data).toLowerCase())throw Error('WRONG_CLUSTER');
  await pool.query('CREATE DATABASE laplata_auth_lab');await pool.end();pool=null;
  exec(openssl,['req','-x509','-newkey','rsa:2048','-nodes','-days','1','-subj','/CN=LaPlataPersistentAuthLab','-addext','subjectAltName=IP:127.0.0.1','-keyout',path.join(dir,'tls-key.pem'),'-out',path.join(dir,'tls-cert.pem')]);
  const nativeExe=path.join(process.env.LOCALAPPDATA,'LaPlataMonitorLabs/persistent-auth-20261202-target/debug/laplata-persistent-auth-vault-lab.exe');if(!fs.existsSync(nativeExe))throw Error('BUILD_NATIVE_VAULT_FIRST');
  const core=process.env.AUTH_LAB_CORE==='1';
  const tests=cp.spawnSync(process.execPath,['--test',core?path.join(root,'development/persistent-auth-20261202/test/integration.test.js'):path.join(stage,'test/standalone.test.cjs')],{cwd:root,encoding:'utf8',windowsHide:true,timeout:240000,env:{...Object.fromEntries(Object.entries(process.env).filter(([k])=>! /^(PG|ISAPI|INVENTORY_ADMIN|LAPLATA|DVR|NODE_OPTIONS)/i.test(k))),AUTH_LAB_TAURI:'0',AUTH_LAB_FULL:'1',AUTH_LAB_PORT:String(port),AUTH_LAB_DIR:dir,AUTH_LAB_WRAP_KEY:crypto.randomBytes(32).toString('hex'),AUTH_LAB_VAULT_EXE:nativeExe}});
  fs.writeFileSync(path.join(stage,core?'AUTH-CORE.log':'TESTS.log'),tests.stdout+(tests.stderr||''));
  const count=name=>Number(new RegExp('^# '+name+' (\\d+)$','m').exec(tests.stdout||'')?.[1]);
  const receipt={at:new Date().toISOString(),node:process.version,postgresql:identity.version,temporaryDirectory:dir,port,passed:count('pass'),failed:count('fail'),skipped:count('skipped'),status:tests.status,productionContact:false,productionChanged:false,clusterStopped:false};
  exec(bins+'/pg_ctl.exe',['-D',data,'-w','-m','fast','stop']);started=false;receipt.clusterStopped=true;fs.writeFileSync(path.join(stage,core?'AUTH-CORE.json':'RESULTADO.json'),JSON.stringify(receipt,null,2)+'\n');console.log(JSON.stringify(receipt,null,2));if(tests.status!==0)process.exitCode=1;
 }finally{if(pool)await pool.end();if(started)exec(bins+'/pg_ctl.exe',['-D',data,'-w','-m','fast','stop']);}
}
main().catch(e=>{console.error(e.message);process.exitCode=1;});

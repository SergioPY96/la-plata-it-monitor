// Usual desktop:dev: persistent local fixture, no operational server access.
const fs=require('node:fs'),path=require('node:path'),os=require('node:os'),crypto=require('node:crypto'),net=require('node:net'),https=require('node:https'),cp=require('node:child_process');
const root=path.resolve(__dirname,'../..'),home=path.join(process.env.LOCALAPPDATA||'','LaPlataMonitorLabs/auth-dev'),pg='C:/Program Files/PostgreSQL/18/bin',openssl='C:/Program Files/Git/mingw64/bin/openssl.exe';
const {Pool}=require('../../node_modules/pg'),fixture=require('./auth-lab/fixture.cjs');
// Never let the fixture consume a developer/operational backend environment.
for(const key of Object.keys(process.env))if(/^(PG|ISAPI|INVENTORY_ADMIN|LAPLATA|DVR|MONITOR_|LAP_MONITOR_)/i.test(key))delete process.env[key];
const hash=f=>crypto.createHash('sha256').update(fs.readFileSync(f)).digest('hex');
const exec=(file,args,input,timeout=60000)=>{const backgroundPg=file.endsWith('/pg_ctl.exe')&&args.includes('start');const r=cp.spawnSync(file,args,{input,encoding:'utf8',windowsHide:true,timeout,...(backgroundPg?{stdio:'ignore'}:{})});if(r.error||r.status!==0)throw Error(path.basename(file)+' failed (laboratory operation)');return r.stdout||'';};
const freePort=()=>new Promise((resolve,reject)=>{const s=net.createServer();s.once('error',reject);s.listen(0,'127.0.0.1',()=>{const p=s.address().port;s.close(()=>resolve(p));});});
const protect=(mode,value)=>exec('powershell.exe',['-NoProfile','-File',path.join(__dirname,'auth-lab/protect.ps1'),'-Mode',mode],value);
async function main(){
 const startedAt=Date.now();
 if(process.platform!=='win32'||!process.env.LOCALAPPDATA||!fs.existsSync(pg+'/initdb.exe'))throw Error('Windows and isolated PostgreSQL18 binaries required');
 if(process.argv.slice(2).some(x=>x!=='--prepare-only'&&x!=='--fresh'))throw Error('Use desktop:dev without override arguments');
 // Refuse fallback to another port/origin, profile or existing application.
 const probe=net.createServer();await new Promise((resolve,reject)=>{probe.once('error',()=>reject(Error('El puerto 1430 está ocupado; cierre la otra ejecución Dev.')));probe.listen(1430,'127.0.0.1',()=>probe.close(resolve));});
 fs.mkdirSync(home,{recursive:true});const lock=path.join(home,'launcher.lock');if(fs.existsSync(lock)){const pid=Number(fs.readFileSync(lock,'utf8'));try{process.kill(pid,0);throw Error('Another auth Dev launcher is active');}catch(e){if(e.code!=='ESRCH')throw e;}fs.unlinkSync(lock);}fs.writeFileSync(lock,String(process.pid),{flag:'wx'});
 let ownerPool,pool,controlPool,api,child,started=false,cfg,cleaning=false,fixtureClose;
 async function cleanup(){if(cleaning)return;cleaning=true;if(api)await new Promise(r=>api.close(r));if(fixtureClose)await fixtureClose();if(pool)await pool.end();if(controlPool)await controlPool.end();if(ownerPool)await ownerPool.end();if(started){exec(pg+'/pg_ctl.exe',['-D',path.join(cfg.dir,'pg'),'-w','-m','fast','stop']);started=false;}if(fs.existsSync(lock)&&fs.readFileSync(lock,'utf8')===String(process.pid))fs.unlinkSync(lock);}
 try{
  const pointer=path.join(home,'fixture.json');if(fs.existsSync(pointer)&&!process.argv.includes('--fresh'))cfg=JSON.parse(fs.readFileSync(pointer));
  else{const dir=fs.mkdtempSync(path.join(os.tmpdir(),'laplata-persistent-auth-dev-'));cfg={version:1,dir,pgPort:await freePort(),apiPort:await freePort(),clientId:crypto.randomUUID(),profile:'lab-'+crypto.randomUUID()};
   // Protect the lab keys and private files to this Windows user and SYSTEM.
   const sid=exec('powershell.exe',['-NoProfile','-Command','[Security.Principal.WindowsIdentity]::GetCurrent().User.Value']).trim();if(!/^S-1-[\d-]+$/.test(sid))throw Error('WINDOWS_IDENTITY_REQUIRED');exec('icacls.exe',[dir,'/inheritance:r','/grant:r','*'+sid+':(OI)(CI)F','*S-1-5-18:(OI)(CI)F']);
   const keys={wrapKey:crypto.randomBytes(32).toString('hex'),deviceKey:crypto.randomBytes(32).toString('hex')};fs.writeFileSync(path.join(dir,'fixture-keys.dpapi'),protect('Protect',JSON.stringify(keys)));
   exec(pg+'/initdb.exe',['-D',path.join(dir,'pg'),'-U','auth_lab','--auth=trust','--encoding=UTF8','--no-locale']);
   exec(openssl,['req','-x509','-newkey','rsa:2048','-nodes','-days','365','-subj','/CN=LaPlataAuthDevLocal','-addext','subjectAltName=IP:127.0.0.1','-keyout',path.join(dir,'tls-key.pem'),'-out',path.join(dir,'tls-cert.pem')]);
   fs.writeFileSync(pointer,JSON.stringify(cfg,null,2));
  }
  if(cfg.version!==1||path.dirname(fs.realpathSync(cfg.dir)).toLowerCase()!==path.resolve(os.tmpdir()).toLowerCase()||!path.basename(cfg.dir).startsWith('laplata-persistent-auth-dev-')||![cfg.pgPort,cfg.apiPort].every(p=>Number.isInteger(p)&&p>1024&&p!==5432)||!/^lab-[a-f0-9-]{36}$/.test(cfg.profile))throw Error('INVALID_LAB_POINTER');
  const data=path.join(cfg.dir,'pg'),status=cp.spawnSync(pg+'/pg_ctl.exe',['-D',data,'status'],{windowsHide:true,encoding:'utf8'});if(status.status!==0)exec(pg+'/pg_ctl.exe',['-D',data,'-l',path.join(cfg.dir,'pg.log'),'-o',`-h 127.0.0.1 -p ${cfg.pgPort} -c max_connections=12 -c shared_buffers=16MB`,'-w','start']);started=true;
  ownerPool=new Pool({host:'127.0.0.1',port:cfg.pgPort,user:'auth_lab',database:'postgres',max:1});ownerPool.on('error',()=>{});const identity=(await ownerPool.query("SELECT current_setting('data_directory') dir")).rows[0];if(path.resolve(identity.dir).toLowerCase()!==path.resolve(data).toLowerCase())throw Error('WRONG_CLUSTER');
  const exists=(await ownerPool.query("SELECT 1 FROM pg_database WHERE datname='laplata_auth_modules'")).rowCount;if(!exists)await ownerPool.query('CREATE DATABASE laplata_auth_modules');await ownerPool.end();ownerPool=new Pool({host:'127.0.0.1',port:cfg.pgPort,user:'auth_lab',database:'laplata_auth_modules',max:1});ownerPool.on('error',()=>{});if(!exists)await fixture.initialize(ownerPool);
  pool=new Pool({host:'127.0.0.1',port:cfg.pgPort,user:'authfull_runtime',database:'laplata_auth_modules',max:2,connectionTimeoutMillis:2000});pool.on('error',()=>{});
  controlPool=new Pool({host:'127.0.0.1',port:cfg.pgPort,user:'authfull_controller',database:'laplata_auth_modules',max:1});controlPool.on('error',()=>{});
  const keys=JSON.parse(protect('Unprotect',fs.readFileSync(path.join(cfg.dir,'fixture-keys.dpapi'),'utf8'))),server='https://127.0.0.1:'+cfg.apiPort;const prepared=await fixture.backend({pool,ownerPool,controlPool,dir:cfg.dir,server,keys}),app=prepared.app;fixtureClose=prepared.close;
  api=https.createServer({key:fs.readFileSync(path.join(cfg.dir,'tls-key.pem')),cert:fs.readFileSync(path.join(cfg.dir,'tls-cert.pem'))},app);await new Promise((resolve,reject)=>{api.once('error',reject);api.listen(cfg.apiPort,'127.0.0.1',resolve);});
  const vaultExe=path.join(process.env.LOCALAPPDATA,'LaPlataMonitorLabs/persistent-auth-20261202-target/debug/laplata-persistent-auth-vault-lab.exe');if(!fs.existsSync(vaultExe))throw Error('Build isolated DPAPI vault first (see operation guide)');
  const runtimeFile=path.join(cfg.dir,'client-runtime.json');fs.writeFileSync(runtimeFile,JSON.stringify({server,profile:cfg.profile,clientId:cfg.clientId,caFile:path.join(cfg.dir,'tls-cert.pem'),caSha256:hash(path.join(cfg.dir,'tls-cert.pem')),vaultExe,vaultSha256:hash(vaultExe)}));
  console.log('DESARROLLO AISLADO · Datos simulados · '+server+' · sin workers ni acceso a DVR');console.log('Servicios locales listos en '+(Date.now()-startedAt)+' ms; compilación Tauri por separado.');console.log('Credenciales iniciales FICTICIAS (si no las cambiaste): '+fixture.DEMO.username+' / '+fixture.DEMO.password);console.log('Recuperación FICTICIA (un uso): '+fixture.DEMO.recoveryCode);
  if(process.argv.includes('--prepare-only')){console.log('Fixture verified; no Tauri process started');await cleanup();return;}
  const env=Object.fromEntries(Object.entries(process.env).filter(([k])=>!/^(PG|ISAPI|INVENTORY_ADMIN|LAPLATA|DVR|TAURI_CONFIG|TAURI_DEV_|NODE_OPTIONS|AUTH_LAB_)/i.test(k)));
  Object.assign(env,{TAURI_CLI_HOST:'127.0.0.1',TAURI_CLI_PORT:'1430',AUTH_LAB_NODE:process.execPath,AUTH_LAB_HOST:path.join(__dirname,'auth-lab/host.cjs'),AUTH_LAB_RUNTIME:runtimeFile,CARGO_NET_OFFLINE:'true'});
  child=cp.spawn(process.execPath,[require.resolve('../node_modules/@tauri-apps/cli/tauri.js'),'dev','--port','1430','--config',path.join(root,'desktop/src-tauri/tauri.auth-dev.json'),'--features','auth-lab'],{cwd:path.join(root,'desktop'),env,stdio:'inherit'});
  child.once('exit',code=>void cleanup().then(()=>{process.exitCode=code??1;}));child.once('error',e=>void cleanup().then(()=>{console.error(e.message);process.exitCode=1;}));
  for(const signal of ['SIGINT','SIGTERM'])process.once(signal,()=>{child?.kill();void cleanup().then(()=>process.exit(0));});
 }catch(e){await cleanup();throw e;}
}
main().catch(e=>{console.error('Auth Dev: '+e.message);process.exitCode=1;});

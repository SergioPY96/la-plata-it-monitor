// Ensayo sin servicios: solo clúster/processos propios y archivos bajo /tmp.
const fs=require('node:fs'),path=require('node:path'),os=require('node:os'),net=require('node:net'),crypto=require('node:crypto');
const {spawn,spawnSync}=require('node:child_process'),{createRequire}=require('node:module');
const {once}=require('node:events');
const SOURCE_ZIP='0131DD12B87710F125373EFFADE12858566874C3A7E4CFF5B1DD54053FEDEE64';
const SOURCE_MANIFEST='D2C3E19A85580C1D195B83C699464856DF4727BC0318CCF7DAC55CBC75A072D8';
const PG='/usr/lib/postgresql/16/bin',BASE='/tmp';
const hash=data=>crypto.createHash('sha256').update(data).digest('hex');
const sleep=ms=>new Promise(r=>setTimeout(r,ms));
function fail(message='Ensayo detenido por seguridad'){throw Error(message);}
function walk(root){const out=[];for(const e of fs.readdirSync(root,{withFileTypes:true})){const f=path.join(root,e.name);if(e.isSymbolicLink())fail();if(e.isDirectory())out.push(...walk(f));else if(e.isFile())out.push(f);else fail();}return out;}
function verifyPackage(root){
 root=fs.realpathSync(root);const m=JSON.parse(fs.readFileSync(root+'/native-manifest.json'));
 if(m.stage!=='6.5.6'||m.sourceZipSha256!==SOURCE_ZIP||m.sourceManifestSha256!==SOURCE_MANIFEST||!Array.isArray(m.files)||m.files.length>5000)fail();
 const seen=new Set();for(const item of m.files){if(!/^(bundle|native|tests)\/[A-Za-z0-9_@.+/=-]+$/.test(item.file)||item.file.split('/').some(p=>p==='..'||p==='.'||p==='')||seen.has(item.file))fail();seen.add(item.file);const f=path.join(root,...item.file.split('/'));if(fs.realpathSync(f)!==f||hash(fs.readFileSync(f))!==item.sha256)fail();}
 const actual=walk(root).map(f=>path.relative(root,f).split(path.sep).join('/')).filter(f=>f!=='native-manifest.json');if(actual.length!==seen.size||actual.some(f=>!seen.has(f)))fail();
 if(hash(fs.readFileSync(root+'/bundle/manifest.json')).toUpperCase()!==SOURCE_MANIFEST)fail();return root;
}
function cleanEnv(extra={}){return {PATH:PG+':/usr/bin:/bin',LANG:'C.UTF-8',TZ:'UTC',HOME:'/nonexistent',...extra};}
function independentHost(addresses,existingSupport,existingMonitor){if(addresses.some(a=>a==='10.0.111.140'||a==='::ffff:10.0.111.140')||existingSupport||existingMonitor)fail('Host candidato o instalación existente: prohibido');}
function nativeHost(){
 if(process.platform!=='linux'||typeof process.getuid!=='function'||process.getuid()===0)fail('Requiere usuario sin root en Ubuntu independiente');
 const osRelease=fs.readFileSync('/etc/os-release','utf8');if(os.arch()!=='x64'||fs.realpathSync('/usr/bin/node')!==fs.realpathSync(process.execPath)||!/^ID=ubuntu$/m.test(osRelease)||!/^VERSION_ID="24\.04"$/m.test(osRelease)||!/^v24\./.test(process.version))fail('Requiere Ubuntu 24.04 y Node 24');
 independentHost(Object.values(os.networkInterfaces()).flat().filter(Boolean).map(a=>a.address),fs.existsSync('/etc/systemd/system/lp-soporte-backend.service'),fs.existsSync('/opt/la-plata-it-monitor/deployment.json'));
 for(const file of ['initdb','pg_ctl','postgres','pg_dump','pg_restore'])if(!fs.statSync(PG+'/'+file).isFile())fail('Faltan binarios PostgreSQL16 aprobados');
 if(!/\(PostgreSQL\) 16\./.test(version(PG+'/postgres',['--version'])))fail();
 for(const file of ['/usr/bin/openssl','/usr/bin/systemd-analyze','/usr/sbin/nginx'])if(!fs.statSync(file).isFile())fail('Falta prerrequisito aprobado de laboratorio');
 if(os.totalmem()<1.5*1024**3||Number(fs.statfsSync(BASE).bavail)*Number(fs.statfsSync(BASE).bsize)<2*1024**3)fail('Memoria o espacio insuficientes para el ensayo');
}
function command(exe,args,{cwd=BASE,env=cleanEnv(),timeout=60000,log}={}){
 let fd;if(log)fd=fs.openSync(log,'a',0o600);
 try{const r=spawnSync(exe,args,{cwd,env,timeout,stdio:fd===undefined?'ignore':['ignore',fd,fd]});if(r.error||r.status!==0)fail('Falló una fase; revisar el log privado de laboratorio');return '';}
 finally{if(fd!==undefined)fs.closeSync(fd);}
}
// Solo versiones/salida pública; jamás ejecutar con secretos en los argumentos.
function version(exe,args){const r=spawnSync(exe,args,{env:cleanEnv(),encoding:'utf8',timeout:5000});if(r.error||r.status!==0)fail();return r.stdout.trim();}
function readState(root){
 const absolute=path.resolve(root);if(fs.realpathSync(absolute)!==absolute||path.dirname(absolute)!==BASE||!/^laplata-replacement-514-[A-Za-z0-9]{6}$/.test(path.basename(absolute)))fail();
 const stat=fs.statSync(absolute);if(stat.uid!==process.getuid()||(stat.mode&0o077))fail();
 const s=JSON.parse(fs.readFileSync(absolute+'/lab-656.json'));if(s.stage!=='6.5.6'||s.root!==absolute||s.uid!==process.getuid()||!/^laplata_it_monitor_test_514_[a-f0-9]{12}$/.test(s.database)||!Number.isInteger(s.port)||s.port<49152||s.port>65535)fail();return s;
}
function ownPostgres(s){
 readState(s.root);const file=s.root+'/pgdata/postmaster.pid';if(!fs.existsSync(file))return false;
 const fields=fs.readFileSync(file,'utf8').split('\n'),pid=Number(fields[0]);if(fields[1]!==s.root+'/pgdata'||Number(fields[3])!==s.port||!Number.isInteger(pid)||pid<2)fail();
 const args=fs.readFileSync('/proc/'+pid+'/cmdline','utf8').split('\0');if(!args.includes(s.root+'/pgdata')||fs.realpathSync('/proc/'+pid+'/exe')!==fs.realpathSync(PG+'/postgres')||fs.statSync('/proc/'+pid).uid!==s.uid)fail();return pid;
}
function pgStart(s){readState(s.root);command(PG+'/pg_ctl',['start','-D',s.root+'/pgdata','-l',s.root+'/logs/postgres.log','-w','-t','30']);if(!ownPostgres(s))fail();}
function pgStop(s){if(ownPostgres(s)){command(PG+'/pg_ctl',['stop','-D',s.root+'/pgdata','-m','fast','-w','-t','30']);if(fs.existsSync(s.root+'/pgdata/postmaster.pid'))fail();}}
async function freePort(){for(let i=0;i<40;i++){const port=await new Promise((resolve,reject)=>{const server=net.createServer();server.once('error',reject);server.listen(0,'127.0.0.1',()=>{const p=server.address().port;server.close(e=>e?reject(e):resolve(p));});});if(port>=49152)return port;}fail();}
function save(file,value){fs.writeFileSync(file,JSON.stringify(value),{mode:0o600,flag:'wx'});}
function safeCleanup(root){const s=readState(root);if(fs.existsSync(root+'/pgdata/postmaster.pid')||fs.existsSync(root+'/backend.pid'))fail('Primero confirmar parada de procesos propios');walk(root);fs.rmSync(root,{recursive:true,force:false});return {cleaned:true};}
async function run(pkg){
 nativeHost();process.umask(0o077);const root=fs.mkdtempSync(BASE+'/laplata-replacement-514-');fs.chmodSync(root,0o700);
 const s={stage:'6.5.6',root,uid:process.getuid(),database:'laplata_it_monitor_test_514_'+crypto.randomBytes(6).toString('hex'),port:await freePort()};save(root+'/lab-656.json',s);
 let pool,child,started=false,passed=false;const report={stage:'6.5.6',nativeExecuted:true,architecture:os.arch(),cpuLogical:os.cpus().length,ramTotalMiB:Math.round(os.totalmem()/1024**2),node:process.version,postgres:version(PG+'/postgres',['--version']),servicesInstalled:false,applicationDataQueriesOnExistingServers:0,dvrNetworkRequests:0};
 const project=root+'/project',password=crypto.randomBytes(32).toString('hex'),runtimePassword=crypto.randomBytes(32).toString('hex'),token=crypto.randomBytes(32).toString('base64url');
 try{
  for(const name of ['private','logs','socket'])fs.mkdirSync(root+'/'+name,{mode:0o700});
  fs.cpSync(pkg+'/bundle/release',project,{recursive:true});fs.cpSync(pkg+'/tests',project,{recursive:true});fs.mkdirSync(project+'/deployment',{recursive:true});fs.cpSync(pkg+'/bundle/linux',project+'/deployment/linux',{recursive:true});fs.copyFileSync(pkg+'/native/guard.cjs',root+'/guard.cjs');
  if(fs.existsSync(project+'/.env'))fail();
  const guardEnv={LAPLATA_LAB_GUARD:'1',LAPLATA_LAB_ROOT:root,NODE_OPTIONS:'--require='+root+'/guard.cjs'};
  const {install}=require(root+'/guard.cjs');install(root);
  fs.writeFileSync(root+'/init-password',password,{mode:0o600,flag:'wx'});
  try{command(PG+'/initdb',['-D',root+'/pgdata','-U','lab656_admin','--pwfile='+root+'/init-password','--auth-local=scram-sha-256','--auth-host=scram-sha-256','--encoding=UTF8','--no-locale'],{log:root+'/logs/setup.log'});}finally{fs.unlinkSync(root+'/init-password');}
  fs.appendFileSync(root+'/pgdata/postgresql.conf',"\nlisten_addresses='127.0.0.1'\nport="+s.port+"\nunix_socket_directories='"+root+"/socket'\nmax_connections=40\nshared_buffers='32MB'\nwork_mem='4MB'\nmaintenance_work_mem='32MB'\ntimezone='UTC'\nlog_statement='none'\nlog_min_error_statement='panic'\n");
  fs.writeFileSync(root+'/pgdata/pg_hba.conf','local all all scram-sha-256\nhost all all 127.0.0.1/32 scram-sha-256\n',{mode:0o600});
  pgStart(s);started=true;
  const {Pool}=createRequire(project+'/package.json')('pg');const connection={host:'127.0.0.1',port:s.port,user:'lab656_admin',password,ssl:false,connectionTimeoutMillis:5000};
  pool=new Pool({...connection,database:'postgres',max:1});const actual=(await pool.query("SELECT current_setting('data_directory') dir, system_identifier::text id FROM pg_control_system()")).rows[0];if(actual.dir!==root+'/pgdata')fail();report.clusterIdentityVerified=true;
  await pool.query('CREATE DATABASE '+s.database);await pool.end();pool=new Pool({...connection,database:s.database,max:2});
  const dbEnv=cleanEnv({...guardEnv,PGHOST:'127.0.0.1',PGPORT:String(s.port),PGDATABASE:s.database,PGUSER:'lab656_admin',PGPASSWORD:password,PGSSL:'false',NODE_ENV:'test',TEST_POSTGRES:'1',TEST_INVENTORY_POSTGRES:'1',TEST_DIAGNOSTICS_POSTGRES:'1',TEST_REPLACEMENT_E2E:'1',REPLACEMENT_TEST_DATABASE:s.database,TEST_POSTGRES_BIN:PG,TEST_OPENSSL_BIN:'/usr/bin/openssl',ISAPI_ALLOWED_TARGETS:'[]',ISAPI_DISCOVERY_TARGETS:'[]'});
  command(process.execPath,['backend/scripts/migrate.js'],{cwd:project,env:dbEnv,log:root+'/logs/migrations.log'});
  command('/usr/bin/openssl',['req','-x509','-newkey','rsa:2048','-nodes','-days','2','-subj','/CN=localhost','-addext','subjectAltName=DNS:localhost,DNS:monitor-backend.internal,IP:127.0.0.1','-keyout',root+'/private/server-key.pem','-out',root+'/private/server-cert.pem'],{log:root+'/logs/tls-setup.log'});
  fs.mkdirSync(project+'/backend/test/fixtures',{recursive:true});for(const [a,b] of [['server-key.pem','service-test-key.pem'],['server-cert.pem','service-test-cert.pem']])fs.copyFileSync(root+'/private/'+a,project+'/backend/test/fixtures/'+b);
  command(process.execPath,['--test','--test-concurrency=1','backend/test/windows-service.integration.test.js','backend/test/linux-deployment.integration.test.js','backend/test/monitoring-persistence.integration.test.js'],{cwd:project,env:dbEnv,timeout:420000,log:root+'/logs/native-tests.tap'});report.nativeIntegrationSuitePassed=true;
  fs.mkdirSync(root+'/nginx',{mode:0o700});for(const part of ['body','proxy','fastcgi','uwsgi','scgi'])fs.mkdirSync(root+'/nginx/'+part,{mode:0o700});let nginx=fs.readFileSync(pkg+'/bundle/linux/templates/nginx.conf.template','utf8');
  nginx=nginx.replaceAll('MONITOR_FQDN','lab-monitor.invalid').replaceAll('FRONTEND_CERT',root+'/private/server-cert.pem').replaceAll('FRONTEND_KEY',root+'/private/server-key.pem').replaceAll('/etc/nginx/la-plata-it-monitor/backend-ca.pem',root+'/private/server-cert.pem').replaceAll('/var/log/la-plata-it-monitor/nginx/error.log',root+'/nginx/error.log');
  nginx=nginx.replace(/listen 80;/g,'listen 58080;').replace(/listen \[::\]:80;/g,'listen [::]:58080;').replace(/listen 443 ssl;/g,'listen 58443 ssl;').replace(/listen \[::\]:443 ssl;/g,'listen [::]:58443 ssl;');
  fs.writeFileSync(root+'/nginx/nginx.conf','pid '+root+'/nginx/nginx.pid;\nerror_log '+root+'/nginx/error.log;\nevents {}\nhttp {\nclient_body_temp_path '+root+'/nginx/body;\nproxy_temp_path '+root+'/nginx/proxy;\nfastcgi_temp_path '+root+'/nginx/fastcgi;\nuwsgi_temp_path '+root+'/nginx/uwsgi;\nscgi_temp_path '+root+'/nginx/scgi;\n'+nginx+'\n}\n',{mode:0o600});
  command('/usr/sbin/nginx',['-t','-e',root+'/nginx/error.log','-p',root+'/nginx/','-c',root+'/nginx/nginx.conf'],{log:root+'/logs/nginx-verify.log'});report.nginxIsolatedSyntaxPassed=true;
  command('/usr/bin/systemd-analyze',['--generators=no','--man=no','verify',pkg+'/bundle/linux/la-plata-it-monitor.service'],{log:root+'/logs/systemd-verify.log'});report.unitSyntaxPassed=true;
  await pool.query("CREATE ROLE lab656_runtime LOGIN NOSUPERUSER NOCREATEDB NOCREATEROLE NOREPLICATION PASSWORD '"+runtimePassword+"'");await pool.query('GRANT USAGE ON SCHEMA public TO lab656_runtime');
  const tables=(await pool.query("SELECT tablename FROM pg_tables WHERE schemaname='public' AND tablename<>'schema_migrations'")).rows;for(const row of tables){if(!/^[a-z_]+$/.test(row.tablename))fail();await pool.query('GRANT SELECT,INSERT,UPDATE ON public.'+row.tablename+' TO lab656_runtime');}await pool.query('GRANT USAGE,SELECT ON ALL SEQUENCES IN SCHEMA public TO lab656_runtime');
  fs.writeFileSync(root+'/private/aes.key',crypto.randomBytes(32),{mode:0o600});const port=await freePort();
  const values={NODE_ENV:'production',HOST:'127.0.0.1',PORT:port,PGHOST:'127.0.0.1',PGPORT:s.port,PGDATABASE:s.database,PGUSER:'lab656_runtime',PGPASSWORD:runtimePassword,PGSSL:'false',CORS_ALLOWED_ORIGINS:'https://tauri.localhost',TLS_CERT_FILE:root+'/private/server-cert.pem',TLS_KEY_FILE:root+'/private/server-key.pem',INVENTORY_ADMIN_TOKEN_SHA256:hash(token),ISAPI_CREDENTIAL_KEY_FILE:root+'/private/aes.key',ISAPI_ALLOWED_TARGETS:'[]',ISAPI_DISCOVERY_TARGETS:'[]'};
  fs.writeFileSync(root+'/private/backend.env',Object.entries(values).map(([k,v])=>k+'='+v).join('\n'),{mode:0o600});save(root+'/private/service.json',{environmentFile:root+'/private/backend.env'});
  const L=require(pkg+'/bundle/linux/lib.cjs'),ca=fs.readFileSync(root+'/private/server-cert.pem');
  const probe=()=>L.probe({port,token,ca,serverName:'monitor-backend.internal',timeout:1500});
  async function start(){const fd=fs.openSync(root+'/logs/backend.jsonl','a',0o600);try{child=spawn(process.execPath,[project+'/backend/src/windows-service/entry.js'],{cwd:project,env:cleanEnv({...guardEnv,LAPLATA_SERVICE_CONFIG:root+'/private/service.json'}),stdio:['ignore',fd,fd]});}finally{fs.closeSync(fd);}child.on('error',()=>{});if(!child.pid)fail('No se inició el proceso propio');fs.writeFileSync(root+'/backend.pid',String(child.pid),{mode:0o600});for(let i=0;i<40;i++){if(child.exitCode!==null)fail('Backend terminó durante inicio');try{const state=await probe();if(state.ready&&state.scheduler_status==='disabled')return;}catch{}await sleep(250);}fail('No se confirmó inicio HTTPS');}
  async function stop(signal='SIGTERM'){if(!child)return;const current=child;child=null;if(current.exitCode===null&&current.signalCode===null){const ended=once(current,'exit');current.kill(signal);const timeout=setTimeout(()=>current.kill('SIGKILL'),55000);try{await ended;}finally{clearTimeout(timeout);}}if(fs.existsSync(root+'/backend.pid'))fs.unlinkSync(root+'/backend.pid');if(signal==='SIGTERM'&&current.exitCode!==0)fail('Cierre ordenado no confirmado');}
  await start();report.httpsStarted=true;
  for(const edit of [{token:'x'.repeat(43)},{ca:[]},{serverName:'wrong.invalid'}]){let rejected=false;try{await L.probe({port,token,ca,serverName:'monitor-backend.internal',timeout:1500,...edit});}catch{rejected=true;}if(!rejected)fail();}report.httpsNegativeCasesPassed=true;
  const durations=[];await Promise.all(Array.from({length:4},async()=>{for(let i=0;i<10;i++){const at=performance.now();await probe();durations.push(performance.now()-at);}}));durations.sort((a,b)=>a-b);report.healthRequests=durations.length;report.healthP95Ms=Math.round(durations[Math.floor(durations.length*.95)]);
  await stop();report.sigtermGraceful=true;await start();await stop('SIGKILL');await start();report.processRecoveryPassed=true;await stop();
  if((await pool.query('SELECT count(*)::int n FROM public.devices')).rows[0].n!==0||(await pool.query('SELECT enabled FROM public.monitoring_control WHERE id=1')).rows[0].enabled!==false)fail();
  report.publicInventoryEmpty=true;report.systemdRuntimeExecuted=false;report.unitInstalled=false;report.nginxStarted=false;report.candidateContacted=false;passed=true;return report;
 }finally{
  let cleanupOk=true;
  if(child){try{if(child.exitCode===null&&child.signalCode===null){const ended=once(child,'exit');child.kill('SIGTERM');const timer=setTimeout(()=>child.kill('SIGKILL'),55000);try{await ended;}finally{clearTimeout(timer);}}if(fs.existsSync(root+'/backend.pid'))fs.unlinkSync(root+'/backend.pid');}catch{cleanupOk=false;}}
  try{await pool?.end();}catch{cleanupOk=false;}
  try{if(started||fs.existsSync(root+'/pgdata/postmaster.pid'))pgStop(s);}catch{cleanupOk=false;}
  if(passed&&cleanupOk){safeCleanup(root);report.cleanupConfirmed=true;}else{fs.writeFileSync(root+'/partial-report.json',JSON.stringify({...report,passed:false,cleanupConfirmed:cleanupOk}),{mode:0o600});console.error('Ensayo no aprobado; conservar directorio privado para revisión: '+root);if(!cleanupOk)fail('No se confirmó parada de procesos propios; no borrar');}
 }
}
async function main(args){const [action='plan',...rest]=args,pkg=verifyPackage(path.resolve(__dirname,'..'));if(action==='plan'&&rest.length===0){console.log(JSON.stringify({stage:'6.5.6',sourcePackageVerified:true,requires:'Ubuntu24.04 Node24 PG16 nonroot independent VM',installsServices:false,modifiesHostConfiguration:false,nativeExecuted:false}));return;}
 if(action==='cleanup'&&rest.length===2&&rest[1]==='--confirm=CLEAN_OWN_LAB'){nativeHost();console.log(JSON.stringify(safeCleanup(rest[0])));return;}
 if(action!=='run'||rest.length!==1||rest[0]!=='--confirm=INDEPENDENT_UBUNTU_LAB')fail();const report=await run(pkg);console.log(JSON.stringify(report));}
module.exports={verifyPackage,cleanEnv,independentHost,nativeHost,readState,ownPostgres,safeCleanup,main};
if(require.main===module)main(process.argv.slice(2)).catch(()=>{console.error('Validación nativa no completada. Revisar requisitos y logs privados; no usar el candidato.');process.exitCode=1;});

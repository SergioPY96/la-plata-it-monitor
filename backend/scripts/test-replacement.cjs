const fs=require('node:fs'),path=require('node:path'),os=require('node:os'),net=require('node:net');
const {randomBytes,createHash}=require('node:crypto'),{spawnSync}=require('node:child_process');
function assertTestDatabase(value){if(typeof value!=='string'||!/^laplata_it_monitor_test_514_[a-f0-9]{12}$/.test(value))throw new Error('La prueba exige una base independiente generada para la etapa 5.14.');return value;}
module.exports={assertTestDatabase};
async function freePort(){return new Promise((resolve,reject)=>{const server=net.createServer();server.once('error',reject);server.listen(0,'127.0.0.1',()=>{const port=server.address().port;server.close(error=>error?reject(error):resolve(port));});});}
function postgresBin(){
 const candidates=[process.env.TEST_POSTGRES_BIN];
 const parent=path.join(process.env.ProgramFiles||'C:/Program Files','PostgreSQL');
 if(fs.existsSync(parent))for(const entry of fs.readdirSync(parent).sort((a,b)=>Number(b)-Number(a)))candidates.push(path.join(parent,entry,'bin'));
 for(const candidate of candidates.filter(Boolean))if(fs.existsSync(path.join(candidate,'initdb.exe'))&&fs.existsSync(path.join(candidate,'pg_ctl.exe')))return candidate;
 throw new Error('Indique TEST_POSTGRES_BIN con initdb.exe y pg_ctl.exe de PostgreSQL.');
}
let commandLog;
function command(executable,args,options={}){
 const descriptor=commandLog?fs.openSync(commandLog,'a'):null;let result;
 try{result=spawnSync(executable,args,{windowsHide:true,cwd:commandLog?path.dirname(commandLog):os.tmpdir(),stdio:descriptor===null?'ignore':['ignore',descriptor,descriptor],timeout:60000,...options});}
 finally{if(descriptor!==null)fs.closeSync(descriptor);}
 if(result.error||result.status!==0)throw new Error('Falló '+path.basename(executable)+'; consulte el registro temporal de la prueba.');return result;
}
async function main(){
 const project=path.resolve(__dirname,'../..'),bin=postgresBin(),tempRoot=path.resolve(os.tmpdir()),workspace=fs.mkdtempSync(path.join(tempRoot,'laplata-replacement-514-'));
 const source=path.join(workspace,'project'),data=path.join(workspace,'postgres-data'),passwordFile=path.join(workspace,'initdb-password'),log=path.join(workspace,'postgres.log');
 const database=assertTestDatabase('laplata_it_monitor_test_514_'+randomBytes(6).toString('hex')),password=randomBytes(32).toString('base64url'),user='laplata_test_514_admin',port=await freePort();let started=false,exitCode=0,cleanStop=true;
 try{
  fs.mkdirSync(source);console.log('Preparando instancia PostgreSQL temporal, separada de la base operativa.');
  commandLog=path.join(workspace,'setup.log');
  fs.writeFileSync(passwordFile,password,{mode:0o600});
  command(path.join(bin,'initdb.exe'),['-D',data,'-U',user,'--pwfile='+passwordFile,'--auth-host=scram-sha-256','--auth-local=scram-sha-256','--encoding=UTF8','--no-locale']);fs.unlinkSync(passwordFile);
  command(path.join(bin,'pg_ctl.exe'),['-D',data,'-l',log,'-o','-h 127.0.0.1 -p '+port+' -c timezone=UTC','-w','-t','30','start']);started=true;
  const pg=require('pg'),connection={host:'127.0.0.1',port,user,password,database:'postgres',ssl:false,connectionTimeoutMillis:5000};
  const maintenance=new pg.Client(connection);try{await maintenance.connect();if((await maintenance.query('SELECT current_database() AS name')).rows[0].name!=='postgres')throw new Error('Base de mantenimiento incorrecta.');await maintenance.query('CREATE DATABASE "'+database+'"');}finally{await maintenance.end();}
  const check=new pg.Client({...connection,database});try{await check.connect();if((await check.query('SELECT current_database() AS name')).rows[0].name!==database)throw new Error('La conexión no apunta a la base de pruebas.');}finally{await check.end();}
  const dependencyRoot=process.env.TEST_DEPENDENCY_ROOT?path.resolve(process.env.TEST_DEPENDENCY_ROOT):project;
  if(JSON.parse(fs.readFileSync(path.join(dependencyRoot,'package.json'),'utf8')).name!=='la-plata-it-monitor')throw new Error('TEST_DEPENDENCY_ROOT no corresponde al proyecto.');
  console.log('Instancia temporal iniciada. Preparando copia local sin .env.');
  for(const directory of ['backend','database','frontend','desktop','deployment'])fs.cpSync(path.join(project,directory),path.join(source,directory),{recursive:true,filter:entry=>!['node_modules','target','gen'].includes(path.basename(entry))&&!/^\.env(?:\.|$)/.test(path.basename(entry))});
  for(const directory of ['node_modules','desktop/node_modules'])fs.cpSync(path.join(dependencyRoot,directory),path.join(source,directory),{recursive:true});
  for(const name of ['package.json','package-lock.json'])if(fs.existsSync(path.join(project,name)))fs.copyFileSync(path.join(project,name),path.join(source,name));
  for(const file of ['backend/test/linux-production-plan.integration.test.js','deployment/linux/production-658/postgresql/03-role-limits.sql','deployment/linux/production-658/postgresql/04-smoke-runtime.sql','backend/test/linux-production-plan.test.js','deployment/linux/production-658/check-limits.cjs','deployment/linux/production-658/commissioning-check.cjs','deployment/linux/production-658/resource-policy.json','deployment/linux/production-658/units/la-plata-it-monitor.service','deployment/linux/production-658/units/laplatamonitor.slice','deployment/linux/production-658/nginx-commissioning.conf.template','backend/scripts/build-linux-lab.cjs','backend/test/linux-native-lab.test.js','deployment/linux/lab/run.cjs','deployment/linux/lab/guard.cjs','deployment/linux/lab/README.md','backend/scripts/build-linux.cjs','backend/test/linux-deployment.test.js','backend/test/linux-deployment.integration.test.js','deployment/linux/lib.cjs','deployment/linux/manage.cjs','deployment/linux/migrate.cjs','deployment/linux/health.cjs','deployment/linux/backup.cjs','deployment/linux/la-plata-it-monitor.service','deployment/linux/templates/nginx.conf.template','deployment/linux/postgresql/01-create.sql','deployment/linux/postgresql/02-policy.sql','backend/scripts/build-vm-lab.cjs','backend/test/vm-lab-bundle.test.js','deployment/windows/lab/Lab.ps1','deployment/windows/lab/LabCertificate.psm1','deployment/windows/lab/lab.cjs','deployment/windows/VM-6.5.2.md','backend/src/windows-service/environment.js','backend/src/windows-service/runtime.js','backend/src/windows-service/entry.js','deployment/windows/Manage-Service.ps1','deployment/windows/ServiceTools.psm1','backend/test/windows-service.test.js','backend/test/windows-service.integration.test.js','backend/test/fixtures/service-test-cert.pem','backend/test/fixtures/service-test-key.pem','database/migrations/010_internal_notifications.sql','backend/src/notifications/service.js','backend/src/routes/notifications.js','frontend/js/notifications-app.js','backend/test/notifications.integration.test.js','backend/test/notifications.test.js','desktop/test/notifications.test.js','database/migrations/009_persistent_monitoring.sql','backend/src/monitoring/control.js','backend/test/monitoring-persistence.integration.test.js','backend/test/monitoring-persistence.test.js','frontend/js/monitoring-presentation.js','backend/scripts/test-replacement.cjs','backend/test/replacement-runner.test.js','desktop/test/replacement-e2e.test.js','package.json','backend/src/monitoring/service.js','backend/src/routes/monitoring.js','backend/src/diagnostics/service.js','database/migrations/007_automatic_monitoring.sql','frontend/js/monitoring-app.js','backend/test/monitoring.integration.test.js','desktop/test/monitoring.test.js','database/migrations/008_automatic_incidents.sql','backend/src/incidents/evaluate.js','backend/src/incidents/service.js','backend/src/routes/incidents.js','frontend/js/incidents-app.js','backend/test/incidents.integration.test.js','desktop/test/incidents.test.js','backend/src/dashboard/service.js','backend/src/routes/dashboard.js','frontend/js/dashboard-app.js','backend/test/dashboard.integration.test.js','desktop/test/dashboard.test.js']){const hash=location=>createHash('sha256').update(fs.readFileSync(location)).digest('hex');if(hash(path.join(project,file))!==hash(path.join(source,file)))throw new Error('La copia de pruebas no coincide con el proyecto.');}
  if(fs.existsSync(path.join(source,'.env')))throw new Error('La copia de pruebas no debe contener .env.');
  console.log('Copia de pruebas validada por SHA-256, sin .env.');
  const selectTests=(key,dir,defaults)=>{const value=process.env[key];if(!value)return defaults;const names=value.split(',').map(x=>x.trim());if(!names.length||names.some(x=>!/^[A-Za-z0-9._-]+\.test\.js$/.test(x)||!fs.existsSync(path.join(source,dir,x))))throw new Error('TEST_REPLACEMENT test selection is invalid.');return names.map(x=>path.join(dir,x));};
  const backendTests=selectTests('TEST_REPLACEMENT_BACKEND_TESTS','backend/test',['backend/test/*.test.js']),desktopTests=selectTests('TEST_REPLACEMENT_DESKTOP_TESTS','desktop/test',['desktop/test/*.test.js']);
  const env={...process.env,PGHOST:'127.0.0.1',PGPORT:String(port),PGUSER:user,PGPASSWORD:password,PGDATABASE:database,PGSSL:'false',NODE_ENV:'test',TEST_LINUX_LAB_SOURCE_PROJECT:project,TEST_POSTGRES_BIN:bin,TEST_POSTGRES:'1',TEST_INVENTORY_POSTGRES:'1',TEST_DIAGNOSTICS_POSTGRES:'1',TEST_REPLACEMENT_E2E:'1',REPLACEMENT_TEST_DATABASE:database,REPLACEMENT_ARTIFACTS_DIR:path.join(workspace,'artifacts'),ISAPI_ALLOWED_TARGETS:'[]',ISAPI_DISCOVERY_TARGETS:'[]',ISAPI_CREDENTIAL_KEY_FILE:'',INVENTORY_ADMIN_TOKEN_SHA256:''};
  delete env.PGOPTIONS;delete env.DATABASE_URL;
  command(process.execPath,['backend/scripts/migrate.js'],{cwd:source,env});
  console.log('Esquema de pruebas preparado con las migraciones existentes.');
  console.log('Base independiente: '+database+' · loopback · puerto '+port+' · ISAPI simulado.');
  for(const args of [['--test','--test-concurrency=1',...backendTests],['--test',...desktopTests]]){const result=spawnSync(process.execPath,args,{cwd:source,env,windowsHide:true,encoding:'utf8',maxBuffer:8000000,timeout:240000});process.stdout.write(result.stdout||'');process.stderr.write(result.stderr||'');if(result.error||result.status!==0){exitCode=result.status||1;break;}}
 }catch(error){console.error(error.message);exitCode=1;}
 finally{
  if(started||fs.existsSync(path.join(data,'postmaster.pid'))){try{command(path.join(bin,'pg_ctl.exe'),['-D',data,'-m','fast','-w','-t','30','stop']);}catch{cleanStop=false;exitCode=1;console.error('No se pudo detener la instancia temporal. Se conserva su directorio: '+workspace);}}
  if(cleanStop){const resolved=path.resolve(workspace),relative=path.relative(tempRoot,resolved);if(relative.startsWith('..')||path.isAbsolute(relative)||!/^laplata-replacement-514-/.test(path.basename(resolved)))throw new Error('No se permite limpiar una ruta fuera del temporal creado.');if(fs.existsSync(passwordFile))fs.unlinkSync(passwordFile);if(exitCode!==0||process.env.TEST_KEEP_REPLACEMENT_ARTIFACTS==='1')console.log('Instancia detenida; artefactos en '+workspace);else fs.rmSync(resolved,{recursive:true,force:true});}
  console.log('Instancia de pruebas '+(cleanStop?'detenida':'pendiente de detener')+'. No se utilizó la base operativa.');
 }
 process.exitCode=exitCode;
}
if(require.main===module)main().catch(error=>{console.error(error.message);process.exitCode=1;});

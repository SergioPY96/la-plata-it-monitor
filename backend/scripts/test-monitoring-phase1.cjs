// A new cluster on a random loopback port. Never reads an operational PG target.
const fs=require('node:fs'),os=require('node:os'),path=require('node:path'),net=require('node:net'),{randomBytes}=require('node:crypto'),{spawnSync}=require('node:child_process');
async function main(){
 const project=path.resolve(__dirname,'../..'),parent=path.resolve(os.tmpdir()),dir=fs.mkdtempSync(path.join(parent,'laplata-replacement-514-phase11-'));
 const bin=process.env.TEST_POSTGRES_BIN||(process.platform==='win32'?'C:/Program Files/PostgreSQL/18/bin':'/usr/lib/postgresql/16/bin'),data=path.join(dir,'data'),pw=path.join(dir,'password');
 const password=randomBytes(32).toString('base64url'),database='laplata_it_monitor_test_514_'+randomBytes(6).toString('hex');let started=false,code=1;
 const port=await new Promise((resolve,reject)=>{const server=net.createServer();server.on('error',reject);server.listen(0,'127.0.0.1',()=>{const n=server.address().port;server.close(()=>resolve(n));});});
 const exec=(name,args)=>{const r=spawnSync(path.join(bin,name+(process.platform==='win32'?'.exe':'')),args,{cwd:dir,windowsHide:true,stdio:'ignore',timeout:60000});if(r.status!==0)throw Error(name+' failed; isolated cluster retained');};
 try{
  fs.writeFileSync(pw,password,{mode:0o600});exec('initdb',['-D',data,'-U','phase1_fake','--pwfile='+pw,'--auth-host=scram-sha-256','--auth-local=scram-sha-256','--encoding=UTF8','--no-locale']);fs.unlinkSync(pw);
  exec('pg_ctl',['-D',data,'-l',path.join(dir,'postgres.log'),'-o',`-h 127.0.0.1 -p ${port} -c timezone=UTC -c max_connections=40${process.platform==='linux'?' -k '+dir:''}`,'-w','start']);started=true;
  const pg=require('pg'),client=new pg.Client({host:'127.0.0.1',port,database:'postgres',user:'phase1_fake',password,connectionTimeoutMillis:5000});
  try{await client.connect();console.log('Isolated PostgreSQL '+(await client.query('SHOW server_version')).rows[0].server_version);await client.query('CREATE DATABASE "'+database+'"');}finally{await client.end();}
  const env={...process.env,PGHOST:'127.0.0.1',PGPORT:String(port),PGUSER:'phase1_fake',PGPASSWORD:password,PGDATABASE:database,PGSSL:'false',PGSSLMODE:'disable',NODE_ENV:'test',TEST_REPLACEMENT_E2E:'1',TEST_POSTGRES:'1',TEST_INVENTORY_POSTGRES:'1',TEST_DIAGNOSTICS_POSTGRES:'1',REPLACEMENT_TEST_DATABASE:database,ISAPI_ALLOWED_TARGETS:'[]',ISAPI_DISCOVERY_TARGETS:'[]',ISAPI_CREDENTIAL_KEY_FILE:'',INVENTORY_ADMIN_TOKEN_SHA256:''};
  // libpq command-line tools must not inherit a second, hidden destination.
  for(const name of ['PGOPTIONS','PGHOSTADDR','PGSERVICE','PGSERVICEFILE','PGPASSFILE','DATABASE_URL'])delete env[name];
  let r=spawnSync(process.execPath,['backend/scripts/migrate.js'],{cwd:project,env,encoding:'utf8',windowsHide:true,timeout:60000});if(r.status!==0)throw Error('Migration on isolated cluster failed: '+r.stderr);
  const defaults=['monitoring-phase1.integration.test.js','clock.integration.test.js','monitoring.integration.test.js','monitoring-persistence.integration.test.js','monitoring-65.integration.test.js','incidents.integration.test.js'];
  const selected=process.argv.slice(2);if(selected.some(n=>!/^[-a-z0-9.]+\.test\.js$/.test(n)||!fs.existsSync(path.join(project,'backend/test',n))))throw Error('Invalid test selection');
  r=spawnSync(process.execPath,['--test','--test-reporter=tap','--test-concurrency=1',...(selected.length?selected:defaults).map(n=>'backend/test/'+n)],{cwd:project,env,encoding:'utf8',windowsHide:true,maxBuffer:16000000,timeout:1200000});process.stdout.write(r.stdout||'');process.stderr.write(r.stderr||'');code=r.status??1;
 }finally{
  if(started||fs.existsSync(path.join(data,'postmaster.pid'))){exec('pg_ctl',['-D',data,'-m','fast','-w','stop']);console.log('Isolated cluster stopped. Production was not accessed.');}
  // Keep logs on any failure. Delete only this resolved, generated temp tree.
  const relative=path.relative(parent,path.resolve(dir));if(!relative.startsWith('..')&&!path.isAbsolute(relative)&&/^laplata-replacement-514-phase11-/.test(path.basename(dir))){if(fs.existsSync(pw))fs.unlinkSync(pw);if(code===0)fs.rmSync(dir,{recursive:true});else console.log('Test evidence retained: '+dir);}
 }process.exitCode=code;
}
main().catch(()=>{console.error('Isolated test runner failed safely. No operational database was used.');process.exitCode=1;});

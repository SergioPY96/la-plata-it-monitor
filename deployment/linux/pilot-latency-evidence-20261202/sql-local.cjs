// Optional local Windows SQL compatibility test. Own disposable PG18 cluster only.
// Does not connect to Ubuntu or the installed Windows PostgreSQL service.
const fs=require('node:fs'),os=require('node:os'),path=require('node:path'),cp=require('node:child_process'),net=require('node:net'),assert=require('node:assert/strict');
const {Pool}=require('../../../node_modules/pg'),{query}=require('./ops.cjs');
const bins='C:/Program Files/PostgreSQL/18/bin';
async function run(){
 if(process.platform!=='win32'||!fs.existsSync(bins+'/initdb.exe'))throw Error('local_pg18_binaries_required');
 const dir=fs.mkdtempSync(path.join(os.tmpdir(),'laplata-latency-sql-')),data=path.join(dir,'data');
 const port=await new Promise((resolve,reject)=>{const s=net.createServer();s.on('error',reject);s.listen(0,'127.0.0.1',()=>{const p=s.address().port;s.close(()=>resolve(p));});});
 const exec=(cmd,args)=>{const r=cp.spawnSync(bins+'/'+cmd+'.exe',args,{encoding:'utf8',windowsHide:true,timeout:45000});if(r.status!==0)throw Error(cmd+': '+r.stdout+' '+r.stderr);};
 let started=false,pool;
 try{
  exec('initdb',['-D',data,'-U','latency_lab','--auth=trust','--encoding=UTF8','--no-locale']);
  exec('pg_ctl',['-D',data,'-l',path.join(dir,'postgres.log'),'-o',`-h 127.0.0.1 -p ${port} -c max_connections=8 -c shared_buffers=16MB`,'-w','start']);started=true;
  pool=new Pool({host:'127.0.0.1',port,user:'latency_lab',database:'postgres',max:1,connectionTimeoutMillis:2000});
  const identity=(await pool.query("SELECT current_setting('data_directory') dir,current_setting('server_version') version")).rows[0];
  assert.equal(path.resolve(identity.dir).toLowerCase(),path.resolve(data).toLowerCase());
  await pool.query(`CREATE TABLE branches(id bigint,number int,enabled boolean);CREATE TABLE devices(id bigint,branch_id bigint,device_type text,enabled boolean,lifecycle_status text);
   CREATE TABLE device_monitoring(device_id bigint,interval_seconds int,check_method text,next_due_at timestamptz,claim_token uuid,lease_until timestamptz);
   CREATE TABLE device_recording_monitoring(device_id bigint,enabled boolean,interval_seconds int,next_due_at timestamptz);
   CREATE TABLE device_clock_monitoring(device_id bigint,next_due_at timestamptz);
   CREATE TABLE monitoring_executions(device_id bigint,claimed_at timestamptz,started_at timestamptz,finished_at timestamptz,claim_token uuid,kind text,scheduler_delay_ms numeric,duration_ms numeric,real_device_query boolean);
   CREATE TABLE checks(id bigint,device_id bigint,check_type text,started_at timestamptz,finished_at timestamptz,latency_ms numeric,details jsonb);
   INSERT INTO branches VALUES(1,1,true),(3,3,true);INSERT INTO devices VALUES(5,1,'dvr',true,'active'),(11,3,'dvr',true,'active');
   INSERT INTO device_monitoring(device_id,interval_seconds,check_method,next_due_at) VALUES(5,300,'isapi','2026-12-01T13:00:00Z'),(11,300,'isapi','2026-12-01T13:00:00Z');
   INSERT INTO checks SELECT 9007199254740990+n,11,'automatic_isapi','2026-12-01T12:00:00Z'::timestamptz+n*interval '1 minute','2026-12-01T12:00:00Z'::timestamptz+n*interval '1 minute'+interval '1 second',CASE WHEN n IN(23,24) THEN 1500 ELSE 100 END,'{"category":"normal","real_device_query":true}'::jsonb FROM generate_series(1,24)n;`);
  const result=await pool.query(query(Date.parse('2026-12-01T12:00:00Z'),Date.parse('2026-12-01T12:30:00Z')));
  const value=result.find(r=>r.command==='SELECT').rows[0].jsonb_build_object,d=value.devices.find(d=>d.id==='11');
  assert.equal(value.identity.readonly,'on');assert.equal(d.n,24);assert.ok(Math.abs(d.p95_ms-1290)<1e-8);assert.equal(d.latency_evidence.length,12);
  assert.equal(d.latency_evidence[0].id,'9007199254741003');assert.equal(d.latency_evidence.at(-1).id,'9007199254741014');assert.equal(d.latest_check_id,'9007199254741014');
  assert.equal(d.latency_evidence.at(-1).real_device_query,true);assert.equal(value.devices.find(d=>d.id==='5').n,0);
  const receipt={passed:true,version:identity.version,temporaryDirectory:dir,port,rows:24,evidenceLimit:12,largeIntegerIdsPreserved:true,readonlyQuery:true,productionContact:false,clusterStopped:false,limitation:'SQL exercised on isolated PostgreSQL 18 on Windows, not Ubuntu/PostgreSQL 16.'};
  await pool.end();pool=null;exec('pg_ctl',['-D',data,'-w','-m','fast','stop']);started=false;receipt.clusterStopped=true;fs.writeFileSync(__dirname+'/SQL-LOCAL.json',JSON.stringify(receipt,null,2)+'\n');console.log(JSON.stringify(receipt));
 }finally{if(pool)await pool.end();if(started)exec('pg_ctl',['-D',data,'-w','-m','fast','stop']);}
}
if(require.main===module)run().catch(e=>{console.error(e.message);process.exitCode=1;});

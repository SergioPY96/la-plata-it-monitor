// Runs only in the isolated QEMU child, never against the operational server.
const test=require('node:test'),assert=require('node:assert/strict'),fs=require('node:fs'),path=require('node:path'),https=require('node:https'),http=require('node:http'),crypto=require('node:crypto');
const {Pool}=require('../../../node_modules/pg');const root=path.resolve(__dirname,'../../..');
const run=process.env.AUTH4_RUN,port=Number(process.env.AUTH4_PORT),expected='monitor-phase11-lab';
if(process.platform!=='linux'||require('node:os').hostname()!==expected||!run?.startsWith('/var/tmp/laplata-auth4-')||port!==25464)throw Error('ISOLATED_GUEST_REQUIRED');
const superPool=new Pool({host:'127.0.0.1',port,user:'auth_lab',database:'laplata_auth_modules',max:2,connectionTimeoutMillis:3000});
const hash=x=>crypto.createHash('sha256').update(x).digest('hex');let runtime,reader,control,api,viewApi,deniedApi,insecure;
const metrics={platform:process.platform,node:process.version,productionContact:false,deviceRequests:0,checksBefore:0,checksAfter:0,scryptMs:null,results:[]};
test('Ubuntu24 Node24 PostgreSQL16 persistent administration compatibility',{timeout:240000},async t=>{
 const {default:dotenv}=await import('dotenv');dotenv.config=()=>({parsed:{}});
 const {passwordHash}=await import('../../persistent-auth-20261202/backend/crypto.js');
 const {createAuthService}=await import('../../persistent-auth-20261202/backend/service.js');
 const {createPersistentAuthRouter}=await import('../../persistent-auth-20261202/backend/router.js');
 const {storedDataPermission}=await import('../../persistent-auth-20261202/backend/permissions.js');
 const express=(await import('express')).default;
 const identity=(await superPool.query("SELECT current_database() db,current_setting('data_directory') dir,current_setting('server_version') version")).rows[0];assert.equal(identity.db,'laplata_auth_modules');assert.equal(identity.dir,run+'/pg');assert.match(identity.version,/^16\./);metrics.postgresql=identity.version;metrics.os=fs.readFileSync('/etc/os-release','utf8').match(/^PRETTY_NAME="(.+)"/m)[1];assert.match(metrics.os,/Ubuntu 24\.04/);
 const migrations=fs.readdirSync(root+'/database/migrations').filter(n=>/^\d{3}_.+sql$/.test(n)).sort();assert.equal(migrations.length,20);for(const n of migrations)await superPool.query(fs.readFileSync(root+'/database/migrations/'+n,'utf8'));
 await superPool.query(fs.readFileSync(root+'/development/persistent-auth-20261202/backend/schema.sql','utf8'));
 await superPool.query(fs.readFileSync(root+'/development/persistent-auth-stage3-20261202/backend/target-auth.sql','utf8'));
 await superPool.query(fs.readFileSync(root+'/development/persistent-auth-stage3-20261202/backend/lab-roles.sql','utf8'));
 await superPool.query('REVOKE SELECT ON device_credentials,admin_sessions,admin_authorizations,admin_authorization_audit FROM authfull_reader');
 const connect=user=>new Pool({host:'127.0.0.1',port,user,database:'laplata_auth_modules',max:2,connectionTimeoutMillis:3000});runtime=connect('authfull_runtime');reader=connect('authfull_reader');control=connect('authfull_controller');for(const p of [runtime,reader,control,superPool])p.on('error',()=>{});
 await superPool.query("INSERT INTO branches(number,name) SELECT n,'Sucursal simulada '||n FROM generate_series(1,65)n ON CONFLICT(number) DO NOTHING");
 await superPool.query("INSERT INTO devices(branch_id,name,device_type,ip_address,port,protocol,manufacturer,model,channel_capacity,adapter_key) SELECT id,'DVR ficticio','dvr','192.0.2.1',443,'https','Hikvision','SIMULADOR',4,'hikvision_isapi' FROM branches WHERE number=1");
 const device=(await superPool.query('SELECT id FROM devices LIMIT 1')).rows[0].id;
 await superPool.query("INSERT INTO checks(device_id,check_type,method,status,started_at,finished_at,details) VALUES($1,'automatic_isapi','hikvision_isapi','unknown',now(),now(),'{\"version\":1,\"source\":\"automatic\"}')",[device]);metrics.checksBefore=1;
 const password='FICTITIOUS Ubuntu auth validation password 2026!',start=performance.now(),encoded=await passwordHash(password);metrics.scryptMs=Math.round(performance.now()-start);
 await superPool.query('INSERT INTO monitor_auth.accounts(username,password_hash) VALUES($1,$2)',['support.lab',encoded]);
 const key=crypto.randomBytes(32),issuer=hash('FICTITIOUS stage4 legacy issuer'),ca=fs.readFileSync(run+'/cert.pem');
 const opts={key:fs.readFileSync(run+'/key.pem'),cert:ca};const listen=s=>new Promise(r=>s.listen(0,'127.0.0.1',r));
 const {laboratoryApplication}=await import('../../persistent-auth-stage3-20261202/backend/application.js');
 const {createDiagnosticService}=await import('../../../backend/src/diagnostics/service.js');
 const block=()=>{metrics.deviceRequests++;throw Error('DEVICE_NETWORK_BLOCKED');};const diagnostic=createDiagnosticService(runtime,{targets:()=>[],discoveryTargets:()=>[],transportFactory:block,runAdapter:block,runRecordingAdapter:block,securityCheck:async()=>{}});
 // Reserve a loopback listener before composing the bound service.
 const reserved=http.createServer();await listen(reserved);const apiPort=reserved.address().port;await new Promise(r=>reserved.close(r));const server='https://127.0.0.1:'+apiPort;
 const {app,auth}=await laboratoryApplication({database:runtime,authPool:runtime,server,wrappingKey:key,dummyPasswordHash:encoded,issuerHash:issuer,diagnosticService:diagnostic,targetAuthority:async()=>({ca_choices:[{id:'system'}]}),targetSecurityCheck:async()=>{}});
 await superPool.query('INSERT INTO monitor_auth.target_binding(server_id,issuer_hash) VALUES($1,$2)',[server,issuer]);
 api=https.createServer(opts,app);await new Promise(r=>api.listen(apiPort,'127.0.0.1',r));
 const fixture=mode=>{const a=express(),trustedClient=()=>mode?{mode}:null;a.use('/api/auth',createPersistentAuthRouter({service:auth,pool:runtime,trustedClient}));a.get('/api/dashboard',storedDataPermission(auth,{trustedClient}),(_q,s)=>s.json({stored:true}));return a;};
 viewApi=https.createServer(opts,fixture('viewer'));deniedApi=https.createServer(opts,fixture(null));insecure=http.createServer(fixture('production'));await listen(viewApi);await listen(deniedApi);await listen(insecure);
 const call=(route,token,body,method=body?'POST':'GET',extra={},dest=server,trust=ca)=>new Promise((resolve,reject)=>{const u=new URL(dest+'/api'+route),data=body?Buffer.from(JSON.stringify(body)):null;const q=(u.protocol==='https:'?https:http).request(u,{method,ca:trust,rejectUnauthorized:true,minVersion:'TLSv1.2',headers:{...extra,...(token?{Authorization:'Bearer '+token}:{}),...(data?{'Content-Type':'application/json','Content-Length':data.length}:{})}},r=>{let s='';r.on('data',b=>{s+=b;if(s.length>2097152)q.destroy(Error('RESPONSE_LIMIT'));});r.on('end',()=>{try{resolve({status:r.statusCode,body:JSON.parse(s)});}catch{reject(Error('INVALID_JSON'));}});});q.on('error',reject);q.setTimeout(30000,()=>q.destroy(Error('CLIENT_TIMEOUT')));q.end(data);});
 const sub=async(name,fn)=>t.test(name,{timeout:90000},async()=>{const at=performance.now();await fn();metrics.results.push({name,passed:true,durationMs:Math.round(performance.now()-at)});});
 const login=()=>auth.login({username:'support.lab',password,client_id:crypto.randomUUID()});let a,b,viewer,recovered;
 await sub('least privilege roles and original SQL restrictions remain enforced',async()=>{
  for(const p of [runtime,reader,control])assert.equal((await p.query('SELECT rolsuper FROM pg_roles WHERE rolname=current_user')).rows[0].rolsuper,false);
  await assert.rejects(reader.query('SELECT * FROM monitor_auth.accounts'),e=>e.code==='42501');await assert.rejects(reader.query('SELECT * FROM device_credentials'),e=>e.code==='42501');await assert.rejects(reader.query('UPDATE devices SET enabled=true'),e=>e.code==='42501');await assert.rejects(runtime.query('UPDATE device_target_permissions SET desired_enabled=true'),e=>e.code==='42501');await assert.rejects(control.query('SELECT * FROM device_credentials'),e=>e.code==='42501');
 });
 await sub('authorized viewer opens real panel, alerts, inventory, history and saved diagnostics without admin login',async()=>{
  const r=await call('/auth/viewer?client_id='+crypto.randomUUID());assert.equal(r.status,200);viewer=r.body;
  for(const route of ['/dashboard','/branches','/inventory/dvr-overview','/devices','/devices/'+device+'/diagnostic-overview','/devices/'+device+'/checks','/incidents','/incidents/overview','/notifications'])assert.equal((await call(route,viewer.access_token)).status,200,route);
  const access=(await call('/inventory/access',viewer.access_token)).body;assert.deepEqual([access.authenticated,access.read_only,access.write_enabled],[true,true,false]);
 });
 await sub('reader cannot mutate, trigger diagnostics, mint administrator sessions or recover admin by renewal',async()=>{
  for(const [route,method]of [['/devices','POST'],['/devices/'+device,'PATCH'],['/devices/'+device+'/diagnostics','POST'],['/target-authorizations','POST'],['/admin/sessions','POST'],['/monitoring/runtime','POST']])assert.equal((await call(route,viewer.access_token,{},method)).status,403,route);
  assert.equal((await call('/auth/refresh',null,{refresh_token:viewer.access_token,client_id:crypto.randomUUID(),operation_id:crypto.randomUUID()})).status,401);
 });
 await sub('admission is server policy: unknown peers, insecure HTTP, foreign origins and forwarding rejected',async()=>{
  assert.equal((await call('/devices')).status,401);
  assert.equal((await call('/auth/viewer?client_id='+crypto.randomUUID(),null,null,'GET',{},'https://127.0.0.1:'+deniedApi.address().port)).status,403);
  assert.equal((await call('/dashboard',viewer.access_token,null,'GET',{},'https://127.0.0.1:'+deniedApi.address().port)).status,403);
  assert.equal((await call('/auth/viewer?client_id='+crypto.randomUUID(),null,null,'GET',{},'http://127.0.0.1:'+insecure.address().port)).status,403);
  for(const h of [{Origin:'https://unknown.invalid'},{'X-Forwarded-For':'127.0.0.1'}])assert.equal((await call('/devices',viewer.access_token,null,'GET',h)).status,403);
  await assert.rejects(call('/auth/viewer?client_id='+crypto.randomUUID(),null,null,'GET',{},server,Buffer.from('not a CA')));
 });
 await sub('password login and server-verified writes; reader ingress cannot elevate even with correct password',async()=>{
  assert.equal((await call('/auth/login',null,{username:'support.lab',password,client_id:crypto.randomUUID()},'POST',{},'https://127.0.0.1:'+viewApi.address().port)).status,403);
  const r=await call('/auth/login',null,{username:'support.lab',password,client_id:crypto.randomUUID()});assert.equal(r.status,200);a=r.body;b=await login();
  assert.equal((await call('/devices/'+device,a.access_token,{name:'DVR simulado editado'},'PATCH')).status,200);
  assert.equal((await call('/devices/'+device,'lpaccess_'+'x'.repeat(43),{name:'forbidden'},'PATCH')).status,401);
 });
 await sub('two-phase refresh, concurrent retry, acknowledgement and process-service recreation preserve grants',async()=>{
  const operation_id=crypto.randomUUID(),client_id=(await superPool.query('SELECT client_id FROM monitor_auth.grants WHERE id=$1',[a.grant_id])).rows[0].client_id,input={refresh_token:a.refresh_token,client_id,operation_id};
  const [one,two]=await Promise.all([auth.refresh(input),auth.refresh(input)]);assert.equal(one.refresh_token,two.refresh_token);await auth.acknowledge({refresh_token:one.refresh_token,client_id,operation_id});
  const fresh=createAuthService({pool:runtime,serverId:server,wrappingKey:key,dummyPasswordHash:encoded});assert.equal((await fresh.verify(one.access_token,{admin:true})).kind,'admin');a={...one,grant_id:a.grant_id,client_id};
 });
 await sub('revocation is immediate and one installation does not revoke another',async()=>{
  const client_id=(await superPool.query('SELECT client_id FROM monitor_auth.grants WHERE id=$1',[b.grant_id])).rows[0].client_id;await auth.logout({refresh_token:b.refresh_token,client_id});await assert.rejects(auth.verify(b.access_token,{admin:true}));assert.equal((await auth.verify(a.access_token,{admin:true})).kind,'admin');
 });
 await sub('actual DVR target function checks proof, input, issuer, grant and idempotency on PostgreSQL16',async()=>{
  const params=['authorize',1,'192.0.2.101',443,'https','https','system'],id=crypto.randomUUID(),p=await auth.reauthenticate(a.access_token,{password,action:'target_authorization',payload_hash:hash(JSON.stringify(params))});
  const query=(token,proof,iss=issuer)=>runtime.query('SELECT request_device_target_persistent($1,$2,$3::uuid,$4,$5,$6::inet,$7,$8,$9,$10,$11) r',[token,iss,id,...params,proof]);
  await assert.rejects(query(viewer.access_token,p.proof_token),e=>e.code==='42501');await assert.rejects(query(a.access_token,p.proof_token,'0'.repeat(64)),e=>e.code==='42501');await assert.rejects(query(a.access_token,null),e=>e.code==='42501');
  assert.equal((await query(a.access_token,p.proof_token)).rows[0].r.status,'pending');assert.equal((await query(a.access_token,p.proof_token)).rows[0].r.request_id,id);
  assert.equal((await control.query('SELECT monitor_auth.target_actor_valid($1,$2) valid',[id,issuer])).rows[0].valid,true);
 });
 await sub('short session expiry does not authorize writes and renewable grant is independently verified',async()=>{
  const s=await login();await superPool.query("UPDATE monitor_auth.sessions SET expires_at=now()-interval '1 second' WHERE token_hash=$1",[hash(s.access_token)]);await assert.rejects(auth.verify(s.access_token,{admin:true}));assert.equal((await call('/devices/'+device,s.access_token,{name:'forbidden'},'PATCH')).status,401);
 });
 await sub('protected recovery consumes code, revokes all new grants and requires login with new password',async()=>{
  const code='lprecovery_'+crypto.randomBytes(32).toString('base64url'),new_password='FICTITIOUS recovered Ubuntu password 2026!';await superPool.query('INSERT INTO monitor_auth.recovery(token_hash,username) VALUES($1,$2)',[hash(code),'support.lab']);
  const r=await call('/auth/recover',null,{username:'support.lab',recovery_code:code,new_password});assert.equal(r.status,200);await assert.rejects(auth.verify(a.access_token,{admin:true}));await assert.rejects(auth.refresh({refresh_token:a.refresh_token,client_id:a.client_id,operation_id:crypto.randomUUID()}));
  const issued=await call('/auth/login',null,{username:'support.lab',password:new_password,client_id:crypto.randomUUID()});assert.equal(issued.status,200);recovered=issued.body;assert.equal((await call('/auth/recover',null,{username:'support.lab',recovery_code:code,new_password})).status,401);
  assert.equal((await control.query("SELECT monitor_auth.target_actor_valid(id,$1) valid FROM device_target_requests LIMIT 1",[issuer])).rows[0].valid,false);
 });
 await sub('actual isolated PostgreSQL16 restart fails closed and preserves the newly issued session',async()=>{
  const cp=require('node:child_process'),pg='/usr/lib/postgresql/16/bin/pg_ctl',exec=args=>{const r=cp.spawnSync('sudo',['-n','-u','postgres',pg,'-D',run+'/pg',...args],{encoding:'utf8',timeout:45000});assert.equal(r.status,0,'private cluster lifecycle');};
  exec(['-w','-m','fast','stop']);try{assert.equal((await call('/devices/'+device,recovered.access_token,{name:'forbidden while offline'},'PATCH')).status,503);}finally{exec(['-l',run+'/postgresql.log','-o','-h 127.0.0.1 -p 25464 -c max_connections=12 -c shared_buffers=16MB','-w','start']);}
  assert.equal((await auth.verify(recovered.access_token,{admin:true})).kind,'admin');assert.equal((await call('/inventory/access',recovered.access_token)).body.write_enabled,true);metrics.actualPrivatePostgresqlRestart=true;
 });
 await sub('legacy grant and session renewal remain available; no privileged key given to viewer',async()=>{
  const id=crypto.randomUUID(),grant='lpgrant_'+crypto.randomBytes(32).toString('base64url');await superPool.query("INSERT INTO admin_authorizations(id,token_hash,issuer_hash,client_label,expires_at) VALUES($1,$2,$3,'Fictitious stage4',now()+interval '1 day')",[id,hash(grant),issuer]);const r=await call('/admin/sessions',grant,{confirm:'CREATE_ADMIN_SESSION'});assert.equal(r.status,200);assert.equal((await call('/inventory/access',r.body.session_token)).body.authenticated,true);
  assert.equal((await call('/inventory/access',viewer.access_token)).body.write_enabled,false);
 });
 await sub('stored monitoring history unchanged and no ISAPI or scheduler work executed',async()=>{
  metrics.checksAfter=(await superPool.query('SELECT count(*)::int n FROM checks')).rows[0].n;assert.equal(metrics.checksAfter,metrics.checksBefore);assert.equal(metrics.deviceRequests,0);assert.equal((await superPool.query('SELECT count(*)::int n FROM monitoring_executions')).rows[0].n,0);assert.equal((await superPool.query('SELECT enabled FROM monitoring_control LIMIT 1')).rows[0].enabled,false);
 });
 fs.writeFileSync(run+'/RESULTADO.json',JSON.stringify(metrics,null,2)+'\n');
});
test.after(async()=>{for(const server of [api,viewApi,deniedApi,insecure])if(server)await new Promise(r=>server.close(r));for(const p of [runtime,reader,control,superPool])if(p)await p.end();});

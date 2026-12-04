const fs=require('node:fs'),path=require('node:path'),os=require('node:os'),https=require('node:https'),net=require('node:net'),cp=require('node:child_process'),crypto=require('node:crypto'),assert=require('node:assert/strict');
const {Pool}=require('../../../node_modules/pg'),{chromium}=require('../../../desktop/node_modules/playwright-core');
const stage=path.resolve(__dirname,'..'),root=path.resolve(stage,'../..'),hash=s=>crypto.createHash('sha256').update(s).digest('hex');
const freePort=()=>new Promise(r=>{const s=net.createServer();s.listen(0,'127.0.0.1',()=>{const p=s.address().port;s.close(()=>r(p));});});
module.exports.run=async({pool,dir,encoded,password,sub})=>{
 await pool.query('CREATE DATABASE laplata_auth_modules');
 const connect=(user,max=2)=>new Pool({host:'127.0.0.1',port:Number(process.env.AUTH_LAB_PORT),user,database:'laplata_auth_modules',max,connectionTimeoutMillis:1000,statement_timeout:5000});
 const db=connect('auth_lab');let runtime,reader,control,api,browser,child,labProfile;const ca=fs.readFileSync(path.join(dir,'tls-cert.pem'));
 try{
  const migrations=fs.readdirSync(path.join(root,'database/migrations')).filter(n=>/^\d{3}_.*sql$/.test(n)).sort();assert.equal(migrations.length,20);
  for(const name of migrations)await db.query(fs.readFileSync(path.join(root,'database/migrations',name),'utf8'));
  await db.query(fs.readFileSync(path.join(root,'development/persistent-auth-20261202/backend/schema.sql'),'utf8'));
  const legacyBefore=(await db.query("SELECT pg_get_functiondef('request_device_target(text,text,uuid,text,integer,inet,integer,text,text,text)'::regprocedure) definition")).rows[0].definition;
  await db.query(fs.readFileSync(path.join(stage,'backend/target-auth.sql'),'utf8'));
  assert.equal((await db.query("SELECT pg_get_functiondef('request_device_target(text,text,uuid,text,integer,inet,integer,text,text,text)'::regprocedure) definition")).rows[0].definition,legacyBefore.replace('previous.actor_authorization_id<>actor','previous.actor_authorization_id IS DISTINCT FROM actor'));
  await db.query(fs.readFileSync(path.join(stage,'backend/lab-roles.sql'),'utf8')); 
  runtime=connect('authfull_runtime');reader=connect('authfull_reader',1);control=connect('authfull_controller',1);for(const p of [db,runtime,reader,control])p.on('error',()=>{});
  await db.query('REVOKE SELECT ON device_credentials,admin_sessions,admin_authorizations,admin_authorization_audit FROM authfull_reader');
  await db.query("INSERT INTO branches(number,name) SELECT n,'Sucursal laboratorio '||lpad(n::text,2,'0') FROM generate_series(1,65) n ON CONFLICT(number) DO NOTHING");
  await db.query("INSERT INTO devices(branch_id,name,device_type,ip_address,port,protocol,manufacturer,model,channel_capacity,adapter_key,enabled) SELECT id,'DVR simulado '||number,'dvr',('192.0.2.'||number)::inet,443,'https','Hikvision','SIMULADOR',4,'hikvision_isapi',false FROM branches WHERE number IN(1,3,8)");
  await db.query("INSERT INTO dvr_channels(device_id,branch_id,recorder_type,channel_number,name) SELECT id,branch_id,'dvr',n,'Canal '||n FROM devices CROSS JOIN generate_series(1,4)n");
  const first=(await db.query('SELECT id FROM devices ORDER BY id LIMIT 1')).rows[0].id;
  for(const d of (await db.query('SELECT id,host(ip_address) ip,port,protocol,branch_id FROM devices ORDER BY id')).rows){
   const channels=[1,2,3,4].map(number=>({number,state:Number(d.id)===Number(first)&&number===2?'no_video':number===4?'unverified':'signal_present'}));const signature=hash(JSON.stringify([String(d.id),d.ip,d.protocol,d.port]));
   const details={version:1,source:'automatic',target_signature:signature,device:{state:'normal',authenticated:true,category:'normal'},channels,channels_category:'normal',storage:{state:'normal',disks:[{id:'1',state:'normal',capacity:1000,free_space:500}]}};
   await db.query("INSERT INTO checks(device_id,check_type,method,status,started_at,finished_at,latency_ms,details) VALUES($1,'automatic_isapi','hikvision_isapi','ok',now()-interval '1 second',now(),50,$2)",[d.id,details]);
  }
  await db.query("INSERT INTO incidents(device_id,channel_id,title,severity,origin,problem_type,first_detected_at,last_detected_at) SELECT device_id,id,'Pérdida de señal simulada','warning','automatic','signal',now(),now() FROM dvr_channels WHERE device_id=$1 AND channel_number=2",[first]);
  await db.query("INSERT INTO incidents(device_id,title,severity,origin,problem_type,status,opened_at,resolved_at) VALUES($1,'Recuperación histórica simulada','warning','automatic','clock','resolved',now()-interval '1 hour',now()-interval '30 minutes')",[first]);
  await db.query("INSERT INTO incident_events(incident_id,event_type,actor,status) SELECT id,CASE WHEN status='resolved' THEN 'recovered' ELSE 'opened' END,'automatic',status FROM incidents");
  const port=await freePort(),server='https://127.0.0.1:'+port,issuer=hash('fictitious old issuer, never production'),clientId=crypto.randomUUID();
  await db.query('INSERT INTO monitor_auth.target_binding(server_id,issuer_hash) VALUES($1,$2)',[server,issuer]);await db.query('INSERT INTO monitor_auth.accounts(username,password_hash) VALUES($1,$2)',['modules.it',encoded]);
  const {laboratoryApplication}=await import('../backend/application.js');
  const dotenv=(await import('dotenv')).default;dotenv.config=()=>({parsed:{}});
  const {createDiagnosticService}=await import('../../../backend/src/diagnostics/service.js');
  let deviceRequests=0;const forbidden=()=>{deviceRequests++;throw Error('NO_DEVICE_TRANSPORT_IN_LAB');};
  const diagnostics=createDiagnosticService(runtime,{targets:()=>[],discoveryTargets:()=>[],transportFactory:forbidden,runAdapter:forbidden,runRecordingAdapter:forbidden,securityCheck:async()=>{}});
  let targetGuardAllowed=true;
  const {app,auth,original}=await laboratoryApplication({database:runtime,authPool:runtime,server,wrappingKey:Buffer.from(process.env.AUTH_LAB_WRAP_KEY,'hex'),dummyPasswordHash:encoded,issuerHash:issuer,diagnosticService:diagnostics,targetAuthority:async()=>({ca_choices:[{id:'system',label:'Laboratorio'}],automatic_onboarding:false}),targetSecurityCheck:async()=>{if(!targetGuardAllowed)throw Error('LAB_SECURITY_BLOCKED');}});
  api=https.createServer({key:fs.readFileSync(path.join(dir,'tls-key.pem')),cert:ca},app);await new Promise(r=>api.listen(port,'127.0.0.1',r));
  const call=(route,token,body,method=body?'POST':'GET',headers={})=>new Promise((resolve,reject)=>{const data=body?Buffer.from(JSON.stringify(body)):null;const q=https.request(server+'/api'+route,{method,ca,rejectUnauthorized:true,headers:{...headers,...(token?{Authorization:'Bearer '+token}:{}),...(data?{'Content-Type':'application/json','Content-Length':data.length}:{})}},res=>{let s='';res.on('data',b=>s+=b);res.on('end',()=>{try{resolve({status:res.statusCode,body:JSON.parse(s)});}catch{reject(Error('NON_JSON '+route));}});});q.on('error',reject);q.end(data);});
  const admin=await auth.login({username:'modules.it',password,client_id:clientId}),view=await auth.viewer(crypto.randomUUID());
  const body=(branch=1,ip='192.0.2.101')=>({request_id:crypto.randomUUID(),action:'authorize',branch_number:branch,ip_address:ip,port:443,protocol:'https',protection:'https',ca_selector:'system',confirm:'CHANGE_DVR_TARGET_AUTHORIZATION'});
  const proof=async(b,token=admin.access_token)=>auth.reauthenticate(token,{password,action:'target_authorization',payload_hash:hash(JSON.stringify([b.action,b.branch_number,b.ip_address,b.port,b.protocol,b.protection,b.ca_selector]))});
  const sql=(b,token,p,issued=issuer)=>runtime.query('SELECT request_device_target_persistent($1,$2,$3::uuid,$4,$5,$6::inet,$7,$8,$9,$10,$11) r',[token,issued,b.request_id,b.action,b.branch_number,b.ip_address,b.port,b.protocol,b.protection,b.ca_selector,p]);
  await sub('all stored-data modules: viewer reads real schema 020; writes and manual diagnostics denied by server',async()=>{
   for(const route of ['/health','/branches','/dashboard','/inventory/access','/inventory/dvr-overview','/devices','/devices/'+first+'/channels','/devices/'+first+'/diagnostic-overview','/devices/'+first+'/checks','/devices/'+first+'/recording-checks','/incidents','/incidents/1/events','/incidents/overview','/notifications']){const r=await call(route,view.access_token);assert.equal(r.status,200,route+' '+JSON.stringify(r.body));}
   for(const [route,method] of [['/devices','POST'],['/devices/'+first,'PATCH'],['/devices/'+first+'/diagnostics','POST'],['/monitoring/runtime','POST'],['/target-authorizations','POST'],['/admin/authorizations','POST']])assert.equal((await call(route,view.access_token,{},method)).status,403,route);
   assert.equal((await call('/devices')).status,401);assert.equal(deviceRequests,0);
  });
  await sub('actual admin modules use server authentication; reader cannot access auth SQL or bypass target function',async()=>{
   assert.equal((await call('/inventory/access',admin.access_token)).body.write_enabled,true);
   const r=await call('/devices/'+first,admin.access_token,{name:'DVR simulado editado'},'PATCH');assert.equal(r.status,200,JSON.stringify(r));
   assert.equal((await db.query('SELECT name FROM devices WHERE id=$1',[first])).rows[0].name,'DVR simulado editado');
   await assert.rejects(reader.query('SELECT * FROM monitor_auth.accounts'),e=>e.code==='42501');
   await assert.rejects(reader.query('SELECT * FROM device_credentials'),e=>e.code==='42501');
   await assert.rejects(runtime.query('UPDATE device_target_permissions SET desired_enabled=true'),e=>e.code==='42501');
   await assert.rejects(reader.query('SELECT request_device_target_persistent(NULL,NULL,NULL,NULL,NULL,NULL,NULL,NULL,NULL,NULL,NULL)'),e=>e.code==='42501');
   const denied=await call('/monitoring/runtime',admin.access_token,{enabled:false});assert.equal(denied.status,403);assert.equal(denied.body.category,'PROOF_REJECTED');
  });
  await sub('real target SQL retains validation, critical proof, idempotency and actor validity',async()=>{
   let b=body(),p=await proof(b);await assert.rejects(sql(b,view.access_token,p.proof_token),e=>e.code==='42501');await assert.rejects(sql(b,admin.access_token,p.proof_token,'0'.repeat(64)),e=>e.code==='42501');
   const no=await call('/target-authorizations',admin.access_token,b);assert.equal(no.status,403);
   targetGuardAllowed=false;try{assert.equal((await call('/target-authorizations',admin.access_token,b,'POST',{'X-Auth-Proof':p.proof_token})).status,503);}finally{targetGuardAllowed=true;}
   assert.equal((await call('/target-authorizations?extra=forbidden',admin.access_token,b,'POST',{'X-Auth-Proof':p.proof_token})).status,400);
   const one=await call('/target-authorizations',admin.access_token,b,'POST',{'X-Auth-Proof':p.proof_token});assert.equal(one.status,202,JSON.stringify(one));
   assert.equal((await sql(b,admin.access_token,p.proof_token)).rows[0].r.request_id,b.request_id);
   assert.equal((await runtime.query('SELECT monitor_auth.target_actor_valid($1,$2) ok',[b.request_id,issuer])).rows[0].ok,true);
   const duplicate={...b,port:8443};await assert.rejects(sql(duplicate,admin.access_token,p.proof_token),e=>e.code==='23505');
   b=body(2,'192.0.2.101');p=await proof(b);await assert.rejects(sql(b,admin.access_token,p.proof_token),e=>e.code==='23505');
   b=body(1,'192.0.2.102');p=await proof(b);const invalid={...b,protocol:'http',protection:'https'};await assert.rejects(sql(invalid,admin.access_token,p.proof_token),e=>e.code==='22023');
   const [x,y]=await Promise.all([sql(b,admin.access_token,p.proof_token),sql(b,admin.access_token,p.proof_token)]);assert.equal(x.rows[0].r.request_id,y.rows[0].r.request_id);
   const other=body(3,'192.0.2.103');await assert.rejects(sql(other,admin.access_token,p.proof_token),e=>e.code==='42501');
   const another=await auth.login({username:'modules.it',password,client_id:crypto.randomUUID()}),q=await proof(other,another.access_token);await sql(other,another.access_token,q.proof_token);await auth.logout({refresh_token:another.refresh_token,client_id:(await db.query('SELECT client_id FROM monitor_auth.grants WHERE id=$1',[another.grant_id])).rows[0].client_id});
   assert.equal((await runtime.query('SELECT monitor_auth.target_actor_valid($1,$2) ok',[other.request_id,issuer])).rows[0].ok,false);await assert.rejects(sql(body(),another.access_token,q.proof_token),e=>e.code==='42501');
  });
  await sub('legacy authorization and original target SQL remain operational as fallback',async()=>{
   const aid=crypto.randomUUID(),grant='lpgrant_'+crypto.randomBytes(32).toString('base64url');await db.query("INSERT INTO admin_authorizations(id,token_hash,issuer_hash,client_label,expires_at) VALUES($1,$2,$3,'Lab fallback',now()+interval '1 day')",[aid,hash(grant),issuer]);const issued=await call('/admin/sessions',grant,{confirm:'CREATE_ADMIN_SESSION'});assert.equal(issued.status,200);const legacy=issued.body.session_token;
   assert.equal((await call('/inventory/access',legacy)).body.authenticated,true);
   assert.equal((await call('/devices','lpsession_'+'x'.repeat(43))).status,401);
   const b=body(8,'192.0.2.108');assert.equal((await call('/target-authorizations',legacy,b)).status,202);assert.equal((await runtime.query('SELECT monitor_auth.target_actor_valid($1,$2) ok',[b.request_id,issuer])).rows[0].ok,true);
   const mixed=(await db.query('SELECT id,payload FROM device_target_requests WHERE actor_grant_id IS NOT NULL LIMIT 1')).rows[0];const m=mixed.payload;await assert.rejects(db.query('SELECT request_device_target($1,$2,$3,$4,$5,$6::inet,$7,$8,$9,$10)',[hash(legacy),issuer,mixed.id,m.action,m.branch_number,m.ip_address,m.port,m.protocol,m.protection,m.ca_selector]),e=>e.code==='23505');
  });
  await sub('protected target applier uses both actor types and retains scope/network/snapshot controls with simulated network only',async()=>{
   const fixture=require('../../../backend/test/fixtures/target-control.cjs'),controller=require('../backend/target-controller.cjs'),policy=require('../backend/target-policy.cjs');
   const c=fixture.authority(),net=fixture.fakeNft();c.managedInventory.targetControl.exceptions=[101,102,103,108].map(n=>({branch_number:n===103?3:n===108?8:1,ip_address:'192.0.2.'+n,port:443,protocol:'https'}));
   await assert.rejects(control.query('SELECT * FROM device_credentials'),e=>e.code==='42501');await assert.rejects(control.query('UPDATE device_target_permissions SET desired_enabled=true'),e=>e.code==='42501');
   const client=await control.connect();try{const r=await controller.synchronize(c,{client,allowTestExecution:true,expectedDatabase:'laplata_auth_modules',expectedRole:'authfull_controller',issuerHash:issuer,nft:net.run,fileSystem:fixture.writableFs,statePath:path.join(dir,'target-state.json'),routeCheck:async()=>true,tlsProbe:async()=>true});assert.equal(r.approved,3);assert.equal(r.rejected,1);assert.equal(net.members().length,3);policy.validateSnapshot(c,JSON.parse(fs.readFileSync(path.join(dir,'target-state.json'))));assert.ok(net.commands.every(x=>!x.includes('flush ruleset')));}finally{client.release();}
   assert.equal((await db.query("SELECT count(*)::int n FROM device_target_audit WHERE action LIKE 'applied_%' AND actor_grant_id IS NOT NULL")).rows[0].n,2);
  });
  await sub('target SQL preserves six requests/minute, 64 pending cap, and revocation disables only matching simulated DVR',async()=>{
   await db.query("UPDATE device_target_requests SET requested_at=now()-interval '2 minutes'");
   for(let i=0;i<6;i++){const b=body(1,'192.0.2.'+(120+i)),p=await proof(b);await sql(b,admin.access_token,p.proof_token);}
   const b=body(1,'192.0.2.130'),p=await proof(b);await assert.rejects(sql(b,admin.access_token,p.proof_token),e=>e.code==='54000');
   await db.query("UPDATE device_target_requests SET requested_at=now()-interval '2 minutes'");
   const target=(await db.query('SELECT id,revision FROM device_target_permissions LIMIT 1')).rows[0],gid=admin.grant_id;
   const count=(await db.query("SELECT count(*)::int n FROM device_target_requests WHERE status='pending'")).rows[0].n;
   const ids=[];for(let n=count;n<64;n++){const id=crypto.randomUUID();ids.push(id);await db.query("INSERT INTO device_target_requests(id,target_id,action,target_revision,payload,actor_grant_id,actor_session_hash,issuer_hash,requested_at) VALUES($1,$2,'authorize',$3,'{}',$4,$5,$6,now()-interval '2 minutes')",[id,target.id,target.revision,gid,hash(admin.access_token),issuer]);}
   await assert.rejects(sql(b,admin.access_token,p.proof_token),e=>e.code==='54000');
   await db.query('DELETE FROM device_target_requests WHERE id=ANY($1::uuid[])',[ids]);await db.query("UPDATE device_target_requests SET status='rejected' WHERE status='pending'");
   const device=(await db.query('SELECT host(ip_address) ip,branch_id FROM devices WHERE id=$1',[first])).rows[0];
   const a=body(1,device.ip),q=await proof(a);await sql(a,admin.access_token,q.proof_token);await db.query('UPDATE devices SET enabled=true WHERE id=$1',[first]);
   const revoke={...a,request_id:crypto.randomUUID(),action:'revoke'},rp=await proof(revoke);await sql(revoke,admin.access_token,rp.proof_token);assert.equal((await db.query('SELECT enabled FROM devices WHERE id=$1',[first])).rows[0].enabled,false);
  });
  await sub('SQL function has a non-login owner, pinned search path and resists temporary-table shadowing',async()=>{
   const owner=(await db.query("SELECT r.rolsuper,r.rolcanlogin,p.proconfig FROM pg_proc p JOIN pg_roles r ON r.oid=p.proowner WHERE p.oid='request_device_target_persistent(text,text,uuid,text,integer,inet,integer,text,text,text,text)'::regprocedure")).rows[0];assert.equal(owner.rolsuper,false);assert.equal(owner.rolcanlogin,false);assert.deepEqual(owner.proconfig,['search_path=pg_catalog, public, pg_temp']);
   await assert.rejects(runtime.query("UPDATE monitor_auth.target_binding SET issuer_hash=repeat('0',64)"),e=>e.code==='42501');
   const b=body(65,'192.0.2.165'),p=await proof(b),c=await runtime.connect();try{await c.query('CREATE TEMP TABLE branches(invalid text)');const r=await c.query('SELECT request_device_target_persistent($1,$2,$3::uuid,$4,$5,$6::inet,$7,$8,$9,$10,$11) r',[admin.access_token,issuer,b.request_id,b.action,b.branch_number,b.ip_address,b.port,b.protocol,b.protection,b.ca_selector,p.proof_token]);assert.equal(r.rows[0].r.status,'pending');}finally{await c.query('DROP TABLE IF EXISTS pg_temp.branches');c.release();}
  });
  const profile='lab-'+crypto.randomUUID(),runtimeFile=path.join(dir,'full-runtime.json'),vaultExe=process.env.AUTH_LAB_VAULT_EXE;labProfile=profile;
  fs.writeFileSync(runtimeFile,JSON.stringify({server,caFile:path.join(dir,'tls-cert.pem'),caSha256:hash(ca),vaultExe,vaultSha256:hash(fs.readFileSync(vaultExe)),clientId:crypto.randomUUID(),profile}));
  const captures=path.join(stage,'captures');fs.mkdirSync(captures,{recursive:true});
  async function close(){if(browser){const pages=browser.contexts().flatMap(c=>c.pages());for(const p of pages)await p.evaluate(()=>window.close()).catch(()=>{});await browser.close().catch(()=>{});browser=null;}if(child){const current=child;await new Promise(r=>{if(current.exitCode!==null)return r();const timer=setTimeout(()=>current.kill(),1500);current.once('exit',()=>{clearTimeout(timer);r();});});child=null;}}
  async function open(){const debug=await freePort();child=cp.spawn(path.join(root,'desktop/src-tauri/target/debug/laplata-auth-full-lab.exe'),[],{cwd:stage,windowsHide:true,stdio:'ignore',env:{...process.env,AUTH_LAB_NODE:process.execPath,AUTH_LAB_HOST:path.join(stage,'host.cjs'),AUTH_LAB_RUNTIME:runtimeFile,WEBVIEW2_ADDITIONAL_BROWSER_ARGUMENTS:'--remote-debugging-port='+debug,WEBVIEW2_USER_DATA_FOLDER:path.join(dir,'webview-full')}});for(let i=0;i<100;i++){try{browser=await chromium.connectOverCDP('http://127.0.0.1:'+debug);break;}catch{await new Promise(r=>setTimeout(r,200));}}assert.ok(browser);const page=browser.contexts().flatMap(c=>c.pages())[0];page.on('pageerror',e=>fs.appendFileSync(path.join(stage,'BROWSER-ERRORS.log'),e.message+'\n'));await page.waitForSelector('#persistent-form');return page;}
  await sub('full Tauri modules: viewer, login, navigation, process restart auto login, logout; no device traffic',async()=>{
   let page=await open();await page.waitForFunction(()=>document.querySelector('#auth-status').textContent.includes('Visualización segura'));
   await page.waitForFunction(()=>document.querySelector('#server-status').dataset.state==='connected');
   await page.waitForFunction(()=>document.querySelector('#dashboard-count-dvrs').textContent==='3');
   await page.evaluate(()=>document.querySelector('#server-settings').open=false);
   for(const id of ['dashboard-tab','branches-tab','technical-directory-tab','devices-tab','incidents-tab'])await page.locator('#'+id).click();
   await page.locator('#devices-tab').click();await page.locator('#devices-diagnostics-tab').click();await page.locator('#devices-selected').selectOption(String(first));await page.waitForFunction(()=>document.querySelector('#diagnostic-summary').dataset.checkId!=='');
   assert.equal(await page.locator('#diagnostic-run').isDisabled(),true);assert.equal(await page.locator('#diagnostic-history').isDisabled(),false);await page.locator('#diagnostic-history').click();await page.waitForFunction(()=>document.querySelector('#diagnostic-history-message').textContent.length>0);
   await page.locator('#persistent-user').fill('modules.it');await page.locator('#persistent-password').fill(password);await page.locator('#persistent-form button').click();await page.waitForFunction(()=>document.querySelector('#auth-status').textContent.includes('Administración autenticada'));assert.equal(await page.locator('#persistent-password').inputValue(),'');
   await page.waitForFunction(()=>!document.querySelector('#diagnostic-run').disabled);assert.equal(await page.locator('#devices-selected').inputValue(),String(first));
   const changed=await page.evaluate(async id=>window.__TAURI_INTERNALS__.invoke('auth_lab',{action:'api_request',body:{server:document.querySelector('#backend-url').value,path:'/api/devices/'+id,method:'PATCH',body:{name:'DVR editado mediante host nativo'}}}),first);assert.equal(changed.status,200);assert.equal((await db.query('SELECT name FROM devices WHERE id=$1',[first])).rows[0].name,'DVR editado mediante host nativo');
   for(const width of [1366,960,480]){await page.setViewportSize({width,height:900});await page.screenshot({path:path.join(captures,'modules-'+width+'.png'),fullPage:true});}
   assert.equal(await page.evaluate(()=>JSON.stringify(localStorage).includes('lprefresh_')),false);
   await close();page=await open();await page.waitForFunction(()=>document.querySelector('#auth-status').textContent.includes('Administración autenticada'));
   const response=await page.evaluate(async()=>window.__TAURI_INTERNALS__.invoke('auth_lab',{action:'api_request',body:{server:document.querySelector('#backend-url').value,path:'/api/inventory/access',method:'GET'}}));assert.equal(response.body.write_enabled,true);
   await assert.rejects(page.evaluate(()=>window.__TAURI_INTERNALS__.invoke('auth_lab',{action:'api_request',body:{server:'https://10.0.111.140:9443',path:'/api/devices',method:'GET'}})));
   await page.locator('#persistent-logout').click();await page.waitForFunction(()=>document.querySelector('#auth-status').textContent.includes('Visualización segura'));await assert.rejects(page.evaluate(async id=>window.__TAURI_INTERNALS__.invoke('auth_lab',{action:'api_request',body:{server:document.querySelector('#backend-url').value,path:'/api/devices/'+id,method:'PATCH',body:{name:'forbidden'}}}),first));assert.equal((await db.query('SELECT name FROM devices WHERE id=$1',[first])).rows[0].name,'DVR editado mediante host nativo');
   const recovery='lprecovery_'+crypto.randomBytes(32).toString('base64url'),recoveredPassword='NEW FICTITIOUS full modules recovered password!';await db.query('INSERT INTO monitor_auth.recovery(token_hash,username) VALUES($1,$2)',[hash(recovery),'modules.it']);
   await page.locator('#persistent-login details summary').click();await page.locator('#persistent-recovery [name=username]').fill('modules.it');await page.locator('#persistent-recovery [name=code]').fill(recovery);await page.locator('#persistent-recovery [name=password]').fill(recoveredPassword);await page.locator('#persistent-recovery button').click();await page.waitForFunction(()=>document.querySelector('#auth-message').textContent.includes('Contraseña restablecida'));assert.equal(await page.locator('#persistent-recovery [name=code]').inputValue(),'');await assert.rejects(auth.verify(admin.access_token,{admin:true}));
   await page.locator('#persistent-user').fill('modules.it');await page.locator('#persistent-password').fill(recoveredPassword);await page.locator('#persistent-form button').click();await page.waitForFunction(()=>document.querySelector('#auth-status').textContent.includes('Administración autenticada'));await page.locator('#persistent-logout').click();await page.waitForFunction(()=>document.querySelector('#auth-status').textContent.includes('Visualización segura'));await close();assert.equal(deviceRequests,0);
  });
  const counts=(await db.query('SELECT (SELECT count(*)::int FROM checks) checks,(SELECT count(*)::int FROM incidents) incidents,(SELECT count(*)::int FROM incident_events) events,(SELECT count(*)::int FROM device_monitoring) schedules')).rows[0];assert.deepEqual(counts,{checks:3,incidents:2,events:2,schedules:0});
  fs.writeFileSync(path.join(stage,'MODULES.json'),JSON.stringify({database:'isolated schema 020',migrations:migrations.length,legacyFunctionBeforeSha256:hash(legacyBefore),legacyCompatibility:'preserved; NULL-safe mixed-actor comparison',counts,deviceRequests,monitorStarted:false,productionContact:false},null,2));
 }finally{if(browser)await browser.close().catch(()=>{});if(child)child.kill();if(api)await new Promise(r=>api.close(r));if(runtime)await runtime.end();if(reader)await reader.end();if(control)await control.end();await db.end();if(labProfile){const r=cp.spawnSync(process.env.AUTH_LAB_VAULT_EXE,[],{input:JSON.stringify({profile:labProfile,action:'clear'}),encoding:'utf8',windowsHide:true,timeout:5000});if(r.status!==0)throw Error('LAB_DPAPI_CLEANUP_FAILED');}}
};

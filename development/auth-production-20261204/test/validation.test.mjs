import test from 'node:test';import assert from 'node:assert/strict';import fs from 'node:fs';import path from 'node:path';import https from 'node:https';import {spawnSync} from 'node:child_process';import {randomUUID,randomBytes,X509Certificate} from 'node:crypto';import pg from 'pg';
import {createAuthService} from '../backend/service.js';import {passwordHash,hash} from '../backend/crypto.js';import {migrateCandidate} from '../backend/migration.js';import {createInitialProvisioner} from '../backend/provision.js';import {authRoleSql} from '../backend/roles.js';import {clientAdmission} from '../backend/admission.js';
import {backupRestore} from './backup.mjs';
import {createCmsDelivery} from '../backend/cms-delivery.js';
import {createPersistentSession} from '../../persistent-auth-20261202/client/persistent-session.js';
const dir=process.env.AUTH_CANDIDATE_DIR,port=Number(process.env.AUTH_CANDIDATE_PORT),root=path.resolve(import.meta.dirname,'../../..'),stage=path.dirname(import.meta.dirname);
if(!dir||!Number.isInteger(port)||port===5432||!path.basename(dir).startsWith('laplata-auth-production-'))throw Error('DISPOSABLE_LAB_REQUIRED');
const pool=(user='auth_lab',db='laplata_auth_candidate')=>new pg.Pool({host:'127.0.0.1',port,user,database:db,max:2,connectionTimeoutMillis:1000,statement_timeout:5000});
const owner=pool(),roles=Object.fromEntries(['runtime','bootstrap','reader','owner','controller','backup'].map(k=>[k,'laplata_auth_'+k]));
const openssl=process.platform==='win32'?'C:/Program Files/Git/mingw64/bin/openssl.exe':'openssl';
const cms=(args,input)=>{const r=spawnSync(openssl,args,{input,windowsHide:true,timeout:10000,maxBuffer:1024*1024});if(r.status!==0)throw Error('CMS_LAB_FAILED');return r.stdout;};
const decrypt=bytes=>JSON.parse(cms(['cms','-decrypt','-binary','-inform','DER','-recip',path.join(dir,'recipient.pem'),'-inkey',path.join(dir,'recipient.key')],bytes));
const policy=JSON.parse(fs.readFileSync(path.join(stage,'MIGRATION-POLICY.json')));
test('production authentication candidate; isolated SQL, HTTPS, encrypted recovery and rollback',async t=>{
 let runtime,bootstrap,reader,server,api,auth,oldApp;const started=performance.now();let deviceRequests=0,account,password='Lab only '+randomBytes(24).toString('base64url'),initialCodes,newCodes,admin,op,prepared;
 const recipientSha256=hash(cms(['x509','-in',path.join(dir,'recipient.pem'),'-outform','DER']));
 const delivery={recipientSha256,seal:async value=>cms(['cms','-encrypt','-binary','-aes256','-outform','DER',path.join(dir,'recipient.pem')],Buffer.from(JSON.stringify(value)))};
 try{
  const identity=(await owner.query("SELECT current_database() db,current_setting('data_directory') dir")).rows[0];assert.equal(identity.db,'laplata_auth_candidate');assert.equal(path.resolve(identity.dir).toLowerCase(),path.resolve(dir,'pg').toLowerCase());
  await owner.query('CREATE TABLE schema_migrations(name text PRIMARY KEY,checksum char(64) NOT NULL,applied_at timestamptz DEFAULT now())');
  for(const f of policy.baseline){await owner.query(fs.readFileSync(path.join(root,'database/migrations',f.name),'utf8'));await owner.query('INSERT INTO schema_migrations(name,checksum) VALUES($1,$2)',[f.name,f.checksum]);}
  await owner.query("INSERT INTO branches(number,name) VALUES(1,'Sucursal ficticia 01'); INSERT INTO devices(branch_id,name,device_type,ip_address,port,protocol,enabled) SELECT id,'Simulado','dvr','192.0.2.1',443,'https',false FROM branches WHERE number=1");
  const baseline=JSON.stringify((await owner.query('SELECT * FROM devices ORDER BY id')).rows);
  if(process.platform==='linux')await t.test('Linux CMS adapter encrypts to approved public recipient using pipes only',async()=>{
   const cert=fs.readFileSync(path.join(dir,'recipient.pem'));assert.throws(()=>createCmsDelivery({certificate:cert,expectedRecipientSha256:'0'.repeat(64)}),/RECIPIENT_REJECTED/);
   const value={codes:['FICTITIOUS_PIPE_TEST_ONLY']},adapter=createCmsDelivery({certificate:cert,expectedRecipientSha256:recipientSha256});assert.deepEqual(decrypt(await adapter.seal(value)),value);
  });
  const options={databaseName:'laplata_auth_candidate',expectedSha256:policy.sha256,expectedPolicySha256:hash(fs.readFileSync(path.join(stage,'MIGRATION-POLICY.json'))),verifyAttestations:async()=>{}}; // Fixture only; NOT guardian attestation.
  await t.test('exact ledger and external security/integrity gate cannot be bypassed',async()=>{
   await assert.rejects(migrateCandidate(owner,{...options,expectedSha256:'0'.repeat(64)}),/PROTECTED/);
   await assert.rejects(migrateCandidate(owner,{...options,verifyAttestations:async()=>{throw Error('GUARDIAN_FIXTURE_DENIED');}}),/GUARDIAN_FIXTURE_DENIED/);
   await owner.query("UPDATE schema_migrations SET checksum=repeat('0',64) WHERE name=$1",[policy.baseline[0].name]);await assert.rejects(migrateCandidate(owner,options),/EXACT_020/);await owner.query('UPDATE schema_migrations SET checksum=$2 WHERE name=$1',[policy.baseline[0].name,policy.baseline[0].checksum]);
   await assert.rejects(migrateCandidate(owner,{...options,databaseName:'wrong'}),/DATABASE_IDENTITY/);assert.equal((await owner.query("SELECT to_regnamespace('monitor_auth') ns")).rows[0].ns,null);
  });
  await t.test('020 to 021 is atomic, preserves inventory and refuses repeated migration',async()=>{await migrateCandidate(owner,options);assert.equal(JSON.stringify((await owner.query('SELECT * FROM devices ORDER BY id')).rows),baseline);assert.equal((await owner.query('SELECT count(*)::int n FROM schema_migrations')).rows[0].n,21);await assert.rejects(migrateCandidate(owner,options),/EXACT_020/);});
  for(const [key,name] of Object.entries(roles))await owner.query('CREATE ROLE '+name+' '+(key==='owner'?'NOLOGIN':'LOGIN')+' NOSUPERUSER NOCREATEDB NOCREATEROLE NOREPLICATION NOBYPASSRLS');
  await owner.query(authRoleSql(roles));runtime=pool(roles.runtime);bootstrap=pool(roles.bootstrap);reader=pool(roles.reader);
  const provision=createInitialProvisioner({pool:bootstrap,verifyProtectedContext:async()=>{},delivery}); // Isolated operator fixture.
  const dummy=await passwordHash('Dummy isolated '+randomBytes(24).toString('base64url'));
  auth=createAuthService({pool:runtime,serverId:'candidate-lab',wrappingKey:randomBytes(32),dummyPasswordHash:dummy,recoveryDelivery:delivery});
  await t.test('single disabled initial account, encrypted custody ACK, no runtime signup',async()=>{
   account=await provision.prepare('soporte.it',password);const initialPacket=decrypt(Buffer.from(account.ciphertext,'base64'));initialCodes=initialPacket.codes;account.custody_ack=initialPacket.custody_ack;
   await assert.rejects(auth.login({username:'soporte.it',password,client_id:randomUUID()}),/LOGIN_REJECTED/);
   await assert.rejects(provision.prepare('other.it',password),/ALREADY_EXISTS/);
   await assert.rejects(provision.activate({...account,cipher_sha256:'0'.repeat(64)}),/CUSTODY_ACK/);
   await provision.activate(account);admin=await auth.login({username:'soporte.it',password,client_id:randomUUID()});
   await assert.rejects(runtime.query("INSERT INTO monitor_auth.accounts(username,password_hash) VALUES('other.it','x')"),e=>e.code==='42501');
   await assert.rejects(owner.query("INSERT INTO monitor_auth.accounts(username,password_hash) VALUES('other.it','x')"),e=>e.code==='23505');
   await assert.rejects(runtime.query('UPDATE monitor_auth.accounts SET enabled=false'),e=>e.code==='42501');
  });
  const proof=async(stage,operationId=op)=>auth.reauthenticate(admin.access_token,{password,action:'recovery_change',payload_hash:hash(JSON.stringify([stage,operationId]))});
  await t.test('replenishment requires a fresh action-bound one-use password proof',async()=>{
   op=randomUUID();await assert.rejects(auth.prepareRecovery(admin.access_token,{operation_id:op,proof_token:'invalid'}),/PROOF_REJECTED/);
   const p=await proof('activate');await assert.rejects(auth.prepareRecovery(admin.access_token,{operation_id:op,proof_token:p.proof_token}),/PROOF_REJECTED/);
   const right=await proof('prepare');prepared=await auth.prepareRecovery(admin.access_token,{operation_id:op,proof_token:right.proof_token});
   await assert.rejects(auth.prepareRecovery(admin.access_token,{operation_id:op,proof_token:right.proof_token}),/PROOF_REJECTED/);
   const packet=decrypt(Buffer.from(prepared.ciphertext,'base64'));newCodes=packet.codes;prepared.custody_ack=packet.custody_ack;assert.equal(newCodes.length,8);
   const state=JSON.stringify((await owner.query('SELECT * FROM monitor_auth.recovery_batches')).rows)+JSON.stringify(prepared);for(const code of newCodes)assert.equal(state.includes(code),false);
   assert.equal((await owner.query('SELECT count(*)::int n FROM monitor_auth.recovery WHERE used_at IS NULL')).rows[0].n,8);
   assert.equal((await owner.query('SELECT token_hash FROM monitor_auth.recovery WHERE token_hash=$1',[hash(newCodes[0])])).rowCount,0);
  });
  await t.test('bad custody receipt cannot replace codes; concurrent activation has one winner',async()=>{
   const missing=await proof('activate');await assert.rejects(auth.activateRecovery(admin.access_token,{...prepared,custody_ack:undefined,proof_token:missing.proof_token}),/CUSTODY/);
   const p=await proof('activate');await assert.rejects(auth.activateRecovery(admin.access_token,{...prepared,proof_token:p.proof_token,cipher_sha256:'0'.repeat(64)}),/CUSTODY/);
   const p2=await proof('activate');const results=await Promise.allSettled([auth.activateRecovery(admin.access_token,{...prepared,proof_token:p.proof_token}),auth.activateRecovery(admin.access_token,{...prepared,proof_token:p2.proof_token})]);assert.equal(results.filter(x=>x.status==='fulfilled').length,1);
   assert.equal((await owner.query('SELECT count(*)::int n FROM monitor_auth.recovery WHERE used_at IS NULL')).rows[0].n,8);
   assert.equal((await owner.query('SELECT count(*)::int n FROM monitor_auth.recovery WHERE used_at IS NOT NULL')).rows[0].n,8);
   assert.equal((await owner.query('SELECT ciphertext FROM monitor_auth.recovery_batches WHERE id=$1',[op])).rows[0].ciphertext,null);
  });
  await t.test('consumed/retired codes stay unusable; recovery revokes sessions and cancels pending delivery',async()=>{
   await assert.rejects(auth.recover({username:'soporte.it',recovery_code:initialCodes[0],new_password:password}),/RECOVERY_REJECTED/);
   op=randomUUID();prepared=await auth.prepareRecovery(admin.access_token,{operation_id:op,proof_token:(await proof('prepare')).proof_token});
   const response=await auth.recover({username:'soporte.it',recovery_code:newCodes[0],new_password:password});assert.equal(response.recovery_replenishment_required,true);
   await assert.rejects(auth.verify(admin.access_token,{admin:true}),/SESSION_REJECTED/);
   await assert.rejects(auth.recover({username:'soporte.it',recovery_code:newCodes[0],new_password:password}),/RECOVERY_REJECTED/);
   assert.equal((await owner.query('SELECT state FROM monitor_auth.recovery_batches WHERE id=$1',[op])).rows[0].state,'expired');
   admin=await auth.login({username:'soporte.it',password,client_id:randomUUID()});op=randomUUID();prepared=await auth.prepareRecovery(admin.access_token,{operation_id:op,proof_token:(await proof('prepare')).proof_token});await auth.activateRecovery(admin.access_token,{...prepared,custody_ack:decrypt(Buffer.from(prepared.ciphertext,'base64')).custody_ack,proof_token:(await proof('activate')).proof_token});
   assert.equal((await owner.query('SELECT count(*)::int n FROM monitor_auth.recovery WHERE used_at IS NULL')).rows[0].n,8);
  });
  await t.test('failed encryption rolls back without consuming proof or changing valid codes',async()=>{
   const bad=createAuthService({pool:runtime,serverId:'candidate-lab',wrappingKey:randomBytes(32),dummyPasswordHash:dummy,recoveryDelivery:{...delivery,seal:async()=>{throw Error('DELIVERY_FAILED');}}});
   op=randomUUID();const p=await proof('prepare'),before=JSON.stringify((await owner.query('SELECT * FROM monitor_auth.recovery ORDER BY token_hash')).rows);
   await assert.rejects(bad.prepareRecovery(admin.access_token,{operation_id:op,proof_token:p.proof_token}),/DELIVERY_FAILED/);
   assert.equal(JSON.stringify((await owner.query('SELECT * FROM monitor_auth.recovery ORDER BY token_hash')).rows),before);
   assert.equal((await owner.query('SELECT used_at FROM monitor_auth.proofs WHERE token_hash=$1',[hash(p.proof_token)])).rows[0].used_at,null);
  });
  await t.test('SQL roles keep reader, bootstrap, runtime and backup responsibilities separate',async()=>{
   for(const table of ['accounts','grants','sessions','recovery','recovery_batches','initial_provision'])await assert.rejects(reader.query('SELECT * FROM monitor_auth.'+table),e=>e.code==='42501');
   await assert.rejects(bootstrap.query("UPDATE public.devices SET name='wrong'"),e=>e.code==='42501');await assert.rejects(runtime.query('DELETE FROM monitor_auth.audit'),e=>e.code==='42501');
   const backup=pool(roles.backup);try{assert.ok((await backup.query('SELECT count(*) n FROM monitor_auth.recovery')).rowCount);}finally{await backup.end();}
   const audit=JSON.stringify((await owner.query('SELECT * FROM monitor_auth.audit')).rows);assert.equal(audit.includes(password),false);for(const code of [...initialCodes,...newCodes])assert.equal(audit.includes(code),false);
  });
  await t.test('real destination SQL runs as restricted NOLOGIN owner and revocation invalidates pending actor',async()=>{
   const issuer=hash('fictitious-target-issuer');await owner.query('INSERT INTO monitor_auth.target_binding(server_id,issuer_hash) VALUES($1,$2)',['candidate-lab',issuer]);
   const id=randomUUID(),clientId=randomUUID(),a=await auth.login({username:'soporte.it',password,client_id:clientId});
   const payload=['authorize',1,'192.0.2.55',443,'https','https','system'];
   const proof=await auth.reauthenticate(a.access_token,{password,action:'target_authorization',payload_hash:hash(JSON.stringify(payload))});
   const args=[a.access_token,issuer,id,...payload,proof.proof_token];
   const result=await runtime.query('SELECT request_device_target_persistent($1,$2,$3::uuid,$4,$5::int,$6::inet,$7::int,$8,$9,$10,$11) r',args);assert.equal(result.rows[0].r.status,'pending');
   assert.equal((await runtime.query('SELECT monitor_auth.target_actor_valid($1,$2) valid',[id,issuer])).rows[0].valid,true);
   await auth.logout({refresh_token:a.refresh_token,client_id:clientId});assert.equal((await runtime.query('SELECT monitor_auth.target_actor_valid($1,$2) valid',[id,issuer])).rows[0].valid,false);
   const functionOwner=(await owner.query("SELECT r.rolname,r.rolsuper,r.rolcanlogin FROM pg_proc p JOIN pg_roles r ON r.oid=p.proowner WHERE p.proname='request_device_target_persistent'")).rows[0];assert.equal(functionOwner.rolname,roles.owner);assert.equal(functionOwner.rolsuper,false);assert.equal(functionOwner.rolcanlogin,false);
  });
  await t.test('mTLS admission requires verified, pinned, non-revoked identity; UUID/origin not enough',async()=>{
   const pin='a'.repeat(64),admit=clientAdmission([{sha256:pin,mode:'production',revoked:false}]);
   const req={socket:{encrypted:true,authorized:true,getPeerCertificate:()=>({fingerprint256:pin,valid_to:'Dec 31 2030 GMT'})}};assert.equal(admit(req).mode,'production');req.socket.authorized=false;assert.equal(admit(req),null);req.socket.authorized=true;
   assert.equal(clientAdmission([{sha256:pin,mode:'production',revoked:true}])(req),null);assert.equal(admit({socket:{encrypted:true}}),null);
  });
  // Only test fixtures suppress dotenv; candidate application itself never overrides it.
  const dotenv=(await import('dotenv')).default;dotenv.config=()=>({parsed:{}});
  const {createAuthenticatedApplication}=await import('../backend/application.js');const {createInventoryAdmin}=await import('../../../backend/src/inventory/admin.js');
  const legacyKey=randomBytes(32).toString('base64url'),legacy=createInventoryAdmin({tokenHash:hash(legacyKey),production:true});
  // Existing inventory runtime fixture; auth runtime is always the least-privilege separate pool.
  const {createDiagnosticService}=await import('../../../backend/src/diagnostics/service.js');
  const noDevice=()=>{deviceRequests++;throw Error('NO_DEVICE_QUERIES_ALLOWED');};
  const diagnostics=createDiagnosticService(owner,{targets:()=>[],discoveryTargets:()=>[],transportFactory:noDevice,runAdapter:noDevice,runRecordingAdapter:noDevice,securityCheck:async()=>{}});
  const tlsCert=fs.readFileSync(path.join(dir,'tls-cert.pem')),tlsKey=fs.readFileSync(path.join(dir,'tls-key.pem'));const admit=clientAdmission([{sha256:hash(new X509Certificate(tlsCert).raw),mode:'production',revoked:false}]);
  let mode='production';const optionsApp={database:owner,authPool:runtime,server:'candidate-lab',wrappingKey:randomBytes(32),dummyPasswordHash:dummy,recoveryDelivery:delivery,issuerHash:hash(legacyKey),legacy,targetAuthority:async()=>({}),targetSecurityCheck:async()=>{throw Error('GUARDIAN_REQUIRED');},trustedClient:req=>admit(req)?{mode}:null,diagnosticService:diagnostics};
  server=https.createServer({key:tlsKey,cert:tlsCert,ca:tlsCert,requestCert:true,rejectUnauthorized:false});await new Promise(r=>server.listen(0,'127.0.0.1',r));
  const serverOrigin='https://127.0.0.1:'+server.address().port;
  api=await createAuthenticatedApplication({...optionsApp,server:serverOrigin});server.on('request',api.app);
  const call=(route,token,body,method=body?'POST':'GET',certificate=true)=>new Promise((resolve,reject)=>{const data=body?Buffer.from(JSON.stringify(body)):null;const r=https.request('https://127.0.0.1:'+server.address().port+'/api'+route,{method,ca:tlsCert,...(certificate?{cert:tlsCert,key:tlsKey}:{}),rejectUnauthorized:true,headers:{...(token?{Authorization:'Bearer '+token}:{}),...(data?{'Content-Type':'application/json'}:{})}},res=>{let data='';res.on('data',b=>data+=b);res.on('end',()=>{try{resolve({status:res.statusCode,body:JSON.parse(data)});}catch{reject(Error('INVALID_JSON'));}});});r.on('error',reject);r.end(data);});
  await t.test('real application composition preserves legacy and limits viewer to stored GET routes',async()=>{
   assert.equal((await call('/auth/viewer?client_id='+randomUUID(),null,null,'GET',false)).status,403);
   assert.equal((await call('/inventory/access',legacyKey,null,'GET',false)).body.authenticated,true);
   const view=(await call('/auth/viewer?client_id='+randomUUID())).body;for(const route of ['/branches','/devices','/inventory/access','/incidents','/devices/1/diagnostic-overview','/devices/1/checks','/devices/1/recording-checks'])assert.equal((await call(route,view.access_token)).status,200,route);
   assert.equal((await call('/devices',view.access_token,{})).status,403);assert.equal((await call('/devices/1/diagnostics',view.access_token,{})).status,403);
   const logged=await call('/auth/login',null,{username:'soporte.it',password,client_id:randomUUID()});assert.equal(logged.status,200);
   mode='viewer';try{assert.equal((await call('/devices/1',logged.body.access_token,{name:'wrong'},'PATCH')).status,403);assert.equal((await call('/auth/login',null,{username:'soporte.it',password,client_id:randomUUID()})).status,403);}finally{mode='production';}
   assert.equal((await call('/inventory/access',legacyKey)).body.authenticated,true);
   assert.equal((await call('/devices')).status,401);assert.equal(deviceRequests,0);
  });
  await t.test('legacy backend opens retained 021 schema without auth deployment and preserves data',async()=>{
   const {createApp}=await import('../../../backend/src/app.js');oldApp=createApp({database:owner,inventoryAdmin:createInventoryAdmin({tokenHash:hash(legacyKey),production:true}),diagnosticService:diagnostics});assert.ok(oldApp);
   assert.equal(JSON.stringify((await owner.query('SELECT * FROM devices ORDER BY id')).rows),baseline);
   assert.equal((await owner.query('SELECT count(*)::int n FROM monitor_auth.accounts')).rows[0].n,1);
  });
  await t.test('persistent client protocol restores across new objects, renews and logs out against new core',async()=>{
   const clientId=randomUUID();let memory=null;const profile='lab-'+randomUUID();
   const vaultExe=process.platform==='win32'?path.join(process.env.LOCALAPPDATA,'LaPlataMonitorLabs/persistent-auth-20261202-target/debug/laplata-persistent-auth-vault-lab.exe'):null;
   const native=(action,value)=>{const r=spawnSync(vaultExe,[],{input:JSON.stringify({profile,action,value}),encoding:'utf8',windowsHide:true,timeout:5000});if(r.status!==0)throw Error('LAB_DPAPI_FAILED');return JSON.parse(r.stdout);};
   const vault=process.platform==='win32'?{read:async()=>native('read'),write:async value=>native('write',{...value,version:1}),clear:async()=>native('clear')}:{read:async()=>memory,write:async value=>{memory=structuredClone(value);},clear:async()=>{memory=null;}};
   const request=async(route,body,bearer,method)=>{const r=await call('/auth'+route,bearer,body,method);if(r.status!==200)throw Error(r.body.category);return r.body;};
   const make=()=>createPersistentSession({server:serverOrigin,clientId,vault,request,allowAdministration:true});
   try{let client=make();await client.login('soporte.it',password);const old=await client.authorize();client=make();assert.equal((await client.restore()).authenticated,true);assert.equal((await api.auth.verify(await client.authorize(),{admin:true})).kind,'admin');
    await client.logout();await assert.rejects(api.auth.verify(old,{admin:true}));assert.equal((await make().restore()).authenticated,false);
   }finally{await vault.clear();}
  });
  await t.test('CMS streaming backup restores every table, row and sequence from the same snapshot',async()=>{
   const restored=pool('auth_lab','laplata_auth_restored');try{const receipt=await backupRestore({owner,restored,port,dir});fs.writeFileSync(path.join(stage,'RESTORE.json'),JSON.stringify(receipt,null,2));}finally{await restored.end();}
  });
  fs.writeFileSync(path.join(stage,'METRICS.json'),JSON.stringify({durationMs:performance.now()-started,nodeMaxRssBytes:process.resourceUsage().maxRSS*1024,productionContact:false,additionalDeviceRequests:deviceRequests,guardian:'injected denial fixture only; native protected rehearsal pending'},null,2));
 }finally{if(server)await new Promise(r=>server.close(r));await Promise.all([runtime?.end(),bootstrap?.end(),reader?.end(),owner.end()]);}
});

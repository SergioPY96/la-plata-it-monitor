import test from 'node:test';
import assert from 'node:assert/strict';
import {mkdtemp,writeFile,mkdir,rm,readFile} from 'node:fs/promises';
import os from 'node:os';
import path from 'node:path';
import {spawnSync} from 'node:child_process';
import https from 'node:https';
import express from 'express';
import {createHash} from 'node:crypto';
import {fileURLToPath} from 'node:url';
import {loadServiceEnvironment} from '../src/windows-service/environment.js';
import {startServiceBackend,serviceLogger} from '../src/windows-service/runtime.js';
import {createInventoryAdmin} from '../src/inventory/admin.js';
import {branchesCors} from '../src/middleware/branches-cors.js';
const cert=await readFile(new URL('./fixtures/service-test-cert.pem',import.meta.url)),key=await readFile(new URL('./fixtures/service-test-key.pem',import.meta.url));
const token='s'.repeat(43),allowedOrigins=['https://tauri.localhost'];
export function requestService(server,route='/api/service/health',{auth=token,origin='https://tauri.localhost',ca=cert}={}){
 return new Promise((resolve,reject)=>{const req=https.get({hostname:'127.0.0.1',port:server.address().port,path:route,ca,headers:{...(auth?{Authorization:'Bearer '+auth}:{}),...(origin?{Origin:origin}:{})}},res=>{let body='';res.on('data',s=>body+=s);res.on('end',()=>resolve({status:res.statusCode,body,headers:res.headers}));});req.on('error',reject);});
}
export function secureFixture(app){return {createApp:()=>app,getServerConfig:()=>({host:'127.0.0.1',port:0}),getTlsOptions:()=>({cert,key,minVersion:'TLSv1.2'}),securityCheck:async()=>{},inventoryAdmin:createInventoryAdmin({tokenHash:createHash('sha256').update(token).digest('hex'),production:true}),branchesCors,allowedOrigins};}
test('logs de servicio con lista cerrada; no serializan mensajes/stack/secretos',()=>{
 const lines=[],log=serviceLogger(line=>lines.push(JSON.parse(line)));log('service_fatal',{reason:'PRIVATE_PASSWORD',stack:'PRIVATE_IP',password:'PRIVATE_PASSWORD'});log('readiness_changed',{ready:false,reason:'database_unavailable',scheduler_status:'blocked'});assert.equal(lines.length,2);assert.doesNotMatch(JSON.stringify(lines),/PRIVATE|password|stack/);assert.equal(lines[1].reason,'database_unavailable');
});
test('entorno externo: no hereda secretos operativos, rechaza código/.env/variables ejecutables y errores sanitizados',async()=>{
 const dir=await mkdtemp(path.join(os.tmpdir(),'laplata-service-config-')),release=path.join(dir,'release'),privateRoot=path.join(dir,'private');
 try{await mkdir(release);await mkdir(privateRoot);const external=path.join(privateRoot,'backend.env'),config=path.join(privateRoot,'service.json');await writeFile(config,JSON.stringify({environmentFile:external}));
  const secret=path.join(privateRoot,'fake.key');await writeFile(secret,Buffer.alloc(32));
  const values={NODE_ENV:'production',HOST:'127.0.0.1',PORT:'3443',PGHOST:'127.0.0.1',PGPORT:'5432',PGDATABASE:'fake_service',PGUSER:'fake',PGPASSWORD:'SIMULATED_ONLY',PGSSL:'false',CORS_ALLOWED_ORIGINS:'https://tauri.localhost',TLS_CERT_FILE:secret,TLS_KEY_FILE:secret,INVENTORY_ADMIN_TOKEN_SHA256:'a'.repeat(64),ISAPI_CREDENTIAL_KEY_FILE:secret};
  const save=async extra=>writeFile(external,Object.entries({...values,...extra}).map(([k,v])=>k+'='+v).join('\n'));
  await save();const loaded=await loadServiceEnvironment(config,release);assert.equal(loaded.PGPASSWORD,'SIMULATED_ONLY');assert.equal(loaded.ISAPI_ALLOWED_TARGETS,'[]');
  await save({ISAPI_CHANNEL_EVIDENCE_ENABLED:'true',ISAPI_CHANNEL_EVIDENCE_UNTIL:new Date(Date.now()+3600000).toISOString()});assert.equal((await loadServiceEnvironment(config,release)).ISAPI_CHANNEL_EVIDENCE_ENABLED,'true');await save({ISAPI_CHANNEL_EVIDENCE_ENABLED:'true',ISAPI_CHANNEL_EVIDENCE_UNTIL:'2020-01-01T00:00:00Z'});assert.equal((await loadServiceEnvironment(config,release)).ISAPI_CHANNEL_EVIDENCE_UNTIL,'2020-01-01T00:00:00Z');for(const extra of [{ISAPI_CHANNEL_EVIDENCE_ENABLED:'yes'},{ISAPI_CHANNEL_EVIDENCE_ENABLED:'true'},{ISAPI_CHANNEL_EVIDENCE_ENABLED:'true',ISAPI_CHANNEL_EVIDENCE_UNTIL:'bad'},{ISAPI_CHANNEL_EVIDENCE_ENABLED:'true',ISAPI_CHANNEL_EVIDENCE_UNTIL:new Date(Date.now()+86400000+60000).toISOString()}]){await save(extra);await assert.rejects(()=>loadServiceEnvironment(config,release));}
  for(const invalid of [{NODE_ENV:'development'},{NODE_OPTIONS:'--inspect'},{PGHOST:'203.0.113.1',PGSSL:'false'},{PORT:'0'},{TLS_CERT_FILE:''},{INVENTORY_ADMIN_TOKEN_SHA256:'PRIVATE'}]){await save(invalid);await assert.rejects(()=>loadServiceEnvironment(config,release),e=>e.category==='service_configuration'&&!/PRIVATE|SIMULATED/.test(e.message));}
  await save();await writeFile(path.join(release,'.env'),'PRIVATE');await assert.rejects(()=>loadServiceEnvironment(config,release));await rm(path.join(release,'.env'));await assert.rejects(()=>loadServiceEnvironment(path.join(dir,'absent.json'),release));
 }finally{await rm(dir,{recursive:true,force:true});}
});
test('servicio HTTPS: salud autenticada y CORS, sin consultas ISAPI ni detalles privados; cierre idempotente',async()=>{
 let dbDown=false,keyDown=false,stops=0,ends=0,queries=0;const lines=[],app=express();app.get('/api/health',(_req,res)=>res.json({status:'ok'}));
 app.locals.database={query:async()=>{queries++;if(dbDown)throw Error('PRIVATE_SQL');},end:async()=>ends++};app.locals.monitoring={start:async()=>{},stop:async()=>stops++,getRuntime:async()=>({status:'disabled',enabled:false,active:false})};
 const deps=secureFixture(app);deps.securityCheck=async()=>{if(keyDown)throw Object.assign(Error('PRIVATE_KEY'),{category:'credentials_unavailable'});};const runtime=await startServiceBackend({dependencies:deps,log:serviceLogger(s=>lines.push(s)),heartbeatMs:15});
 try{
  assert.equal((await requestService(runtime.server)).status,200);assert.equal((await requestService(runtime.server,'/api/health',{auth:''})).status,200);assert.equal((await requestService(runtime.server,'/api/service/health',{auth:''})).status,401);assert.equal((await requestService(runtime.server,'/api/service/health',{origin:'https://evil.example'})).status,403);assert.equal((await requestService(runtime.server,'/api/service/health?enabled=true')).status,400);
  await assert.rejects(()=>requestService(runtime.server,'/api/service/health',{ca:null})); // No se desactiva la validación TLS.
  dbDown=true;let state=await requestService(runtime.server);assert.equal(state.status,503);assert.match(state.body,/database_unavailable/);dbDown=false;keyDown=true;state=await requestService(runtime.server);assert.equal(state.status,503);assert.match(state.body,/credentials_unavailable/);keyDown=false;assert.equal((await requestService(runtime.server)).status,200);assert.ok(queries>0);assert.doesNotMatch(lines.join('')+(state.body),/PRIVATE|password|203\.0/);
 }finally{const results=await Promise.all([runtime.stop(),runtime.stop()]);assert.ok(results.every(Boolean));assert.equal(stops,1);assert.equal(ends,1);}
});
test('servicio rechaza HTTP/configuración TLS inválida sin iniciar el programador',async()=>{
 const app=express();let starts=0;app.locals.database={end:async()=>{}};app.locals.monitoring={start:async()=>starts++,stop:async()=>{}};const deps=secureFixture(app);deps.getTlsOptions=()=>undefined;await assert.rejects(()=>startServiceBackend({dependencies:deps,log:()=>{}}),e=>e.category==='service_configuration');assert.equal(starts,0);
});
test('plazo de parada termina conexiones sin cambiar el consentimiento persistido',async()=>{
 const app=express(),logs=[];app.locals.database={query:async()=>{},end:async()=>{}};app.locals.monitoring={start:async()=>{},stop:()=>new Promise(()=>{}),getRuntime:async()=>({status:'paused'})};
 const runtime=await startServiceBackend({dependencies:secureFixture(app),log:e=>logs.push(e),stopTimeoutMs:20});assert.equal(await runtime.stop(),false);assert.ok(logs.includes('service_stop_timeout'));
});
test('PowerShell: parser y Plan sin SCM, sin elevación, sin cambios ni ejecutables externos',{skip:process.platform!=='win32'},()=>{
 const deployment=fileURLToPath(new URL('../../deployment/windows/',import.meta.url));
 const code=String.raw`$ErrorActionPreference='Stop'
$base=$env:TEST_SERVICE_DEPLOYMENT
foreach($file in (Get-ChildItem -LiteralPath $base -Recurse | Where-Object Extension -in @('.ps1','.psm1'))){$e=$null;$t=$null;[Management.Automation.Language.Parser]::ParseFile($file.FullName,[ref]$t,[ref]$e)|Out-Null;if($e.Count){throw 'Parser'}}
Import-Module (Join-Path $base 'ServiceTools.psm1') -Force
function Get-Service {throw 'SCM must not be called'}
function Get-CimInstance {throw 'SCM must not be called'}
$plan=& (Join-Path $base 'Manage-Service.ps1') -Action Plan -ServiceRoot C:\Stage65\service -ReleaseRoot C:\Stage65\release -NodePath 'C:\Program Files\nodejs\node.exe' -ConfigFile C:\Stage65\private\service.json -LogRoot C:\Stage65\logs
$xml=[xml]$plan.Xml
if($plan.ChangesApplied -ne $false -or $xml.service.serviceaccount.user -ne 'LocalService' -or $xml.service.onfailure[-1].action -ne 'none'){throw 'Unsafe plan'}
foreach($bad in @('\\server\share','C:\','C:\bad%PATH%')){$failed=$false;try{Resolve-ServicePath $bad|Out-Null}catch{$failed=$true};if(!$failed){throw 'Unsafe path'}}
'PLAN_OK'`;
 const result=spawnSync('powershell.exe',['-NoProfile','-NonInteractive','-Command','-'],{input:code,encoding:'utf8',env:{...process.env,TEST_SERVICE_DEPLOYMENT:deployment},windowsHide:true,timeout:30000});assert.equal(result.status,0,result.stderr);assert.match(result.stdout,/PLAN_OK/);assert.doesNotMatch(result.stderr,/Exception|Error|Parser/);
});
test('entrada real sin configuración privada termina con código de fallo y sin revelar el entorno',()=>{
 const entry=fileURLToPath(new URL('../src/windows-service/entry.js',import.meta.url));
 const result=spawnSync(process.execPath,[entry],{encoding:'utf8',env:{...process.env,LAPLATA_SERVICE_CONFIG:path.join(os.tmpdir(),'absent-'+Date.now()+'.json'),PGPASSWORD:'PRIVATE_SERVICE_ONLY'},windowsHide:true,timeout:15000});assert.equal(result.status,1);assert.doesNotMatch(result.stdout+result.stderr,/PRIVATE_SERVICE_ONLY|password|stack|Error:/);const rows=result.stdout.trim().split('\n').map(s=>JSON.parse(s));assert.ok(rows.some(r=>r.event==='service_fatal'&&r.reason==='service_configuration'));
});
import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import os from 'node:os';
import {fileURLToPath} from 'node:url';
import {spawn,spawnSync} from 'node:child_process';
import {once} from 'node:events';
import {createHash} from 'node:crypto';
import builder from '../scripts/build-vm-lab.cjs';
const project=fileURLToPath(new URL('../../',import.meta.url));
function run(exe,args,options={}){return spawnSync(exe,args,{encoding:'utf8',windowsHide:true,timeout:120000,...options});}
function all(dir){return fs.readdirSync(dir,{withFileTypes:true}).flatMap(e=>e.isDirectory()?all(path.join(dir,e.name)):[path.join(dir,e.name)]);}
test('paquete limpio y laboratorio real aislado: TLS, PostgreSQL, simulación y reinicio sin SCM',{skip:process.platform!=='win32'||process.env.TEST_REPLACEMENT_E2E!=='1',timeout:180000},async t=>{
 const temp=fs.mkdtempSync(path.join(os.tmpdir(),'laplata652-')),bundle=path.join(temp,'bundle'),lab=path.join(temp,'LaPlataLab652');let started=false,child,state;
 const pgBin=process.env.TEST_POSTGRES_BIN||'C:/Program Files/PostgreSQL/18/bin';assert.ok(fs.existsSync(path.join(pgBin,'initdb.exe')));
 const originalEnv=fs.existsSync(path.join(project,'.env'))?createHash('sha256').update(fs.readFileSync(path.join(project,'.env'))).digest('hex'):null;
 const cli=(...args)=>run(process.execPath,[path.join(bundle,'lab/lab.cjs'),...args]);
 const pg=(action)=>run(path.join(pgBin,'pg_ctl.exe'),[action,'-D',path.join(lab,'pgdata'),...(action==='start'?['-l',path.join(lab,'pglog/postgres.log'),'-w','-t','30']:['-m','fast','-w','-t','30'])],{stdio:'ignore'});
 async function stopChild(){if(child){if(child.exitCode===null&&child.signalCode===null){const ending=once(child,'exit');child.kill();await ending;}child=null;}}
 const step=async(name,work)=>{let failed=false;await t.test(name,async()=>{try{await work();}catch(error){failed=true;throw error;}});if(failed)throw Error('No continuar después de una preparación fallida');};
 try{
  await step('allowlist, dependencias offline y hashes; no incluye frontend, Tauri, .env, claves o pruebas',()=>{
   const result=builder.build(project,bundle);assert.ok(result.releaseFiles>100);const files=all(path.join(bundle,'release'));for(const f of files){const rel=path.relative(path.join(bundle,'release'),f);assert.doesNotMatch(rel,/(?:^|[\\/])(frontend|desktop|tests?|fixtures|testing|__tests__)(?:[\\/]|$)|(?:^|[\\/])\.env|\.(pem|key|pfx|p12)$/i);}
   for(const f of ['Manage-Service.ps1','ServiceTools.psm1','Test-ServiceHealth.ps1'])assert.equal(fs.readFileSync(path.join(bundle,'management',f),'utf8'),fs.readFileSync(path.join(project,'deployment/windows',f),'utf8'));
   assert.equal(cli('verify-bundle').status,0);assert.throws(()=>builder.build(project,bundle));
  });
  await step('certificado ficticio .NET sin almacén de certificados y marcador de laboratorio nuevo',()=>{
   fs.mkdirSync(lab);for(const name of ['private','admin','pglog'])fs.mkdirSync(path.join(lab,name));
   const result=run('powershell.exe',['-NoProfile','-NonInteractive','-Command',"$ErrorActionPreference='Stop';Import-Module $env:LAB_CERT_MODULE -Force;New-LabCertificate -PrivateRoot $env:LAB_CERT_ROOT"],{env:{...process.env,LAB_CERT_MODULE:path.join(bundle,'lab/LabCertificate.psm1'),LAB_CERT_ROOT:path.join(lab,'private')}});
   assert.equal(result.status,0,result.stderr);assert.ok(fs.existsSync(path.join(lab,'private/server-cert.pem')));assert.ok(fs.existsSync(path.join(lab,'private/server-key.pem')));
   const prepared=cli('prepare',lab,pgBin);assert.equal(prepared.status,0,prepared.stderr);const report=JSON.parse(prepared.stdout);assert.equal(report.servicesInstalled,false);assert.equal(report.realDevices,0);assert.equal(report.monitoring,'disabled');state=JSON.parse(fs.readFileSync(path.join(lab,'lab-state.json')));assert.match(state.database,/^laplata_lab_652_[a-f0-9]{12}$/);assert.equal(cli('prepare',lab,pgBin).status,1);
  });
  await step('datos propios, rol limitado y configuración ficticia; sin permisos ISAPI ni base operativa',()=>{
   assert.equal(pg('start').status,0);started=true;const env=fs.readFileSync(path.join(lab,'private/backend.env'),'utf8');assert.match(env,/ISAPI_ALLOWED_TARGETS=\[\]/);assert.match(env,/ISAPI_DISCOVERY_TARGETS=\[\]/);assert.match(env,/PGUSER=laplata_lab_runtime/);assert.doesNotMatch(env,/PGDATABASE=laplata_it_monitor(?:\r|\n|$)/);assert.equal(fs.readFileSync(path.join(lab,'private/lab-aes.key')).length,32);
  });
  await step('diagnósticos reales de módulos existentes con transporte simulado: 16 canales y avisos 2/2',()=>{
   const result=cli('simulate',lab);assert.equal(result.status,0,result.stderr);const report=JSON.parse(result.stdout);assert.equal(report.networkDvrRequests,0);assert.equal(report.channels,16);assert.equal(report.notifications,3);assert.equal(report.duplicateChecks,false);assert.equal(report.publicInventoryUnchanged,true);
  });
  await step('backend limpio HTTPS con credenciales ficticias, inventario vacío y salud validada',async()=>{
   child=spawn(process.execPath,[path.join(bundle,'release/backend/src/windows-service/entry.js')],{cwd:path.join(bundle,'release'),env:{...process.env,LAPLATA_SERVICE_CONFIG:path.join(lab,'private/service.json')},windowsHide:true,stdio:['ignore','pipe','pipe']});
   let ready=false,logs='';child.stdout.on('data',d=>{logs+=d;if(logs.includes('service_started'))ready=true;});child.stderr.on('data',d=>logs+=d);
   for(let n=0;n<200&&!ready;n++){if(child.exitCode!==null)break;await new Promise(r=>setTimeout(r,25));}assert.equal(ready,true,logs);const result=cli('health',lab);assert.equal(result.status,0,result.stderr);assert.equal(JSON.parse(result.stdout).certificateValidated,true);assert.doesNotMatch(logs,/PGPASSWORD|Bearer |PRIVATE KEY/);
   await stopChild();
   child=spawn(process.execPath,[path.join(bundle,'release/backend/src/windows-service/entry.js')],{cwd:path.join(bundle,'release'),env:{...process.env,LAPLATA_SERVICE_CONFIG:path.join(lab,'private/service.json')},windowsHide:true,stdio:['ignore','pipe','pipe']});let again=false;child.stdout.on('data',d=>{if(String(d).includes('service_started'))again=true;});for(let n=0;n<200&&!again;n++)await new Promise(r=>setTimeout(r,25));assert.equal(again,true);assert.equal(cli('health',lab).status,0);await stopChild();
  });
  await step('rechaza paquete alterado, marcador de base operativa y limpieza de clúster activo',()=>{
   const stateFile=path.join(lab,'lab-state.json'),source=fs.readFileSync(stateFile,'utf8');fs.writeFileSync(stateFile,JSON.stringify({...state,database:'laplata_it_monitor'}));assert.equal(cli('health',lab).status,1);fs.writeFileSync(stateFile,source);
   const extra=path.join(bundle,'release/.env');fs.writeFileSync(extra,'FAKE_ONLY');assert.equal(cli('verify-bundle').status,1);fs.unlinkSync(extra);assert.equal(cli('verify-bundle').status,0);assert.equal(cli('cleanup-check',lab).status,1);
  });
  await step('parada PostgreSQL y comprobación de limpieza solo del laboratorio; fuente original intacta',()=>{
   assert.equal(pg('stop').status,0);started=false;assert.equal(cli('cleanup-check',lab).status,0);if(originalEnv)assert.equal(createHash('sha256').update(fs.readFileSync(path.join(project,'.env'))).digest('hex'),originalEnv);
  });
 }finally{
  await stopChild();if(started||fs.existsSync(path.join(lab,'pgdata/postmaster.pid'))){const result=pg('stop');if(result.status!==0)throw Error('No eliminar: PostgreSQL de prueba no se detuvo. '+temp);}
  const resolved=fs.realpathSync(temp);assert.equal(path.dirname(resolved),fs.realpathSync(os.tmpdir()));assert.match(path.basename(resolved),/^laplata652-/);fs.rmSync(resolved,{recursive:true,force:true});
 }
});
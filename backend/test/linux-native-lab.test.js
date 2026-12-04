import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import os from 'node:os';
import {fileURLToPath} from 'node:url';
import {spawnSync} from 'node:child_process';
import builder from '../scripts/build-linux-lab.cjs';
import native from '../../deployment/linux/lab/run.cjs';
import guard from '../../deployment/linux/lab/guard.cjs';
const project=fileURLToPath(new URL('../../',import.meta.url));
const source=process.env.TEST_LINUX_LAB_SOURCE_PROJECT||project;
function removeOwn(root,prefix){assert.equal(path.dirname(path.resolve(root)),path.resolve(os.tmpdir()));assert.ok(path.basename(root).startsWith(prefix));fs.rmSync(root,{recursive:true,force:true});}
test('656: sidecar separado, fuente 655 fijada y plan sin ejecución nativa',async t=>{
 const root=fs.mkdtempSync(path.join(os.tmpdir(),'laplata656-unit-')),bundle=path.join(root,'lab');
 try{
  // El laboratorio 656 permanece fijado al backend aprobado 655.
  // Los cambios actuales deben rechazarse, sin actualizar hashes históricos.
  const fixture=path.join(root,'approved-project');
  for(const relative of ['artifacts/la-plata-linux-655.zip','artifacts/la-plata-linux-655','deployment/linux/lab','deployment/linux/VALIDACION-656.md',...builder.TESTS]){
   const target=path.join(fixture,relative);fs.mkdirSync(path.dirname(target),{recursive:true});fs.cpSync(path.join(source,relative),target,{recursive:true});
  }
  fs.mkdirSync(path.join(fixture,'backend'),{recursive:true});
  fs.cpSync(path.join(source,'artifacts/la-plata-linux-655/release/backend/src'),path.join(fixture,'backend/src'),{recursive:true});
  const approved=fs.readFileSync(path.join(fixture,'backend/src/monitoring/service.js'));
  const current=fs.readFileSync(path.join(source,'backend/src/monitoring/service.js'));
  if(!approved.equals(current))assert.throws(()=>builder.build(source,path.join(root,'rejected')),/Backend modificado/);
  builder.build(fixture,bundle);
  await t.test('manifiesto completo y certificados/secretos existentes excluidos',()=>{
   native.verifyPackage(bundle);assert.ok(!fs.existsSync(path.join(bundle,'tests/backend/test/fixtures')));assert.ok(!fs.existsSync(path.join(bundle,'bundle/release/.env')));
   const manifest=JSON.parse(fs.readFileSync(path.join(bundle,'native-manifest.json')));assert.equal(manifest.sourceZipSha256,builder.SOURCE_ZIP);assert.equal(manifest.sourceManifestSha256,builder.SOURCE_MANIFEST);assert.ok(manifest.files.every(f=>!f.file.endsWith('.pem')&&!f.file.endsWith('.key')));assert.throws(()=>builder.build(source,bundle));
  });
  await t.test('CLI plan solo verifica; run exige un entorno nativo independiente',()=>{
   const result=spawnSync(process.execPath,[path.join(bundle,'native/run.cjs'),'plan'],{encoding:'utf8'});assert.equal(result.status,0,result.stderr);const report=JSON.parse(result.stdout);assert.equal(report.nativeExecuted,false);assert.equal(report.installsServices,false);
   if(process.platform==='win32'){const attempt=spawnSync(process.execPath,[path.join(bundle,'native/run.cjs'),'run','--confirm=INDEPENDENT_UBUNTU_LAB'],{encoding:'utf8'});assert.notEqual(attempt.status,0);assert.doesNotMatch(attempt.stdout,/nativeExecuted.:true/);}
  });
  await t.test('archivos extra y herramientas alteradas invalidan el ensayo',()=>{
   const target=path.join(bundle,'native/guard.cjs'),original=fs.readFileSync(target);fs.appendFileSync(target,' ');assert.throws(()=>native.verifyPackage(bundle));fs.writeFileSync(target,original);fs.writeFileSync(path.join(bundle,'unexpected.env'),'FAKE');assert.throws(()=>native.verifyPackage(bundle));
  });
 }finally{removeOwn(root,'laplata656-unit-');}
});
test('656: política de red bloquea DVR/DNS, puertos operativos y listeners wildcard',()=>{
 const root=path.resolve(os.tmpdir(),'placeholder');
 for(const args of [[{host:'203.0.113.64',port:80}],[{host:'192.0.2.99',port:59001}],[{host:'127.0.0.1',port:5432}],[{host:'127.0.0.1',port:3000}],[{host:'localhost',port:55555}],[{host:'0.0.0.0',port:55555}],[{path:'/tmp/other.sock'}]])assert.throws(()=>guard.connection(args,root),e=>e.code==='LAB_EGRESS_BLOCKED');
 guard.connection([{host:'127.0.0.1',port:55555}],root);guard.connection([[{host:'127.0.0.1',port:55555},()=>{}]],root);guard.connection([0,'127.0.0.1'],root,{listen:true});assert.throws(()=>guard.connection([0],root,{listen:true}));
});
test('656: preload real permite eco loopback y deniega sockets externos antes de conectar',()=>{
 const root=fs.mkdtempSync(path.join(os.tmpdir(),'laplata-replacement-514-'));fs.writeFileSync(path.join(root,'lab-656.json'),JSON.stringify({stage:'6.5.6',root}));
 try{
  const script="const net=require('node:net');let blocked=0;for(const options of [{host:'192.0.2.99',port:55001},{host:'127.0.0.1',port:5432},{host:'localhost',port:55001}]){try{net.connect(options);throw Error('unexpected connect');}catch(e){if(e.code!=='LAB_EGRESS_BLOCKED')throw e;blocked++;}}const server=net.createServer(s=>s.end('OK'));server.listen(0,'127.0.0.1',()=>{const s=net.connect({host:'127.0.0.1',port:server.address().port});let data='';s.on('data',c=>data+=c);s.on('end',()=>{if(data!=='OK')throw Error('echo');server.close(()=>console.log(JSON.stringify({blocked,echo:true})));});});";
  const result=spawnSync(process.execPath,['--require',path.join(project,'deployment/linux/lab/guard.cjs'),'-e',script],{encoding:'utf8',timeout:10000,env:{...process.env,LAPLATA_LAB_GUARD:'1',LAPLATA_LAB_ROOT:root}});assert.equal(result.status,0,result.stderr);assert.deepEqual(JSON.parse(result.stdout),{blocked:3,echo:true});
 }finally{removeOwn(root,'laplata-replacement-514-');}
});
test('656: entorno nuevo no hereda PG/ISAPI/secretos y limpieza rechaza rutas ajenas',()=>{
 const env=native.cleanEnv();for(const key of ['PGHOST','PGDATABASE','PGPASSWORD','PGSERVICE','PGOPTIONS','DATABASE_URL','ISAPI_ALLOWED_TARGETS','ISAPI_CREDENTIAL_KEY_FILE','NODE_OPTIONS'])assert.equal(Object.hasOwn(env,key),false);
 assert.throws(()=>native.safeCleanup(os.tmpdir()));if(process.platform==='win32')assert.throws(()=>native.nativeHost());
});

test('656: identificación del candidato o servicios existentes impide el ensayo',()=>{
 for(const addresses of [['10.0.111.140'],['127.0.0.1','::ffff:10.0.111.140']])assert.throws(()=>native.independentHost(addresses,false,false));
 assert.throws(()=>native.independentHost(['127.0.0.1'],true,false));assert.throws(()=>native.independentHost(['127.0.0.1'],false,true));native.independentHost(['127.0.0.1','192.0.2.77'],false,false);
});
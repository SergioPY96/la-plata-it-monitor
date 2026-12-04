import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import os from 'node:os';
import {createHash} from 'node:crypto';
import {fileURLToPath} from 'node:url';
import {spawnSync} from 'node:child_process';
import builder from '../scripts/build-linux-6510.cjs';
import verifier from '../../deployment/linux/production-6510/verify.cjs';
const project=fileURLToPath(new URL('../../',import.meta.url));
const sha=b=>createHash('sha256').update(b).digest('hex');
test('6510: entrega offline mantiene fuentes y bloquea contenido/rutas o aprobaciones falsas',async t=>{
 const temp=fs.mkdtempSync(path.join(os.tmpdir(),'laplata-6510-')),bundle=path.join(temp,'la-plata-linux-6510-test');
 try{
  const result=builder.build(project,bundle);const mf=path.join(bundle,'manifest.json'),original=fs.readFileSync(mf),m=JSON.parse(original);
  await t.test('integridad, fuentes y SQL originales; sin shims Windows, secretos ni instalador anterior',()=>{
   assert.equal(result.installationApproved,false);assert.equal(result.monitoringEnabled,false);
   assert.equal(result.nativeValidation,'pending');assert.ok(result.files>800);
   for(const item of m.files.filter(f=>f.file.startsWith('release/backend/')||f.file.startsWith('release/database/')))assert.deepEqual(fs.readFileSync(path.join(bundle,item.file)),fs.readFileSync(path.join(project,item.file.slice('release/'.length))));
   assert.ok(!fs.existsSync(path.join(bundle,'linux/manage.cjs')));
   assert.ok(!m.files.some(f=>/\.cmd$|\.ps1$|\.bin\//.test(f.file)));
   assert.throws(()=>builder.build(project,bundle));
  });
  await t.test('rechaza alteracion y una aprobacion declarada por quien edita el manifiesto',()=>{
   const file=path.join(bundle,'release/package.json'),bytes=fs.readFileSync(file);fs.appendFileSync(file,' ');assert.throws(()=>verifier.verify(bundle));fs.writeFileSync(file,bytes);
   fs.writeFileSync(mf,JSON.stringify({...m,installationApproved:true}));assert.throws(()=>verifier.verify(bundle));fs.writeFileSync(mf,original);
  });
  await t.test('rechaza secreto, archivo de entorno o addon incluso con hash interno coherente',()=>{
   for(const [name,body] of [['linux/secret.key','FAKE ONLY'],['linux/.ENV','FAKE_ONLY=1'],['linux/native.node','FAKE ONLY'],['linux/payload.txt','-----BEGIN PRIVATE KEY-----\nFAKE ONLY\n-----END PRIVATE KEY-----']]){
    const target=path.join(bundle,name);fs.writeFileSync(target,body);fs.writeFileSync(mf,JSON.stringify({...m,files:[...m.files,{file:name,sha256:sha(body)}]}));assert.throws(()=>verifier.verify(bundle));fs.unlinkSync(target);fs.writeFileSync(mf,original);
   }
  });
  await t.test('CLI no acepta apply y no presenta validacion nativa en Windows',()=>{
   const cli=path.join(project,'deployment/linux/production-6510/verify.cjs');
   let r=spawnSync(process.execPath,[cli,bundle,'--apply'],{encoding:'utf8'});assert.notEqual(r.status,0);
   r=spawnSync(process.execPath,[cli,bundle],{encoding:'utf8'});assert.equal(r.status,0,r.stderr);assert.equal(JSON.parse(r.stdout).installationApproved,false);
   if(process.platform!=='linux'){assert.throws(()=>verifier.verify(bundle,{requireTargetRuntime:true}));}
  });
  await t.test('ZIP de PowerShell usa rutas POSIX y rechaza sobrescribir artefactos', {skip:process.platform!=='win32'},()=>{
   const zip=path.join(temp,'portable.zip');
   const args=['-NoProfile','-File',path.join(project,'backend/scripts/Compress-Linux6510.ps1'),'-Bundle',bundle,'-Zip',zip];
   let result=spawnSync('powershell.exe',args,{encoding:'utf8',timeout:30000});assert.equal(result.status,0,result.stderr);
   assert.ok(fs.statSync(zip).size>1000);
   assert.equal(fs.readFileSync(zip+'.sha256','utf8').trim().split(' ')[0],sha(fs.readFileSync(zip)));
   result=spawnSync('powershell.exe',args,{encoding:'utf8',timeout:30000});assert.notEqual(result.status,0);
  });
 }finally{
  const resolved=path.resolve(temp);assert.equal(path.dirname(resolved),path.resolve(os.tmpdir()));assert.match(path.basename(resolved),/^laplata-6510-/);fs.rmSync(resolved,{recursive:true,force:true});
 }
});
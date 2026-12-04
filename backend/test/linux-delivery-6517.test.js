import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import {fileURLToPath} from 'node:url';
import builder from '../scripts/build-linux-6517.cjs';
import verifier from '../../deployment/linux/production-6517/verify.cjs';
import manager from '../../deployment/linux/production-6512/manage.cjs';
const project=process.env.TEST_LINUX_LAB_SOURCE_PROJECT||fileURLToPath(new URL('../../',import.meta.url));
test('6517: entrega nueva conserva gates 6512 y fuentes probadas 6516',async t=>{
 const root=fs.mkdtempSync(path.join(os.tmpdir(),'laplata6517-package-')),bundle=path.join(root,'la-plata-linux-6517-test');
 try{
  const report=builder.build(project,bundle);assert.equal(report.applicationStage,'6.5.16');assert.equal(report.realPilotApproved,false);assert.equal(report.monitoringEnabled,false);
  await t.test('plan no instala, migra, activa servicios ni modifica red',()=>{const p=manager.plan(bundle);for(const key of ['start','enable','migrate','nginxChanges','firewallChanges','monitoringEnabled'])assert.equal(p[key],false);assert.throws(()=>builder.build(project,bundle));});
  await t.test('release incluye concurrencia y ramas; no incluye cliente, tests o secretos',()=>{const m=JSON.parse(fs.readFileSync(path.join(bundle,'manifest.json')));assert.ok(m.files.some(f=>f.file==='release/backend/src/monitoring/light-probes.js'));assert.ok(!m.files.some(f=>/\/(frontend|desktop|test|tests)\/|\.env$|\.(pem|key|node)$/.test(f.file)));assert.match(fs.readFileSync(path.join(bundle,'release/backend/src/inventory/service.js'),'utf8'),/generate_series\(1,65\)/);});
  await t.test('alteracion de fuente y archivos extra se rechazan',()=>{const p=path.join(bundle,'release/backend/src/monitoring/light-probes.js'),original=fs.readFileSync(p);fs.appendFileSync(p,' ');assert.throws(()=>verifier.verify(bundle));fs.writeFileSync(p,original);const extra=path.join(bundle,'linux/unexpected.env');fs.writeFileSync(extra,'FAKE_ONLY');assert.throws(()=>verifier.verify(bundle));fs.unlinkSync(extra);verifier.verify(bundle);});
  await t.test('metadatos nunca autorizan instalacion o piloto',()=>{const p=path.join(bundle,'manifest.json'),original=fs.readFileSync(p),m=JSON.parse(original);for(const key of ['realPilotApproved','installationApproved','monitoringEnabled']){fs.writeFileSync(p,JSON.stringify({...m,[key]:true}));assert.throws(()=>verifier.verify(bundle));}fs.writeFileSync(p,original);});
 }finally{assert.equal(path.dirname(path.resolve(root)),path.resolve(os.tmpdir()));assert.ok(path.basename(root).startsWith('laplata6517-package-'));fs.rmSync(root,{recursive:true,force:true});}
});

import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import os from 'node:os';
import {fileURLToPath} from 'node:url';
import {Readable,Writable} from 'node:stream';
import {pipeline} from 'node:stream/promises';
import {createHash} from 'node:crypto';
import {spawnSync} from 'node:child_process';
import policy from '../../deployment/linux/production-6512/policy.json' with {type:'json'};
import guard from '../../deployment/linux/production-6512/guard.cjs';
import storage from '../../deployment/linux/production-6512/storage.cjs';
import network from '../../deployment/linux/production-6512/network.cjs';
import limits from '../../deployment/linux/production-6512/limits.cjs';
import backups from '../../deployment/linux/production-6512/bounded-backup.cjs';
import builder from '../scripts/build-linux-6512.cjs';
import verifier from '../../deployment/linux/production-6512/verify.cjs';
import manager from '../../deployment/linux/production-6512/manage.cjs';
const project=fileURLToPath(new URL('../../',import.meta.url)),GiB=2**30;
const healthy=()=>({freeBytes:60*GiB,freeInodes:50000,application:0.01*GiB,logs:0,backups:0,database:0.02*GiB,wal:0.2*GiB});
test('6512: presupuesto conservado y guardia distingue aviso, bloqueo y datos ausentes',()=>{
 assert.equal(Object.values(policy.storage.areas).reduce((s,p)=>s+p.budgetGiB,0)+Object.values(policy.storage.additionalBudgetGiB).reduce((a,b)=>a+b,0),56);
 assert.equal(storage.evaluate(healthy()).ok,true);
 assert.deepEqual(storage.evaluate({...healthy(),freeBytes:19*GiB}).warnings,['root_free_warning']);
 for(const row of [{freeBytes:11*GiB},{freeInodes:0},{database:7*GiB},{backups:18*GiB},{wal:7*GiB},{logs:NaN}])assert.equal(storage.evaluate({...healthy(),...row}).ok,false);
 assert.equal(storage.evaluate(null).ok,false);assert.equal(storage.evaluate(healthy()).hardQuotas,false);
 assert.equal(storage.backupCapacity(healthy()),8*GiB);assert.throws(()=>storage.backupCapacity({...healthy(),freeBytes:0}));
});
test('6512: escaneo acotado y archivos inesperados no equivalen a cero',()=>{
 const temp=fs.mkdtempSync(path.join(os.tmpdir(),'laplata-6512-scan-'));
 try{fs.writeFileSync(path.join(temp,'data'),'abc');assert.ok(storage.scan(temp)>=3);assert.throws(()=>storage.scan(temp,{maxEntries:1}));assert.throws(()=>storage.scan(path.join(temp,'missing')));}
 finally{assert.equal(path.dirname(path.resolve(temp)),path.resolve(os.tmpdir()));assert.match(path.basename(temp),/^laplata-6512-scan-/);fs.rmSync(temp,{recursive:true,force:true});}
});
test('6512: nftables limitado a UID y loopback, hash no permite alteracion silenciosa',()=>{
 assert.throws(()=>network.render(0));assert.throws(()=>network.render('1001;flush ruleset'));
 const rules=network.render(1001);assert.match(rules,/meta skuid 1001 reject/);assert.match(rules,/tcp dport 5432/);assert.match(rules,/tcp sport 8443 ct state established/);assert.match(rules,/meta nfproto ipv6 tcp dport 8443 drop/);assert.doesNotMatch(rules,/flush ruleset;|172\.168|0\.0\.0\.0\/0|tcp dport (80|443)\b/);
 const doc={nftables:[{metainfo:{version:'fixture'}},{table:{family:'inet',name:'laplata_monitor',handle:1}},{rule:{family:'inet',table:'laplata_monitor',chain:'monitor_output',handle:10,expr:[{reject:null}]}}]};
 const text=JSON.stringify(doc);const c={version:1,phase:'empty',uid:1001,ioDevice:'253:0',nftSha256:network.hash(network.normalized(text)),nodeSha256:'a'.repeat(64),approvalReference:'TEST_ONLY_NATIVE_PROOF'};
 assert.equal(network.approve(text,c,1001),true);doc.nftables[1].table.handle=99;assert.equal(network.approve(JSON.stringify(doc),c,1001),true);
 doc.nftables[2].rule.expr=[{accept:null}];assert.throws(()=>network.approve(JSON.stringify(doc),c,1001));assert.throws(()=>network.approve(text,{...c,uid:1002},1001));assert.throws(()=>network.approve(text,{...c,approvalReference:'NOT_AUTHORIZED'},1001));
});
test('6512: limites reales fallan si faltan, son ilimitados o cambia el dispositivo I/O',()=>{
 const a={path:'/laplatamonitor.slice/la-plata-it-monitor.service','cpu.max':'25000 100000','memory.high':256*2**20,'memory.max':512*2**20,'memory.swap.max':'0','pids.max':128};
 assert.equal(limits.compare('la-plata-it-monitor.service',a).ok,true);
 for(const row of [{'cpu.max':'max 100000'},{'memory.max':'max'},{'memory.swap.max':'1'},{path:'/system.slice/other.service'}])assert.equal(limits.compare('la-plata-it-monitor.service',{...a,...row}).ok,false);
 assert.equal(limits.io('253:0 rbps=20000000 wbps=10000000 riops=500 wiops=250','253:0'),true);
 assert.throws(()=>limits.io('253:0 rbps=max wbps=10000000 riops=500 wiops=250','253:0'));assert.throws(()=>limits.io('253:1 rbps=1 wbps=1 riops=1 wiops=1','253:0'));
});
test('6512: backup limita bytes/reserva antes de escribir, hash incremental correcto',async()=>{
 const input=Buffer.from('TEST_ONLY_DATA');const cap=backups.limiter(100);let output=Buffer.alloc(0);
 await pipeline(Readable.from([input]),cap,new Writable({write(c,_e,cb){output=Buffer.concat([output,c]);cb();}}));
 assert.deepEqual(output,input);assert.equal(cap.result().sha256,createHash('sha256').update(input).digest('hex'));
 await assert.rejects(pipeline(Readable.from([input]),backups.limiter(5),new Writable({write(_c,_e,cb){cb();}})));
 await assert.rejects(pipeline(Readable.from([input]),backups.limiter(100,{remaining:()=>0}),new Writable({write(_c,_e,cb){cb();}})));
});
test('6512: pipeline con procesos simulados conserva parcial al exceder limites',async()=>{
 const temp=fs.mkdtempSync(path.join(os.tmpdir(),'laplata-6512-backup-'));const env={PATH:process.env.PATH,...(process.platform==='win32'?{SystemRoot:process.env.SystemRoot}:{})};
 try{
  const dump=[process.execPath,'-e',"process.stdout.write('TEST_ONLY_SEGMENT')"],encrypt=[process.execPath,'-e','process.stdin.pipe(process.stdout)'];
  const file=path.join(temp,'ok.partial');const result=await backups.encryptDump({dump,encrypt,output:{file,env},capacity:100,remaining:()=>1000,deadlineMs:5000});assert.equal(result.bytes,17);assert.equal(fs.readFileSync(file,'utf8'),'TEST_ONLY_SEGMENT');
  const partial=path.join(temp,'limit.partial');await assert.rejects(backups.encryptDump({dump,encrypt,output:{file:partial,env},capacity:5,remaining:()=>1000,deadlineMs:5000}));assert.ok(fs.existsSync(partial));assert.ok(fs.statSync(partial).size<=5);
 }finally{assert.equal(path.dirname(path.resolve(temp)),path.resolve(os.tmpdir()));assert.match(path.basename(temp),/^laplata-6512-backup-/);fs.rmSync(temp,{recursive:true,force:true});}
});
test('6512: unidades no dependen de mounts/BPF y solo bloquean el monitor',()=>{
 const dir=path.join(project,'deployment/linux/production-6512/units');const text=fs.readdirSync(dir).filter(n=>n.endsWith('.service')||n.endsWith('.slice')).map(n=>fs.readFileSync(path.join(dir,n),'utf8')).join('\n');
 assert.doesNotMatch(text,/AssertPathIsMountPoint|IPAddressDeny=|SocketBindDeny=|node-current|ExecStart=.*(?:migrate|enable|lp-soporte)/);
 assert.match(text,/--no-block stop la-plata-it-monitor\.service/);assert.match(text,/guard\.cjs attestation/);assert.match(text,/Environment=NODE_OPTIONS=/);assert.match(text,/initial-check\.cjs/);assert.match(text,/bounded-backup\.cjs/);
 assert.doesNotMatch(text,/stop (?:postgres|nginx|lp-soporte)/);
 const nginx=fs.readFileSync(path.join(project,'deployment/linux/production-6512/nginx.conf.template'),'utf8');assert.match(nginx,/error_log syslog:server=unix:\/run\/systemd\/journal\.la-plata-it-monitor\/dev-log/);assert.match(nginx,/proxy_ssl_verify on/);assert.doesNotMatch(nginx,/error_log \/var\//);
});
test('6512: paquete aislado, SQL original y gestor inerte sin autorizacion',async()=>{
 const temp=fs.mkdtempSync(path.join(os.tmpdir(),'laplata-6512-bundle-')),bundle=path.join(temp,'la-plata-linux-6512-test');
 try{
  const result=builder.build(project,bundle);assert.equal(result.deploymentStage,'6.5.12');assert.equal(result.installationApproved,false);assert.equal(result.nativeValidation,'pending');assert.equal(verifier.verify(bundle).integrityVerified,true);
  const p=manager.plan(bundle);for(const key of ['start','enable','migrate','nginxChanges','firewallChanges','monitoringEnabled'])assert.equal(p[key],false);
  const m=JSON.parse(fs.readFileSync(path.join(bundle,'manifest.json')));for(const f of m.files.filter(f=>f.file.startsWith('release/backend/src/')||f.file.startsWith('release/database/migrations/')))assert.deepEqual(fs.readFileSync(path.join(bundle,f.file)),fs.readFileSync(path.join(project,f.file.slice(8))));
  assert.ok(!m.files.some(f=>/production-658|production-6510|lab\//.test(f.file)));
  for(const action of ['install','update','rollback'])await assert.rejects(()=>manager.main([action,bundle]));
  if(process.platform==='win32')await assert.rejects(()=>manager.main(['install',bundle,'--apply','--confirm=PREPARE_SINGLE_HOST_6512']));
  if(process.platform==='win32'){const zip=path.join(temp,'profile6512.zip');const result=spawnSync('powershell.exe',['-NoProfile','-File',path.join(project,'backend/scripts/Compress-Linux6510.ps1'),'-Bundle',bundle,'-Zip',zip],{encoding:'utf8',timeout:30000});assert.equal(result.status,0,result.stderr);assert.ok(fs.statSync(zip).size>0);}
  const secret='linux/production-6512/backend.env',secretFile=path.join(bundle,secret),mf=path.join(bundle,'manifest.json'),saved=fs.readFileSync(mf);fs.writeFileSync(secretFile,'FAKE_PASSWORD=TEST_ONLY');fs.writeFileSync(mf,JSON.stringify({...m,files:[...m.files,{file:secret,sha256:createHash('sha256').update(fs.readFileSync(secretFile)).digest('hex')}]}));assert.throws(()=>verifier.verify(bundle));fs.unlinkSync(secretFile);fs.writeFileSync(mf,saved);
  const target=path.join(bundle,'linux/production-6512/policy.json');fs.appendFileSync(target,' ');assert.throws(()=>verifier.verify(bundle));
 }finally{assert.equal(path.dirname(path.resolve(temp)),path.resolve(os.tmpdir()));assert.match(path.basename(temp),/^laplata-6512-bundle-/);fs.rmSync(temp,{recursive:true,force:true});}
});
test('6512: hash de Node en flujo evita leer el binario completo en memoria',()=>{
 const temp=fs.mkdtempSync(path.join(os.tmpdir(),'laplata-6512-hash-'));
 try{const file=path.join(temp,'fixture.bin'),bytes=Buffer.alloc(2*1024*1024+17,42);fs.writeFileSync(file,bytes);assert.equal(guard.fileHash(file),createHash('sha256').update(bytes).digest('hex'));assert.throws(()=>guard.fileHash(path.join(temp,'missing')));}
 finally{assert.equal(path.dirname(path.resolve(temp)),path.resolve(os.tmpdir()));assert.match(path.basename(temp),/^laplata-6512-hash-/);fs.rmSync(temp,{recursive:true,force:true});}
});
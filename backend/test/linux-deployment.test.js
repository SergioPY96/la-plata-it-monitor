import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import os from 'node:os';
import https from 'node:https';
import {fileURLToPath} from 'node:url';
import {spawnSync} from 'node:child_process';
import builder from '../scripts/build-linux.cjs';
import tools from '../../deployment/linux/lib.cjs';
import manager from '../../deployment/linux/manage.cjs';
import backups from '../../deployment/linux/backup.cjs';
import migrator from '../../deployment/linux/migrate.cjs';
const project=fileURLToPath(new URL('../../',import.meta.url));
test('Linux: paquete limpio offline, plan sin efectos y rechazo de manipulación',async t=>{
 const temp=fs.mkdtempSync(path.join(os.tmpdir(),'laplata-linux655-')),bundle=path.join(temp,'bundle');
 try{
  builder.build(project,bundle);
  assert.ok(!fs.readdirSync(path.join(bundle,'linux')).some(name=>name.endsWith('-review')),'No distribuir evidencias operativas ni accesos directos de revisiones');
  await t.test('manifiesto, esquema y archivos originales; backend sin secretos, UI o tests',()=>{
   const value=tools.verifyBundle(bundle);assert.equal(value.manifest.stage,'6.5.5');assert.ok(!fs.existsSync(path.join(bundle,'linux/lab')));for(const stage of ['6519','6520','6521','6522','6523','6524','6525','6526'])assert.ok(!fs.existsSync(path.join(bundle,'linux/production-'+stage)),'No distribuir evidencias operativas '+stage);
   for(const item of value.manifest.files.filter(f=>f.file.startsWith('release/'))){assert.doesNotMatch(item.file,/(?:^|\/)(?:frontend|desktop|tests?|fixtures|__tests__|testing|\.env)(?:\/|$)|\.(?:pem|key|pfx)$/);if(item.file.startsWith('release/backend/src/')||item.file.startsWith('release/database/migrations/'))assert.deepEqual(fs.readFileSync(path.join(bundle,item.file)),fs.readFileSync(path.join(project,item.file.slice(8))));}
   assert.equal(manager.plan('install',bundle).start,false);assert.equal(manager.plan('rollback',bundle).migrate,false);assert.throws(()=>builder.build(project,bundle));
  });
  await t.test('se rechazan archivo extra, hash alterado, traversal y nombres duplicados',()=>{
   const file=path.join(bundle,'release/.env');fs.writeFileSync(file,'FAKE_ONLY=1');assert.throws(()=>tools.verifyBundle(bundle));fs.unlinkSync(file);
   const manifest=path.join(bundle,'manifest.json'),original=fs.readFileSync(manifest);const value=JSON.parse(original);value.files[0].file='release/../private';fs.writeFileSync(manifest,JSON.stringify(value));assert.throws(()=>tools.verifyBundle(bundle));fs.writeFileSync(manifest,original);
   value.files[0].file=JSON.parse(original).files[0].file;value.files.push(value.files[0]);fs.writeFileSync(manifest,JSON.stringify(value));assert.throws(()=>tools.verifyBundle(bundle));fs.writeFileSync(manifest,original);
   const target=path.join(bundle,'release/package.json'),bytes=fs.readFileSync(target);fs.appendFileSync(target,' ');assert.throws(()=>tools.verifyBundle(bundle));fs.writeFileSync(target,bytes);
  });
  await t.test('CLI plan ejecuta sin instalar, migrar, iniciar servicios ni contactar destinos',()=>{
   const result=spawnSync(process.execPath,[path.join(project,'deployment/linux/manage.cjs'),'plan',bundle],{encoding:'utf8'});assert.equal(result.status,0,result.stderr);const plan=JSON.parse(result.stdout);assert.equal(plan.host,'127.0.0.1');assert.equal(plan.port,8443);assert.equal(plan.enable,false);assert.equal(plan.nginxChanges,false);
  });
  await t.test('escrituras requieren Linux/root y confirmación; migrador rechaza argumentos incompletos',async()=>{
   await assert.rejects(()=>migrator.main([]));if(process.platform==='win32')for(const action of ['install','update','rollback'])await assert.rejects(()=>manager.main([action,bundle,'--apply','--confirm=PREPARE_LINUX_MONITOR']));assert.throws(()=>manager.plan('restart-all',bundle));
  });
 }finally{assert.equal(path.dirname(path.resolve(temp)),path.resolve(os.tmpdir()));assert.match(path.basename(temp),/^laplata-linux655-/);fs.rmSync(temp,{recursive:true,force:true});}
});
test('Linux: perfiles de backup/restore no admiten destinos operativos o TLS remoto débil',()=>{
 const c={host:'127.0.0.1',port:'5432',dbname:'laplata_monitor_prod',user:'lp_monitor_backup',passfile:'/etc/la-plata-it-monitor/admin/backup.pgpass'};
 assert.equal(backups.validateProfile(c,false),c);assert.throws(()=>backups.validateProfile(c,true));
 for(const edit of [{dbname:'laplata_it_monitor'},{user:'postgres'},{host:'db.remote',sslmode:'disable'},{password:'SHOULD_NOT_BE_HERE'},{passfile:'/tmp/private'}])assert.throws(()=>backups.validateProfile({...c,...edit},false));
 const lab={...c,host:'127.0.0.1',port:'55001',dbname:'laplata_monitor_restore_012345abcdef',user:'lab_admin'};assert.equal(backups.validateProfile(lab,true),lab);assert.throws(()=>backups.validateProfile({...lab,port:'5432'},true));assert.throws(()=>backups.validateProfile({...lab,host:'db.remote'},true));
 assert.equal(backups.parseProfile('[lp_monitor_backup]\nhost=127.0.0.1\n[other]\nhost=remote','lp_monitor_backup').host,'127.0.0.1');assert.throws(()=>backups.parseProfile('[lp_monitor_backup]\nhost=a\nhost=b','lp_monitor_backup'));
});
test('Linux: políticas de unidad, TLS, interfaces y secretos no regresan',()=>{
 const unit=fs.readFileSync(path.join(project,'deployment/linux/la-plata-it-monitor.service'),'utf8'),nginx=fs.readFileSync(path.join(project,'deployment/linux/templates/nginx.conf.template'),'utf8');
 for(const directive of ['User=laplata-monitor','NoNewPrivileges=true','ProtectSystem=strict','ProtectHome=true','CapabilityBoundingSet=','KillSignal=SIGTERM','TimeoutStopSec=60','Restart=on-failure','StartLimitBurst=3','LogNamespace=la-plata-it-monitor'])assert.ok(unit.includes(directive));
 assert.doesNotMatch(unit,/User=root|PGPASSWORD|Bearer|ExecStartPre=.*migrate/);
 for(const directive of ['proxy_pass https://127.0.0.1:8443','proxy_ssl_verify on','proxy_ssl_name monitor-backend.internal','proxy_next_upstream off'])assert.ok(nginx.includes(directive));assert.doesNotMatch(nginx,/3000|proxy_ssl_verify off|listen 8443/);assert.ok(nginx.includes('/var/log/la-plata-it-monitor/nginx/error.log'));assert.ok(!nginx.includes('/var/log/nginx/'));
});
test('Linux: health valida TLS/SAN, autenticación y carga limitada sin iniciar diagnósticos',async()=>{
 const cert=fs.readFileSync(new URL('./fixtures/service-test-cert.pem',import.meta.url)),key=fs.readFileSync(new URL('./fixtures/service-test-key.pem',import.meta.url)),token='TEST_ONLY_'+ 't'.repeat(43);let requests=0;
 const server=https.createServer({cert,key},(req,res)=>{requests++;if(req.url!=='/api/service/health'||req.headers.authorization!=='Bearer '+token){res.writeHead(401);res.end('{"password":"MUST_NOT_LEAK"}');return;}res.setHeader('Content-Type','application/json');res.end(JSON.stringify({ready:true,scheduler_status:'disabled'}));});
 await new Promise(r=>server.listen(0,'127.0.0.1',r));const options={port:server.address().port,ca:cert,token,serverName:'localhost'};
 try{
  assert.equal((await tools.probe(options)).ready,true);
  for(const edit of [{serverName:'wrong.invalid'},{ca:[]},{token:'x'.repeat(43)}])await assert.rejects(()=>tools.probe({...options,...edit}),e=>!e.message.includes('MUST_NOT_LEAK'));
  assert.throws(()=>tools.probe({...options,endpoint:'/api/devices/1/diagnostics'}));
  await Promise.all(Array.from({length:4},async()=>{for(let i=0;i<15;i++)assert.equal((await tools.probe(options)).scheduler_status,'disabled');}));assert.equal(requests,62);
 }finally{await new Promise(r=>server.close(r));}
});

import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import os from 'node:os';
import {fileURLToPath} from 'node:url';
import {spawnSync} from 'node:child_process';
import limits from '../../deployment/linux/production-658/check-limits.cjs';
import guard from '../../deployment/linux/production-658/commissioning-check.cjs';
const folder=fileURLToPath(new URL('../../deployment/linux/production-658/',import.meta.url));
const policy=JSON.parse(fs.readFileSync(path.join(folder,'resource-policy.json')));
function snapshot(){return Object.fromEntries(Object.entries(policy.units).map(([unit,p])=>[unit,{'cgroup.path':'/laplatamonitor.slice'+(unit==='laplatamonitor.slice'?'':'/'+unit),'cpu.max':p.cpuPercent*1000+' 100000','memory.high':String(p.memoryHighMiB*1024**2),'memory.max':String(p.memoryMaxMiB*1024**2),'memory.swap.max':'0','pids.max':String(p.tasksMax)}]));}
test('658: límites se verifican en valores de kernel, sin aprobar una instalación',()=>{
 const actual=snapshot(),result=limits.inspect(actual);assert.ok(result.limits.every(row=>row.valid));assert.equal(result.installationApproved,false);assert.equal(result.postgresqlCovered,false);assert.equal(result.ipFilterEnforced,'requires_kernel_evidence');
 const unit='la-plata-it-monitor.service';
 for(const edit of [{'cgroup.path':'/system.slice/'+unit},{'cpu.max':'max 100000'},{'cpu.max':'50000 100000'},{'memory.max':'max'},{'memory.max':String(1024**3)},{'memory.high':'max'},{'memory.swap.max':'1'},{'pids.max':'max'},{'pids.max':'256'}])assert.equal(limits.compare(unit,{...actual[unit],...edit}).valid,false);
 assert.equal(limits.compare(unit,null).valid,false);assert.throws(()=>limits.compare('lp-soporte-backend.service',{}));assert.ok(limits.inspect({}).limits.every(row=>!row.valid));
});
test('658: puesta en marcha vacía exige global apagado, sin inventario/credenciales/permisos',()=>{
 const state={database:'laplata_monitor_prod',role:'lp_monitor_runtime',enabled:false,devices:0,credentials:0,targets:0,leases:0,enabled_branches:0,enabled_devices:0};
 assert.equal(guard.verifyPolicy({version:1,phase:'empty'},state).monitoringEnabled,false);
 for(const edit of [{enabled:true},{devices:1},{credentials:1},{targets:1},{leases:1},{enabled_branches:1},{enabled_devices:1},{database:'laplata_it_monitor'},{role:'postgres'},{enabled:'false'},{devices:-1}])assert.throws(()=>guard.verifyPolicy({version:1,phase:'empty'},{...state,...edit}));
 const imported={...state,devices:2,credentials:2,targets:2,enabled_branches:1,enabled_devices:2};assert.equal(guard.verifyPolicy({version:1,phase:'paused_import'},imported).monitoringEnabled,false);assert.throws(()=>guard.verifyPolicy({version:1,phase:'paused_import'},{...imported,enabled:true}));
 assert.throws(()=>guard.verifyPolicy({version:1,phase:'operational',approval_reference:'NOT_AUTHORIZED'},{...state,enabled:true}));assert.equal(guard.verifyPolicy({version:1,phase:'operational',approval_reference:'APPROVAL-FAKE-TEST'},{...state,enabled:true}).automaticActivation,false);
});
test('658: unidades propuestas aíslan procesos nuevos, red y backups; no contienen activación',()=>{
 const unit=fs.readFileSync(path.join(folder,'units/la-plata-it-monitor.service'),'utf8'),slice=fs.readFileSync(path.join(folder,'units/laplatamonitor.slice'),'utf8'),backup=fs.readFileSync(path.join(folder,'units/la-plata-it-monitor-backup.service'),'utf8');
 for(const value of ['User=laplata-monitor','Slice=laplatamonitor.slice','CPUQuota=25%','MemoryMax=512M','MemorySwapMax=0','TasksMax=128','KillMode=control-group','OOMPolicy=kill','TimeoutStopSec=60','IPAddressDeny=any','SocketBindAllow=ipv4:tcp:8443','ExecStartPre=/opt/la-plata-it-monitor/node-current/bin/node /opt/la-plata-it-monitor/tools/commissioning-check.cjs'])assert.ok(unit.includes(value));
 assert.ok(slice.includes('CPUQuota=50%'));assert.ok(slice.includes('MemoryMax=768M'));assert.ok(backup.includes('Type=exec'));assert.ok(backup.includes('RuntimeMaxSec=1800'));assert.ok(backup.includes('AssertPathIsMountPoint=/var/backups/la-plata-it-monitor'));assert.ok(!backup.includes('[Install]'));assert.doesNotMatch(unit,/ACTIVATE_AUTOMATIC_MONITORING|systemctl (start|restart).*lp-soporte/);
 const nginx=fs.readFileSync(path.join(folder,'nginx-commissioning.conf.template'),'utf8');assert.ok(nginx.includes('limit_except GET OPTIONS { deny all; }'));assert.ok(nginx.includes('proxy_ssl_verify on'));assert.ok(nginx.includes('proxy_pass https://127.0.0.1:8443'));
});
test('658: propuesta CLI no lee PostgreSQL ni instala y snapshot con límites ausentes falla',()=>{
 const cli=path.join(folder,'check-limits.cjs'),result=spawnSync(process.execPath,[cli,'proposal'],{encoding:'utf8'});assert.equal(result.status,0,result.stderr);assert.equal(JSON.parse(result.stdout).installationApproved,false);
 const temp=fs.mkdtempSync(path.join(os.tmpdir(),'laplata658-limits-'));try{const file=path.join(temp,'snapshot.json');fs.writeFileSync(file,'{}');const missing=spawnSync(process.execPath,[cli,'snapshot',file],{encoding:'utf8'});assert.equal(missing.status,2);assert.equal(JSON.parse(missing.stdout).installationApproved,false);if(process.platform==='win32')assert.throws(()=>limits.collect());}finally{assert.equal(path.dirname(temp),path.resolve(os.tmpdir()));assert.match(path.basename(temp),/^laplata658-limits-/);fs.rmSync(temp,{recursive:true,force:true});}
});

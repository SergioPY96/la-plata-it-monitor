// Test orchestration only: fixed isolated guest; never shipped as an installer.
const fs=require('fs'),assert=require('assert/strict');
const ROOT='/opt/la-plata-it-monitor-pilot',W='/var/lib/la-plata-it-monitor-pilot/auth-release-rehearsal',D=ROOT+'/candidates/auth-release-r1',U=require(D+'/update.cjs'),C=require(D+'/protected-context.cjs');
const read=f=>JSON.parse(fs.readFileSync(f)),sleep=ms=>new Promise(r=>setTimeout(r,ms));
function save(name,value){fs.writeFileSync(W+'/'+name,JSON.stringify(value,null,2)+'\n',{flag:'wx',mode:0o600});}
async function waitFile(name,timeout){const until=Date.now()+timeout;while(!fs.existsSync(W+'/'+name)){if(Date.now()>until)throw Error('LAB_WAIT_TIMEOUT:'+name);await sleep(5000);}return read(W+'/'+name);}
async function main(){
 C.native();assert.equal(require('os').hostname(),'monitor-phase11-lab');assert.equal(fs.readFileSync('/sys/class/dmi/id/sys_vendor','utf8').trim(),'QEMU');
 const proof=await waitFile('PRE-RESTORE.json',10800000);assert.equal(proof.verified,true);
 const pin=read(W+'/PACKAGE.json').manifestSha256;U.packageCheck(pin);C.guard();
 // Install only the fictitious PKI prepared for this child disk, preserving originals.
 const A=U.A,old=A.state(),oldSettings=A.legacy('settings'),pr='/etc/la-plata-it-monitor-pilot/private/';
 assert.equal(old.id,proof.sourceDeploymentId);
 // Exercise actual overlap: a protected backup must finish, never be killed by setup/update.
 C.run('/usr/bin/systemctl',['start','--no-block','la-plata-it-monitor-pilot-backup.service']);const backupStarted=Date.now(),backupSamples=[];
 await U.quiesceBackup({run:(exe,args,...rest)=>{const actual=[...args];if(actual[0]==='show'&&actual[1]==='la-plata-it-monitor-pilot-backup.service')actual[3]+=',MemoryPeak,MemoryCurrent';const text=C.run(exe,actual,...rest);if(actual[0]==='show')backupSamples.push(Object.fromEntries(text.split('\n').map(s=>s.split('='))));return text;}});
 save('BACKUP-QUIESCENCE.json',{at:new Date().toISOString(),actualBackupWaited:true,elapsedSeconds:(Date.now()-backupStarted)/1000,lockCleared:!fs.existsSync('/run/la-plata-it-monitor-pilot/backup.lock'),samples:backupSamples,productionModified:false});A.legacy('stop');
 try{for(const [name,source]of [['server-cert.pem','server-cert.pem'],['server-key.pem','server-key.pem'],['backend-ca.pem','tls-cert.pem']]){const stat=fs.statSync(pr+name);fs.copyFileSync('/home/lab/auth-release-secrets/'+source,pr+name);fs.chownSync(pr+name,0,stat.gid);fs.chmodSync(pr+name,0o640);}
 C.run('/usr/bin/systemctl',['reset-failed','la-plata-it-monitor-pilot.service','la-plata-it-monitor-pilot-guard.service']);C.run('/usr/bin/node',[C.TOOLS+'/authorization.cjs','grant','--confirm=AUTHORIZE_PERSISTENT_BACKEND','--reference=AUTH_NATIVE_LAB_FIXTURE']);C.run('/usr/bin/systemctl',['start','la-plata-it-monitor-pilot.service'],420000);C.run('/usr/bin/systemctl',['start','la-plata-it-monitor-pilot-guard.timer','la-plata-it-monitor-pilot-backup.timer']);assert.equal(A.legacy('health_wait').ready,true);assert.deepEqual(A.legacy('settings'),oldSettings);
 }catch(e){save('TLS-SETUP-FAILED.json',{error:e.message,productionModified:false});throw e;}
 // Instrument the real migration call, without replacing or skipping the worker.
 const originalRun=C.run;let compared=false;
 C.run=function(exe,args,...rest){if(exe==='/usr/sbin/runuser'&&args.includes(D+'/migrate-worker.mjs')){
   originalRun('/usr/bin/python3',['/home/lab/auth-release-input/development/auth-release-20261204/linux/preserve-migration.py','before'],2400000);
   const value=originalRun(exe,args,...rest);
   originalRun('/usr/bin/python3',['/home/lab/auth-release-input/development/auth-release-20261204/linux/preserve-migration.py','after'],2400000);compared=true;return value;
  }return originalRun(exe,args,...rest);};
 let injected=false;
 try{await U.apply(pin,{failure:async before=>{
   assert.equal(compared,true);assert.equal(read('/run/la-plata-it-monitor-pilot/status.json').ok,true);U.unchangedSettings(before);
   save('LAB-READY.json',{at:new Date().toISOString(),manifestSha256:pin,deployment:A.state(),schema:21,guardian:true,https:A.legacy('health_wait').ready,settingsPreserved:true});
   const confirmed=await waitFile('BRIDGE-VERIFIED.json',7200000);assert.equal(confirmed.passed,true);assert.equal(confirmed.packageManifestSha256,pin);
   const legacy=await waitFile('LEGACY-TRANSITION-VERIFIED.json',900000);assert.equal(legacy.passed,true);assert.equal(legacy.packageManifestSha256,pin);
   C.run('/usr/bin/systemctl',['restart','la-plata-it-monitor-pilot.service'],420000);assert.equal(A.legacy('health_wait').ready,true);C.guard();U.unchangedSettings(before);
   save('RESTART-VERIFIED.json',{at:new Date().toISOString(),serviceRestart:true,guardian:true,https:true,intervalsPreserved:true});
   const restored=await waitFile('POST-RESTORE-VERIFIED.json',10800000);assert.equal(restored.verified,true);assert.equal(restored.sourceSchema,21);
   // Genuine guardian failure: corrupt a manifested file in this disposable release.
   const file=fs.realpathSync(ROOT+'/current')+'/backend/src/windows-service/runtime.js';fs.appendFileSync(file,'\n// isolated deliberate integrity fault\n');
   let rejected=false;try{C.run('/usr/bin/systemctl',['start','la-plata-it-monitor-pilot-guard.service']);}catch{rejected=true;}
   assert.equal(rejected,true);const guard=read('/run/la-plata-it-monitor-pilot/status.json');assert.equal(guard.ok,false);assert.ok(guard.reasons.includes('deployment_integrity_mismatch'));
   save('INJECTED-FAULT.json',{at:new Date().toISOString(),guardian:guard,productionModified:false});injected=true;throw Error('LAB_CONTROLLED_INTEGRITY_FAULT');
 }});throw Error('LAB_FAULT_NOT_INJECTED');}catch(e){
   if(!injected||e.message!=='update_failed;previous_runtime_recovered')throw e;
   const rollback=read(W+'/ROLLBACK.json');assert.equal(rollback.schemaRetained,21);assert.equal(rollback.guard.ok,true);assert.equal(rollback.health.ready,true);assert.equal(rollback.cause,'LAB_CONTROLLED_INTEGRITY_FAULT');
   save('INTEGRAL-RESULT.json',{at:new Date().toISOString(),passed:true,manifestSha256:pin,automaticRollback:true,oldRuntimeOn021:true,guard:rollback.guard,health:rollback.health,productionModified:false});
 }
}
main().catch(e=>{save('INTEGRAL-FAILED-'+Date.now()+'.json',{at:new Date().toISOString(),error:e.message,productionModified:false});console.error(e.message);process.exitCode=1;});

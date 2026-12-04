// Code-only promotion using the already verified 6.5.42 deployment primitives.
const fs=require('node:fs'),path=require('node:path'),Module=require('node:module'),crypto=require('node:crypto');
const ROOT='/opt/la-plata-it-monitor-pilot',UNIT='la-plata-it-monitor-pilot',TOOLS=ROOT+'/tools/production-6518';
const STAGE='/var/lib/la-plata-it-monitor-pilot/staging/6542-r5-943bbc69217342a89044c61370a9efcf';
const APPROVED_MANIFEST='8ce6658398fa0f6769d783067cf364c6480dc1fbdadd29d1b3acd774d6807d54';
const WORK='/var/lib/la-plata-it-monitor-pilot/dvr-administration-validation-r4';
const FILES=["backend/src/app.js","backend/src/routes/inventory.js","backend/src/inventory/dvr-overview.js"];
const hash=b=>crypto.createHash('sha256').update(b).digest('hex');
function validatePatch(patch,receipt){
 if(patch.length!==3||new Set(patch.map(x=>x.file)).size!==3||patch.some(x=>!FILES.includes(x.file)||typeof x.content!=='string'||Buffer.byteLength(x.content)>200000||(x.file==='backend/src/inventory/dvr-overview.js'?x.beforeSha256!==null:! /^[a-f0-9]{64}$/.test(x.beforeSha256))))throw Error('patch_scope');
 if(!Number.isFinite(Date.parse(receipt.at))||receipt.passed!==true||receipt.nodeMajor!==24||receipt.postgresMajor!==16||receipt.privateNetwork!==true||receipt.temporaryClusterRemoved!==true||receipt.productionModified!==false||receipt.totals.fail!==0||receipt.totals.skipped!==0||receipt.totals.pass<30||Date.now()-Date.parse(receipt.at)>86400000||Date.parse(receipt.at)>Date.now()+1000)throw Error('native_receipt');
 for(const row of patch)if(receipt.patchHashes[row.file]!==hash(row.content))throw Error('untested_patch');
}
async function waitForBackup(a,{attempts=120,sleep=()=>new Promise(r=>setTimeout(r,1000))}={}){for(let i=0;i<attempts;i++){const state=a.run('/usr/bin/systemctl',['show',UNIT+'-backup.service','-p','Result,ExecMainStatus,ActiveState']);if(state.includes('ActiveState=failed'))throw Error('backup_failed');if(state.includes('ActiveState=inactive')){if(!state.includes('Result=success')||!state.includes('ExecMainStatus=0'))throw Error('backup_failed');return;}await sleep();}throw Error('backup_incomplete');}
function primitives(){
 const manifest=JSON.parse(fs.readFileSync(STAGE+'/MANIFEST.json'));if(hash(fs.readFileSync(STAGE+'/MANIFEST.json'))!==APPROVED_MANIFEST)throw Error('original_manifest_changed');
 for(const row of [...manifest.files,...manifest.support]){
  if(!/^[A-Za-z0-9_@.+/=-]+$/.test(row.file)||row.file.split('/').some(x=>['.','..',''].includes(x)))throw Error('original_manifest_path');
  let p=path.join(STAGE,row.file);for(;;){const s=fs.lstatSync(p);if(s.isSymbolicLink()||s.uid!==0||(s.mode&0o022))throw Error('original_file_unprotected');const parent=path.dirname(p);if(parent===p)break;p=parent;}
  if(hash(fs.readFileSync(path.join(STAGE,row.file)))!==row.sha256)throw Error('original_payload_changed');
 }
 const source=fs.readFileSync(STAGE+'/updater.cjs','utf8'),m=new Module(STAGE+'/updater.cjs',module);m.filename=STAGE+'/updater.cjs';m.paths=Module._nodeModulePaths(STAGE);
 m._compile(source+'\nmodule.exports.clockPromotion={state,integrity,secure,run,legacy,bootHashes,ownNftHash,unitStates,unchangedProtections,snapshotRelease,publishRelease,verifyAfter,dataSummary};\n',m.filename);
 return {a:m.exports.clockPromotion,policy:require(STAGE+'/policy.cjs')};
}
async function promote(patch,confirm){
 if(process.platform!=='linux'||process.getuid()!==0||!/^v24\./.test(process.version)||confirm!=='APPLY_DVR_INVENTORY_ADMINISTRATION')throw Error('explicit_linux_action_required');
 const {a,policy}=primitives();a.secure(WORK);const receipt=JSON.parse(fs.readFileSync(a.secure(WORK+'/NATIVE.json')));validatePatch(patch,receipt);const tls=JSON.parse(fs.readFileSync(a.secure(WORK+'/HTTPS-NATIVE.json')));if(tls.passed!==true||tls.nodeMajor!==24||tls.privateNetwork!==true||tls.productionModified!==false||tls.databaseAccess!==false||!Number.isFinite(Date.parse(tls.at))||tls.payloadSha256!=='04bdf06c5c5cb3d190044f7d4acea555381c10d5562ce5f2acf2a03316e2d2f8'||Date.now()-Date.parse(tls.at)>86400000||Date.parse(tls.at)>Date.now()+1000||hash(fs.readFileSync(a.secure(WORK+'/https-request.cjs')))!=='fd067994dd4af910b382b951486c3e050b0ddb997997846ee0f7ea77aff9638d')throw Error('native_https_receipt');
 const smoke=JSON.parse(fs.readFileSync(a.secure(WORK+'/WINDOWS-SMOKE.json')));if(smoke.native!==true||smoke.embeddedFrontend!==true||smoke.productionPolicy!==true||smoke.centralHttpsConnected!==true||smoke.authorizationRestored!==true||smoke.unexpectedWrites!==0||smoke.directDvrRequests!==0||smoke.javascriptErrors!==0||smoke.executableSha256!=='190aa2394aa00627ed39dfdfd28461ea1fcbfac75490e5a108f9a3c52486ec76'||!Number.isFinite(Date.parse(smoke.at))||Date.now()-Date.parse(smoke.at)>3600000||Date.parse(smoke.at)>Date.now()+1000)throw Error('native_windows_smoke');
 const lock='/run/lock/la-plata-monitor-deploy.lock',fd=fs.openSync(lock,'wx',0o600);let before,oldManifest,candidate;
 const id=()=>new Date().toISOString().replace(/[-:]/g,'').replace(/\.\d+Z$/,'Z')+'-'+crypto.randomBytes(4).toString('hex');
 const save=(name,data)=>{const dest=WORK+'/'+name;if(fs.existsSync(dest))throw Error('receipt_exists');fs.writeFileSync(dest,JSON.stringify(data,null,2)+'\n',{mode:0o600,flag:'wx'});};
 const start=()=>{a.unchangedProtections(before);a.run('/usr/bin/node',[TOOLS+'/authorization.cjs','grant','--confirm=AUTHORIZE_PERSISTENT_BACKEND','--reference=DVR_INVENTORY_ADMINISTRATION_2026_11_14']);a.run('/usr/bin/systemctl',['reset-failed',UNIT+'.service',UNIT+'-guard.service']);a.run('/usr/bin/systemctl',['start',UNIT+'.service'],420000);a.run('/usr/bin/systemctl',['start',UNIT+'-guard.timer',UNIT+'-backup.timer']);};
 let phase='validate';const observed=operations=>Object.fromEntries(Object.entries(operations).map(([name,fn])=>[name,async()=>{phase=name;try{return await fn();}catch(error){const category=/^[a-z0-9_;]+$/.test(error.message||'')?error.message:error.code==='ERR_ASSERTION'?'assertion_failed':'verification_failed';const dest=WORK+'/FAILURE-'+name+'.json';if(!fs.existsSync(dest))fs.writeFileSync(dest,JSON.stringify({at:new Date().toISOString(),phase:name,checkpoint:error.checkpoint||null,category}),{mode:0o600,flag:'wx'});throw error;}}]));
 try{return await policy.execute(observed({
  validate:async()=>{
   const deployment=a.state();if(deployment.stage!=='6.5.42-dvr-inventory-rollback'||deployment.id!=='20261114T115338Z-deb29455'||deployment.schemaHash!=='fbb18366a859eac691c4c7e0288cac7393773927ab0b633ef23d4935e9aa19ce'||deployment.toolingHash!=='53cf061cd7e37e51dfdf618dbf79e7de54e5900aad26145187e8b63624f1fba0')throw Error('live_baseline_changed');
   oldManifest=a.integrity(deployment);for(const row of patch){const file=ROOT+'/releases/'+deployment.id+'/'+row.file;if(row.beforeSha256===null?fs.existsSync(file):hash(fs.readFileSync(a.secure(file)))!==row.beforeSha256)throw Error('source_baseline_changed');}
   before={deployment,units:a.unitStates(),settings:a.legacy('settings'),health:a.legacy('health_wait'),boot:a.bootHashes(),ownNftHash:a.ownNftHash(),protected:a.legacy('protected'),foreignNft:a.legacy('foreign_nft')};
   if(before.settings.migrations.length!==19||before.health.scheduler_status!=='active')throw Error('operating_state_changed');
   a.run('/usr/bin/systemctl',['start',UNIT+'-backup.service'],240000);await waitForBackup(a);
   const dir='/var/backups/la-plata-it-monitor-pilot',latest=fs.readdirSync(dir).filter(x=>x.endsWith('.dump.cms')).map(x=>path.join(dir,x)).sort((x,y)=>fs.statSync(y).mtimeMs-fs.statSync(x).mtimeMs)[0];if(!latest||Date.now()-fs.statSync(latest).mtimeMs>600000)throw Error('fresh_backup_missing');const meta=JSON.parse(fs.readFileSync(a.secure(latest+'.json')));if(meta.sha256!==hash(fs.readFileSync(a.secure(latest))))throw Error('backup_checksum');before.backup={file:latest,sha256:meta.sha256};before.api=await require(WORK+'/verify-api.cjs').verify({before:true});
   if(JSON.stringify(a.legacy('settings'))!==JSON.stringify(before.settings))throw Error('settings_changed');a.unchangedProtections(before);save('PROMOTION-BEFORE.json',before);
   candidate=id();const dest=a.snapshotRelease(ROOT+'/releases/'+deployment.id,candidate);for(const row of patch){const file=dest+'/'+row.file;fs.writeFileSync(file,row.content,{mode:0o644});fs.chmodSync(file,0o644);}
  },
  stop:async()=>a.legacy('stop'),
  migrate:async()=>{}, // Intentionally no DDL, ledger changes or migrations in this code-only update.
  switchRelease:async()=>{const files=oldManifest.files.map(row=>{const p=patch.find(p=>'release/'+p.file===row.file);return p?{...row,sha256:hash(p.content)}:row;});for(const p of patch)if(p.beforeSha256===null){if(files.some(r=>r.file==='release/'+p.file))throw Error('new_file_already_listed');files.push({file:'release/'+p.file,sha256:hash(p.content)});}for(const p of patch)if(!files.some(r=>r.file==='release/'+p.file&&r.sha256===hash(p.content)))throw Error('manifest_patch_missing');a.publishRelease(before,candidate,files,'6.5.42-dvr-inventory',{clockIntervalSeconds:300,dvrStreamingFallback:true,dvrConnectionMessages:true,dvrOfflinePresentation:true,independentCameraObservations:true,isapiMetadataCache:true,dvrInventoryReadOnly:true});},
  authorizeAndStart:async()=>start(),
  verify:async()=>{const health=a.verifyAfter(before);const exported=a.run('/usr/bin/node',['--input-type=module','-e',"import{CLOCK_INTERVAL_SECONDS}from'file://"+ROOT+"/current/backend/src/diagnostics/clock.js';console.log(CLOCK_INTERVAL_SECONDS)"]);if(exported!=='300')throw Error('clock_interval_wrong');const streaming=a.run('/usr/bin/node',['--input-type=module','-e',"import{STREAMING_CHANNELS_PATH}from'file://"+ROOT+"/current/backend/src/adapters/recorders/hikvision/transport.js';console.log(STREAMING_CHANNELS_PATH)"]);if(streaming!=='/ISAPI/Streaming/channels')throw Error('streaming_path_wrong');const serializer=a.run('/usr/bin/node',['--input-type=module','-e',"import{detectionDiagnostic}from'file://"+ROOT+"/current/backend/src/routes/discovery.js';console.log(typeof detectionDiagnostic)"]);if(serializer!=='function')throw Error('diagnostic_serializer_missing');const api=await require(WORK+'/verify-api.cjs').verify();save('APPLIED.json',{api,at:new Date().toISOString(),deployment:a.state(),health,clockIntervalSeconds:300,migrationsApplied:0,otherIntervalsChanged:false,protectionsUnchanged:true,backupVerified:true});},
  rollbackRetainingSchema:async()=>{const prior=id();a.snapshotRelease(ROOT+'/releases/'+before.deployment.id,prior);a.publishRelease(before,prior,oldManifest.files,'6.5.42-dvr-inventory-rollback',{clockIntervalSeconds:300});},
  verifyRollback:async()=>{save('ROLLBACK.json',{health:a.verifyAfter(before),clockIntervalSeconds:300,migrationsApplied:0});},
  failClosed:async()=>a.run('/usr/bin/systemctl',['stop',UNIT+'.service'])
 }));}finally{fs.closeSync(fd);fs.unlinkSync(lock);}
}
async function rollback(confirm){
 if(process.platform!=='linux'||process.getuid()!==0||confirm!=='ROLLBACK_DVR_INVENTORY_ADMINISTRATION')throw Error('explicit_linux_rollback_required');
 const {a}=primitives(),before=JSON.parse(fs.readFileSync(a.secure(WORK+'/PROMOTION-BEFORE.json'))),current=a.state();
 if(current.stage!=='6.5.42-dvr-inventory'||current.baseDeploymentId!==before.deployment.id||current.toolingHash!==before.deployment.toolingHash||current.schemaHash!==before.deployment.schemaHash)throw Error('rollback_baseline_changed');
 const fd=fs.openSync('/run/lock/la-plata-monitor-deploy.lock','wx',0o600);let stopped=false;
 try{
  a.unchangedProtections(before);const manifest=JSON.parse(fs.readFileSync(a.secure(ROOT+'/manifests/'+before.deployment.id+'.json')));
  for(const row of manifest.files){const file=row.file.startsWith('linux/')?ROOT+'/tools/'+row.file.slice(6):ROOT+'/releases/'+before.deployment.id+'/'+row.file.slice(8);if(hash(fs.readFileSync(a.secure(file)))!==row.sha256)throw Error('rollback_source_changed');}
  stopped=true;a.legacy('stop');const prior=new Date().toISOString().replace(/[-:]/g,'').replace(/\.\d+Z$/,'Z')+'-'+crypto.randomBytes(4).toString('hex');a.snapshotRelease(ROOT+'/releases/'+before.deployment.id,prior);a.publishRelease(before,prior,manifest.files,'6.5.42-dvr-inventory-rollback',{clockIntervalSeconds:300});a.unchangedProtections(before);
  a.run('/usr/bin/node',[TOOLS+'/authorization.cjs','grant','--confirm=AUTHORIZE_PERSISTENT_BACKEND','--reference=ROLLBACK_DVR_INVENTORY_ADMINISTRATION_2026_11_14']);a.run('/usr/bin/systemctl',['reset-failed',UNIT+'.service',UNIT+'-guard.service']);a.run('/usr/bin/systemctl',['start',UNIT+'.service'],420000);a.run('/usr/bin/systemctl',['start',UNIT+'-guard.timer',UNIT+'-backup.timer']);return {rolledBack:true,health:a.verifyAfter(before),schemaUnchanged:true};
 }catch(error){if(stopped)a.run('/usr/bin/systemctl',['stop',UNIT+'.service']);throw error;}finally{fs.closeSync(fd);fs.unlinkSync('/run/lock/la-plata-monitor-deploy.lock');}
}
module.exports={validatePatch,promote,rollback,waitForBackup};


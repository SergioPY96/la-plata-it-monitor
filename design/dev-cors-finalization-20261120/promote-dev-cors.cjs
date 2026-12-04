// Narrow code/config promotion; uses the verified installed updater and guardian.
const fs=require('fs'),path=require('path'),crypto=require('crypto'),Module=require('module');
const ROOT='/opt/la-plata-it-monitor-pilot',UNIT='la-plata-it-monitor-pilot',TOOLS=ROOT+'/tools/production-6518',WORK='/var/lib/la-plata-it-monitor-pilot/dev-cors-validation-20261120';
const FILE='backend/src/middleware/branches-cors.js',ORIGIN='http://127.0.0.1:1430';
const hash=b=>crypto.createHash('sha256').update(b).digest('hex');
function appendOrigin(source,parse){
 const old=parse(source),lines=source.split(/\r?\n/).filter(x=>/^\s*(?:export\s+)?CORS_ALLOWED_ORIGINS\s*=/.test(x));
 if(lines.length!==1)throw Error('cors_configuration_ambiguous');
 const origins=(old.CORS_ALLOWED_ORIGINS||'').split(',').map(x=>x.trim()).filter(Boolean);
 if(JSON.stringify(origins)!==JSON.stringify(['http://tauri.localhost','https://tauri.localhost']))throw Error('cors_baseline_changed');
 const updated=source.replace(/^\s*(?:export\s+)?CORS_ALLOWED_ORIGINS\s*=.*$/m,'CORS_ALLOWED_ORIGINS='+origins.concat(ORIGIN).join(','));
 const next=parse(updated);if(next.CORS_ALLOWED_ORIGINS!==origins.concat(ORIGIN).join(','))throw Error('cors_parse_changed');
 delete old.CORS_ALLOWED_ORIGINS;delete next.CORS_ALLOWED_ORIGINS;
 if(JSON.stringify(old)!==JSON.stringify(next))throw Error('unrelated_configuration_changed');return updated;
}
function receiptValid(r,patch){
 if(!r.passed||r.nodeMajor!==24||r.postgresMajor!==16||!r.privateNetwork||!r.protectedProfile||!r.temporaryClusterRemoved||r.productionModified!==false||r.totals.fail!==0||r.totals.skipped!==0||r.totals.pass<30||Date.now()-Date.parse(r.at)>86400000||Date.parse(r.at)>Date.now()+1000||!Number.isFinite(Date.parse(r.at))||r.patchHashes[FILE]!==hash(patch.content))throw Error('native_receipt_invalid');
 if(patch.file!==FILE||patch.beforeSha256!=='cefdc8e023e299e8bb2ed8f02dbb1db37ddc7b4a66856a0ea334a36bce7f502a'||hash(patch.content)!=='b22a148e9db6be04464588538b9111e39377820ada2f801d2f4bc7242529875a')throw Error('patch_outside_approval');
}
async function main(confirm){
 if(process.platform!=='linux'||process.getuid()!==0||confirm!=='APPLY_EXACT_DEV_CORS_20261120')throw Error('explicit_authorization_required');
 // Load only existing verified primitives; no manager, guardian or policy replacement.
 const original=WORK+'/original-promotion.cjs',source=fs.readFileSync(original,'utf8');
 if(hash(source)!==process.env.APPROVED_PROMOTION_SHA256)throw Error('promotion_source_changed');
 const m=new Module(original,module);m.filename=original;m.paths=Module._nodeModulePaths(WORK);m._compile(source+'\nmodule.exports.primitives=primitives;',original);
 const {a,policy}=m.exports.primitives();a.secure(WORK);a.secure(original);
 const patch=JSON.parse(fs.readFileSync(a.secure(WORK+'/PATCH.json'))).patch;
 receiptValid(JSON.parse(fs.readFileSync(a.secure(WORK+'/NATIVE.json'))),patch);
 const env='/etc/la-plata-it-monitor-pilot/private/backend.env',envBackup=WORK+'/backend.env.before';
 const fd=fs.openSync('/run/lock/la-plata-monitor-deploy.lock','wx',0o600);let before,oldManifest,candidate,changed=false;
 const id=()=>new Date().toISOString().replace(/[-:]/g,'').replace(/\.\d+Z$/,'Z')+'-'+crypto.randomBytes(4).toString('hex');
 const save=(f,v)=>fs.writeFileSync(WORK+'/'+f,JSON.stringify(v,null,2)+'\n',{mode:0o600,flag:'wx'});
 const replaceEnv=b=>{const st=fs.statSync(a.secure(env));const p=env+'.cors.next';fs.writeFileSync(p,b,{mode:st.mode&0o777,flag:'wx'});fs.chownSync(p,st.uid,st.gid);fs.chmodSync(p,st.mode&0o777);fs.renameSync(p,env);};
 const start=()=>{a.unchangedProtections(before);a.run('/usr/bin/node',[TOOLS+'/authorization.cjs','grant','--confirm=AUTHORIZE_PERSISTENT_BACKEND','--reference=EXACT_DEV_CORS_20261120']);a.run('/usr/bin/systemctl',['reset-failed',UNIT+'.service',UNIT+'-guard.service']);a.run('/usr/bin/systemctl',['start',UNIT+'.service'],420000);a.run('/usr/bin/systemctl',['start',UNIT+'-guard.timer',UNIT+'-backup.timer']);};
 try{return await policy.execute({
 validate:async()=>{
  const deployment=a.state();if(deployment.id!=='20261120T130400Z-0e56934a'||deployment.stage!=='6.5.42-chanstatuslist-pilot'||deployment.schemaHash!=='fbb18366a859eac691c4c7e0288cac7393773927ab0b633ef23d4935e9aa19ce'||deployment.toolingHash!=='53cf061cd7e37e51dfdf618dbf79e7de54e5900aad26145187e8b63624f1fba0')throw Error('deployment_baseline_changed');
  oldManifest=a.integrity(deployment);if(hash(fs.readFileSync(a.secure(ROOT+'/releases/'+deployment.id+'/'+FILE)))!==patch.beforeSha256)throw Error('source_baseline_changed');
  const originalEnv=fs.readFileSync(a.secure(env));if(hash(originalEnv)!=='3c38412e2cf97a3ce86208af071a56dc05b3bd2dab4f9f7005c08a9621100fb8')throw Error('environment_baseline_changed');
  appendOrigin(originalEnv.toString(),require(ROOT+'/current/node_modules/dotenv').parse);
  before={deployment,units:a.unitStates(),settings:a.legacy('settings'),health:a.legacy('health_wait'),boot:a.bootHashes(),ownNftHash:a.ownNftHash(),protected:a.legacy('protected'),foreignNft:a.legacy('foreign_nft')};
  if(before.settings.migrations.length!==19||!before.health.ready)throw Error('runtime_baseline_changed');
  a.run('/usr/bin/systemctl',['start',UNIT+'-backup.service'],240000);await m.exports.waitForBackup(a);
  const dir='/var/backups/la-plata-it-monitor-pilot',latest=fs.readdirSync(dir).filter(x=>x.endsWith('.dump.cms')).map(x=>path.join(dir,x)).sort((x,y)=>fs.statSync(y).mtimeMs-fs.statSync(x).mtimeMs)[0];
  if(!latest||Date.now()-fs.statSync(latest).mtimeMs>600000)throw Error('fresh_backup_missing');const meta=JSON.parse(fs.readFileSync(a.secure(latest+'.json')));if(meta.sha256!==hash(fs.readFileSync(a.secure(latest))))throw Error('backup_checksum');before.backup={file:latest,sha256:meta.sha256};
  a.unchangedProtections(before);save('PROMOTION-BEFORE.json',before);fs.writeFileSync(envBackup,originalEnv,{mode:0o600,flag:'wx'});
  candidate=id();const dest=a.snapshotRelease(ROOT+'/releases/'+deployment.id,candidate);fs.writeFileSync(dest+'/'+FILE,patch.content,{mode:0o644});
 },
 stop:async()=>a.legacy('stop'),migrate:async()=>{},
 switchRelease:async()=>{changed=true;const source=fs.readFileSync(envBackup,'utf8');replaceEnv(appendOrigin(source,require(ROOT+'/current/node_modules/dotenv').parse));const files=oldManifest.files.map(row=>row.file==='release/'+FILE?{...row,sha256:hash(patch.content)}:row);if(!files.some(r=>r.file==='release/'+FILE&&r.sha256===hash(patch.content)))throw Error('manifest_patch_missing');a.publishRelease(before,candidate,files,'6.5.42-dev-cors-readonly',{exactDevelopmentCors:true});},
 authorizeAndStart:async()=>start(),
 verify:async()=>{const health=a.verifyAfter(before);save('APPLIED.json',{at:new Date().toISOString(),deployment:a.state(),health,migrationsApplied:0,settingsPreserved:true,protectionsPreserved:true,environmentSha256:hash(fs.readFileSync(env)),backupVerified:true});},
 rollbackRetainingSchema:async()=>{if(changed)replaceEnv(fs.readFileSync(envBackup));const prior=id();a.snapshotRelease(ROOT+'/releases/'+before.deployment.id,prior);a.publishRelease(before,prior,oldManifest.files,before.deployment.stage);},
 verifyRollback:async()=>save('ROLLBACK.json',{at:new Date().toISOString(),health:a.verifyAfter(before),environmentRestored:hash(fs.readFileSync(env))===hash(fs.readFileSync(envBackup))}),
 failClosed:async()=>a.run('/usr/bin/systemctl',['stop',UNIT+'.service'])
 });}finally{fs.closeSync(fd);fs.unlinkSync('/run/lock/la-plata-monitor-deploy.lock');}
}
module.exports={appendOrigin,receiptValid};if(require.main===module)main(process.argv[2]).then(r=>console.log(JSON.stringify({completed:true,result:r}))).catch(e=>{console.error(JSON.stringify({completed:false,reason:e.message}));process.exitCode=1;});

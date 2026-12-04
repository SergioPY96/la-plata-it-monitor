// Operator-only rollback; never invoked by the desktop application.
const fs=require('fs'),Module=require('module'),crypto=require('crypto');
const ROOT='/opt/la-plata-it-monitor-pilot',WORK='/var/lib/la-plata-it-monitor-pilot/dev-cors-validation-20261120',UNIT='la-plata-it-monitor-pilot',TOOLS=ROOT+'/tools/production-6518';
const hash=b=>crypto.createHash('sha256').update(b).digest('hex');
function rollback(confirm){
 if(process.platform!=='linux'||process.getuid()!==0||confirm!=='ROLLBACK_EXACT_DEV_CORS_20261120')throw Error('explicit_rollback_required');
 const file=WORK+'/original-promotion.cjs',source=fs.readFileSync(file,'utf8');if(hash(source)!=='81dcd1081d5ef42ef7a7ab00aac7a9983b1a1900ee3041ad6fa9923e56d77f42')throw Error('updater_source_changed');
 const m=new Module(file,module);m.filename=file;m.paths=Module._nodeModulePaths(WORK);m._compile(source+'\nmodule.exports.primitives=primitives;',file);const {a}=m.exports.primitives();a.secure(file);
 const before=JSON.parse(fs.readFileSync(a.secure(WORK+'/PROMOTION-BEFORE.json'))),applied=JSON.parse(fs.readFileSync(a.secure(WORK+'/APPLIED.json'))),current=a.state();
 if(current.id!==applied.deployment.id||current.stage!=='6.5.42-dev-cors-readonly'||current.baseDeploymentId!==before.deployment.id||current.schemaHash!==before.deployment.schemaHash||current.toolingHash!==before.deployment.toolingHash)throw Error('rollback_baseline_changed');a.integrity(current);a.unchangedProtections(before);
 const manifest=JSON.parse(fs.readFileSync(a.secure(ROOT+'/manifests/'+before.deployment.id+'.json')));
 for(const r of manifest.files){const p=r.file.startsWith('linux/')?ROOT+'/tools/'+r.file.slice(6):ROOT+'/releases/'+before.deployment.id+'/'+r.file.slice(8);if(hash(fs.readFileSync(a.secure(p)))!==r.sha256)throw Error('rollback_source_changed');}
 const env='/etc/la-plata-it-monitor-pilot/private/backend.env',backup=fs.readFileSync(a.secure(WORK+'/backend.env.before'));
 if(hash(backup)!=='3c38412e2cf97a3ce86208af071a56dc05b3bd2dab4f9f7005c08a9621100fb8'||hash(fs.readFileSync(a.secure(env)))!==applied.environmentSha256)throw Error('rollback_configuration_changed');
 const lock='/run/lock/la-plata-monitor-deploy.lock',fd=fs.openSync(lock,'wx',0o600);let stopped=false;
 try{stopped=true;a.legacy('stop');const st=fs.statSync(env),temp=env+'.cors-rollback.next';fs.writeFileSync(temp,backup,{mode:st.mode&0o777,flag:'wx'});fs.chownSync(temp,st.uid,st.gid);fs.renameSync(temp,env);
  const id=new Date().toISOString().replace(/[-:]/g,'').replace(/\.\d+Z$/,'Z')+'-'+crypto.randomBytes(4).toString('hex');a.snapshotRelease(ROOT+'/releases/'+before.deployment.id,id);a.publishRelease(before,id,manifest.files,before.deployment.stage);a.unchangedProtections(before);
  a.run('/usr/bin/node',[TOOLS+'/authorization.cjs','grant','--confirm=AUTHORIZE_PERSISTENT_BACKEND','--reference=ROLLBACK_EXACT_DEV_CORS_20261120']);a.run('/usr/bin/systemctl',['reset-failed',UNIT+'.service',UNIT+'-guard.service']);a.run('/usr/bin/systemctl',['start',UNIT+'.service'],420000);a.run('/usr/bin/systemctl',['start',UNIT+'-guard.timer',UNIT+'-backup.timer']);
  const result={at:new Date().toISOString(),rolledBack:true,health:a.verifyAfter(before),schemaUnchanged:true,settingsPreserved:true};fs.writeFileSync(WORK+'/MANUAL-ROLLBACK.json',JSON.stringify(result,null,2),{mode:0o600,flag:'wx'});return result;
 }catch(e){if(stopped)a.run('/usr/bin/systemctl',['stop',UNIT+'.service']);throw e;}finally{fs.closeSync(fd);fs.unlinkSync(lock);}
}
module.exports={rollback};if(require.main===module){try{console.log(JSON.stringify(rollback(process.argv[2])));}catch(e){console.error(JSON.stringify({rolledBack:false,reason:e.message}));process.exitCode=1;}}

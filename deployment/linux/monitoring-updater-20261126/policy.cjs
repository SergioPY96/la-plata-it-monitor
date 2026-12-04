const crypto=require('node:crypto');
const digest=value=>crypto.createHash('sha256').update(value).digest('hex');
const FROM='019_dvr_hdd_event_evidence.sql',TO='020_monitoring_execution_trace.sql';
const FROM_SHA='28e230e34ebf112a86b86356a09a41e751af037a41b23b135cef4de83805736e',TO_SHA='11078848606a2fde4dfb681833b424687aa6aa54962505022b6fda69131ea3ec';
const FROM_SCHEMA='fbb18366a859eac691c4c7e0288cac7393773927ab0b633ef23d4935e9aa19ce',TO_SCHEMA='a8c18e241347d2d2bd484d58440bb108b003feb5b082472dbf0c2c2ae262b7e0';
const treeHash=(files,prefix)=>digest(files.filter(x=>x.file.startsWith(prefix)).map(x=>x.file+':'+x.sha256).sort().join('\n'));
function scope(manifest,baseline){
 if(!manifest||!baseline||manifest.format!=='protected-monitoring-update-019-020-v1'||manifest.stage!=='6.5.42-monitoring-phase1.1'||manifest.monitoringDefaultsChanged!==false||manifest.securityToolsReplaced!==false||manifest.productionDeploymentApproved!==false||manifest.baselineSha256!==digest(JSON.stringify(baseline))||!Array.isArray(manifest.files)||!Array.isArray(manifest.support))throw Error('package_scope_mismatch');
 const sql=manifest.files.filter(x=>/^release\/database\/migrations\/\d+_[a-z0-9_]+\.sql$/.test(x.file)).sort((a,b)=>a.file.localeCompare(b.file));
 if(sql.length!==20||new Set(sql.map(x=>x.file)).size!==20)throw Error('only_019_to_020_allowed');
 for(let i=0;i<20;i++)if(!sql[i].file.split('/').at(-1).startsWith(String(i+1).padStart(3,'0')+'_'))throw Error('migration_sequence_mismatch');
 if(sql[18].file!=='release/database/migrations/'+FROM||sql[18].sha256!==FROM_SHA||sql[19].file!=='release/database/migrations/'+TO||sql[19].sha256!==TO_SHA||treeHash(sql.slice(0,19),'release/database/migrations/')!==FROM_SCHEMA||treeHash(sql,'release/database/migrations/')!==TO_SCHEMA)throw Error('transition_checksum_mismatch');
 return sql;
}
function validate(state,history,manifest,baseline){
 if(!baseline||!['production','isolated_lab'].includes(baseline.environment)||!baseline.deployment||baseline.transition!=='019_020')throw Error('baseline_invalid');
 for(const [key,value] of Object.entries(baseline.deployment))if(state[key]!==value)throw Error('installed_baseline_mismatch:'+key);
 if(!/^\d{8}T\d{6}Z-[a-f0-9]{8}$/.test(state.id||'')||state.schemaHash!==FROM_SCHEMA||!/^[a-f0-9]{64}$/.test(state.toolingHash||''))throw Error('baseline_schema_mismatch');
 const sql=scope(manifest,baseline);
 if(!Array.isArray(history)||history.length!==19||sql.length!==20||new Set(sql.map(x=>x.file)).size!==20)throw Error('only_019_to_020_allowed');
 for(let i=0;i<20;i++)if(!sql[i].file.split('/').at(-1).startsWith(String(i+1).padStart(3,'0')+'_'))throw Error('migration_sequence_mismatch');
 for(let i=0;i<19;i++)if(history[i].name!==sql[i].file.split('/').at(-1)||history[i].checksum!==sql[i].sha256)throw Error('migration_history_changed');
 if(history[18].name!==FROM||history[18].checksum!==FROM_SHA||sql[19].file!=='release/database/migrations/'+TO||sql[19].sha256!==TO_SHA||treeHash(sql.slice(0,19),'release/database/migrations/')!==FROM_SCHEMA||treeHash(sql,'release/database/migrations/')!==TO_SCHEMA)throw Error('transition_checksum_mismatch');
 return {from:FROM,to:TO,checksum:TO_SHA,toolingHash:state.toolingHash};
}
function nativeEvidence(before,proof,adapter,now=Date.now()){
 const checks=['completeInstallation','https','scheduler','guardianActive','guardianRejectedTamper','automaticRollback','previousBackendOn020','dataPreserved','intervalsPreserved','encryptedBackupRestored','securityPoliciesUnchanged'];
 if(!proof||proof.format!=='protected-updater-native-019-020-v1'||proof.packageManifestSha256!==before.packageManifestSha256||proof.adapterSha256!==adapter.updater||proof.policySha256!==adapter.policy||proof.releaseSha256!==treeHash(before.manifest.files,'release/')||proof.passed!==true||proof.postgresMajor!==16||proof.nodeMajor!==24||proof.ubuntuVersion!=='24.04'||proof.isolated!==true||proof.productionModified!==false||checks.some(key=>proof.checks?.[key]!==true))throw Error('native_evidence_missing');
 const age=now-Date.parse(proof.at);if(!Number.isFinite(age)||age<0||age>86400000)throw Error('native_evidence_expired');
}
function evidence(before,proof,now=Date.now()){
 if(!proof||proof.packageManifestSha256!==before.packageManifestSha256||proof.backupSha256!==before.backup.sha256||proof.sourceDeploymentId!==before.deployment.id||proof.restored!==true||proof.isolated!==true||proof.dataVerified!==true||proof.productionModified!==false||!/^[a-f0-9]{64}$/.test(proof.sourceFingerprint||'')||proof.sourceFingerprint!==proof.restoredFingerprint)throw Error('restore_evidence_missing');
 const age=now-Date.parse(proof.at);if(!Number.isFinite(age)||age<0||age>86400000)throw Error('restore_evidence_expired');
}
async function execute(ops){
 await ops.validate();let stopped=false;
 try{stopped=true;await ops.stop();await ops.migrate();await ops.switchRelease();await ops.authorizeAndStart();await ops.verify();return {updated:true,schema:20};}
 catch(error){if(stopped){try{await ops.stop();await ops.rollbackRetainingSchema();await ops.authorizeAndStart();await ops.verifyRollback();}catch{try{await ops.failClosed();}catch{}throw Object.assign(Error('update_failed;rollback_failed;monitor_must_remain_stopped'),{cause:error});}}throw Object.assign(Error('update_failed;previous_runtime_recovered'),{cause:error});}
}
module.exports={FROM,TO,FROM_SHA,TO_SHA,FROM_SCHEMA,TO_SCHEMA,digest,treeHash,scope,validate,evidence,nativeEvidence,execute};

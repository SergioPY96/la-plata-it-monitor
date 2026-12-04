const EXPECTED_PROFILE='6.5.18';
const EXPECTED_STAGE='6.5.42';
const EXPECTED_FROM='018_dvr_timezone_alerts.sql';
const EXPECTED_TO='019_dvr_hdd_event_evidence.sql';
const EXPECTED_FROM_SHA='37fd2ce860b64cbda4e3dc432eb78a0605f989b366308bd5b4540dc3f7c43d7e';
const EXPECTED_TO_SHA='28e230e34ebf112a86b86356a09a41e751af037a41b23b135cef4de83805736e';
const hex64=value=>typeof value==='string'&&/^[a-f0-9]{64}$/.test(value);

function buildPlan(installed,manifest){
 if(installed?.profileStage!==EXPECTED_PROFILE)throw Error('unsupported_installed_profile');
 if(manifest?.stage!==EXPECTED_STAGE||manifest?.bundleRevision!=='r3'||manifest?.requiresStage!==EXPECTED_PROFILE||manifest?.requiresMigration!==EXPECTED_FROM||manifest?.targetMigration!==EXPECTED_TO||manifest?.schemaChange!==true||manifest?.monitoringDefaultsChanged!==false||manifest?.updater?.productionAdapterIncluded!==false)throw Error('release_metadata_mismatch');
 const dbFiles=manifest.files.filter(item=>/^release\/database\/migrations\/\d+_[a-z0-9_]+\.sql$/.test(item.file));
 const byName=new Map(dbFiles.map(item=>[item.file.split('/').at(-1),item.sha256]));
 if(dbFiles.length!==19||byName.size!==19)throw Error('migration_manifest_incomplete');
 const applied=installed.migrations;
 if(!Array.isArray(applied)||applied.length!==18||applied.at(-1)?.name!==EXPECTED_FROM||applied.at(-1)?.checksum!==EXPECTED_FROM_SHA)throw Error('installed_schema_not_018');
 for(const row of applied){if(!hex64(row.checksum)||byName.get(row.name)!==row.checksum)throw Error('migration_history_mismatch');}
 const pending=dbFiles.map(item=>item.file.split('/').at(-1)).filter(name=>!applied.some(row=>row.name===name));
 if(pending.length!==1||pending[0]!==EXPECTED_TO||byName.get(EXPECTED_TO)!==EXPECTED_TO_SHA)throw Error('transition_must_be_018_to_019_only');
 const protectedKeys=['pilotPolicyHash','hostApprovalHash','toolingHash','unitHash','tlsHash','nftHash','inventoryHash','monitoringStateHash'];
 for(const key of protectedKeys)if(!hex64(installed[key]))throw Error('protected_attestation_missing:'+key);
 if(typeof installed.monitoringEnabled!=='boolean'||typeof installed.enabledDeviceCount!=='number'||typeof installed.branchEnabledCount!=='number')throw Error('monitoring_snapshot_incomplete');
 return Object.freeze({profileStage:EXPECTED_PROFILE,stage:EXPECTED_STAGE,from:EXPECTED_FROM,to:EXPECTED_TO,toSha256:EXPECTED_TO_SHA,downtime:'bounded-service-restart',preserveEnabledState:true,rollback:'code-only; retain additive migration 019',protectedKeys:Object.freeze(protectedKeys)});
}

function assertPreserved(before,after,plan){
 for(const key of plan.protectedKeys)if(before[key]!==after[key])throw Error('protected_state_changed:'+key);
 for(const key of ['monitoringEnabled','enabledDeviceCount','branchEnabledCount','deviceCount','channelCount','checkCount','incidentCount','incidentEventCount','notificationCount','credentialCount','dataFingerprint'])if(before[key]!==after[key])throw Error('operational_data_changed:'+key);
 if(after.migrations?.length!==19||after.migrations.at(-1)?.name!==plan.to||after.migrations.at(-1)?.checksum!==plan.toSha256)throw Error('post_migration_state_invalid');
}

async function execute(plan,ops){
 if(plan?.stage!==EXPECTED_STAGE||plan?.to!==EXPECTED_TO)throw Error('invalid_plan');
 const before=await ops.snapshot();
 const restore=await ops.verifyBackupAndRestore(before);
 if(!restore||restore.verified!==true||restore.sourceFingerprint!==before.dataFingerprint||restore.restoredFingerprint!==before.dataFingerprint)throw Error('backup_restore_not_verified');
 let stopped=false,switched=false;
 try{
  await ops.stopService();stopped=true;
  const result=await ops.applyMigration(plan.to,plan.toSha256);
  if(result?.name!==plan.to||result?.checksum!==plan.toSha256)throw Error('migration_result_mismatch');
  await ops.switchReleaseAtomically();switched=true;
  await ops.startService();
  await ops.healthCheck();
  const after=await ops.snapshot();assertPreserved(before,after,plan);
  return {updated:true,stage:plan.stage,migration:plan.to,rollbackRequired:false,monitoringStatePreserved:true};
 }catch(error){
  const failures=[];
  try{if(switched){await ops.stopService();await ops.restorePreviousReleaseAtomically();}}catch{failures.push('code_rollback');}
  try{if(stopped)await ops.startService();}catch{failures.push('old_release_restart');}
  throw Object.assign(new Error('upgrade_failed'+(failures.length?':'+failures.join(','):'')+':'+(error?.message||'unknown')),{cause:error,rollbackFailures:failures});
 }
}

module.exports={buildPlan,assertPreserved,execute,EXPECTED_PROFILE,EXPECTED_STAGE,EXPECTED_FROM,EXPECTED_TO,EXPECTED_FROM_SHA,EXPECTED_TO_SHA};

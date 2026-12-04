const crypto = require('node:crypto');
const digest = value => crypto.createHash('sha256').update(value).digest('hex');
const BASE = Object.freeze({ stage: '6.5.40', adoptedStage: '6.5.20', bootHardeningStage: '6.5.32', schemaHash: '1e37e2866cdf2b58ab3689e0eafb24bd8c821fead38d7c2bcd93a39c95d537a7', toolingHash: '53cf061cd7e37e51dfdf618dbf79e7de54e5900aad26145187e8b63624f1fba0' });
const FROM = '018_dvr_timezone_alerts.sql', TO = '019_dvr_hdd_event_evidence.sql';
const FROM_SHA = '37fd2ce860b64cbda4e3dc432eb78a0605f989b366308bd5b4540dc3f7c43d7e', TO_SHA = '28e230e34ebf112a86b86356a09a41e751af037a41b23b135cef4de83805736e';
function treeHash(files, prefix) { return digest(files.filter(x => x.file.startsWith(prefix)).map(x => x.file + ':' + x.sha256).sort().join('\n')); }
function validate(state, history, manifest) {
  for (const [key, value] of Object.entries(BASE)) if (state[key] !== value) throw Error('installed_baseline_mismatch:' + key);
  if (!/^\d{8}T\d{6}Z-[a-f0-9]{8}$/.test(state.id || '')) throw Error('invalid_installed_id');
  if (manifest.stage !== '6.5.42' || manifest.revision !== 'r5' || manifest.requiresStage !== BASE.stage || manifest.monitoringDefaultsChanged !== false || !Object.entries(BASE).every(([key,value])=>manifest.base?.[key]===value)) throw Error('package_metadata_mismatch');
  const sql = manifest.files.filter(x => /^release\/database\/migrations\/\d+_[a-z0-9_]+\.sql$/.test(x.file)).sort((a,b)=>a.file.localeCompare(b.file));
  if (sql.length !== 19 || new Set(sql.map(x=>x.file)).size !== 19 || !Array.isArray(history) || history.length !== 18) throw Error('transition_requires_exact_018_history');
  for (let i=0;i<19;i++) if (!sql[i].file.split('/').at(-1).startsWith(String(i+1).padStart(3,'0')+'_') || !/^[a-f0-9]{64}$/.test(sql[i].sha256)) throw Error('invalid_migration_sequence');
  for (let i=0;i<18;i++) if (history[i].name !== sql[i].file.split('/').at(-1) || history[i].checksum !== sql[i].sha256) throw Error('migration_history_changed');
  if (history[17].name !== FROM || history[17].checksum !== FROM_SHA || sql[18].file !== 'release/database/migrations/'+TO || sql[18].sha256 !== TO_SHA) throw Error('only_018_to_019_allowed');
  if (treeHash(sql.slice(0,18), 'release/database/migrations/') !== BASE.schemaHash) throw Error('baseline_schema_manifest_mismatch');
  return { from: FROM, to: TO, checksum: TO_SHA, toolingHash: BASE.toolingHash };
}
function evidence(before, proof, now=Date.now()) {
  if (!proof || proof.packageManifestSha256 !== before.packageManifestSha256 || proof.backupSha256 !== before.backup.sha256 || proof.sourceDeploymentId !== before.deployment.id || proof.restored !== true || proof.isolated !== true || proof.productionModified !== false || proof.dataVerified !== true || !/^[a-f0-9]{64}$/.test(proof.sourceFingerprint || '') || proof.sourceFingerprint !== proof.restoredFingerprint) throw Error('real_backup_restore_evidence_missing');
  const age=now-Date.parse(proof.at); if (!Number.isFinite(age)||age<0||age>86400000) throw Error('restore_evidence_expired');
}
async function execute(ops) {
  await ops.validate(); // exact live baseline, payload and restored-backup evidence
  let stopped=false;
  try {
    stopped=true; await ops.stop();
    await ops.migrate();
    await ops.switchRelease();
    await ops.authorizeAndStart();
    await ops.verify();
    return { updated: true, schema: 19 };
  } catch (error) {
    if (stopped) {
      try { await ops.stop(); await ops.rollbackRetainingSchema(); await ops.authorizeAndStart(); await ops.verifyRollback(); }
      catch { try { await ops.failClosed(); } catch {} throw Object.assign(Error('update_failed;rollback_failed;pilot_must_remain_stopped'), { cause: error }); }
    }
    throw Object.assign(Error('update_failed;previous_runtime_recovered'), { cause: error });
  }
}
module.exports={BASE,FROM,TO,FROM_SHA,TO_SHA,digest,treeHash,validate,evidence,execute};

const fs = require('node:fs');
const path = require('node:path');
const crypto = require('node:crypto');
const hash = data => crypto.createHash('sha256').update(data).digest('hex');
const SHA_018 = '37fd2ce860b64cbda4e3dc432eb78a0605f989b366308bd5b4540dc3f7c43d7e';
const SHA_019 = '28e230e34ebf112a86b86356a09a41e751af037a41b23b135cef4de83805736e';

function migrationEntries(manifest) {
  return manifest.files.filter(item => /^release\/database\/migrations\/\d+_[a-z0-9_]+\.sql$/.test(item.file))
    .map(item => ({ name: item.file.split('/').at(-1), sha256: item.sha256 })).sort((a, b) => a.name.localeCompare(b.name));
}
function assertTransition(transition, codeManifest, migrationManifest) {
  if (transition?.version !== '6.5.42-compatible-r4' || transition.baseDelivery !== '6.5.18-r3' || transition.installationApproved !== false || transition.productionModified !== false) throw Error('transition_metadata_invalid');
  const expected = transition.expectedDatabaseHistory;
  if (!Array.isArray(expected) || expected.length !== 18) throw Error('database_history_reference_invalid');
  for (let i = 0; i < expected.length; i++) {
    const row = expected[i], n = String(i + 1).padStart(3, '0');
    if (!/^[a-f0-9]{64}$/.test(row.sha256) || !row.name.startsWith(n + '_') || (i && expected[i - 1].name >= row.name)) throw Error('database_history_reference_invalid');
  }
  if (expected[17].name !== '018_dvr_timezone_alerts.sql' || expected[17].sha256 !== SHA_018) throw Error('source_018_checksum_mismatch');
  const codeMigrations = migrationEntries(codeManifest);
  if (codeMigrations.length !== 10 || codeMigrations.at(-1).name !== '010_internal_notifications.sql') throw Error('code_bundle_must_preserve_6518_schema_fingerprint');
  const computedToolingHash = hash(codeManifest.files.filter(file => file.file.startsWith('linux/'))
    .map(file => `${file.file}:${file.sha256}`).sort().join('\n'));
  if (codeManifest.schemaHash !== transition.code.schemaHash || transition.legacyToolingHash !== computedToolingHash) throw Error('legacy_manager_fingerprint_mismatch');
  const migrationMigrations = migrationEntries(migrationManifest);
  if (migrationMigrations.length !== 1 || migrationMigrations[0].name !== '019_dvr_hdd_event_evidence.sql' || migrationMigrations[0].sha256 !== SHA_019) throw Error('migration_bundle_must_be_019_only');
  if (transition.migration?.from !== '018_dvr_timezone_alerts.sql' || transition.migration?.to !== migrationMigrations[0].name || transition.migration?.sha256 !== SHA_019) throw Error('transition_not_exactly_018_to_019');
  return true;
}
function verify(root) {
  root = path.resolve(root);
  const transition = JSON.parse(fs.readFileSync(path.join(root, 'TRANSITION.json'), 'utf8'));
  if (hash(fs.readFileSync(path.join(root, 'CHECK-018.sql'))) !== transition.preflightSqlSha256) throw Error('018_preflight_checksum_mismatch');
  const codeRoot = path.join(root, transition.code.directory), migrationRoot = path.join(root, transition.migration.directory);
  const codeL = require(path.join(codeRoot, 'linux/production-6518/lib.cjs'));
  const codeV = require(path.join(codeRoot, 'linux/production-6518/verify.cjs'));
  const codeBundle = codeL.verifyBundle(codeRoot), migrationBundle = codeL.verifyBundle(migrationRoot);
  codeV.verify(codeRoot);
  assertTransition(transition, codeBundle.manifest, migrationBundle.manifest);
  const manager = require(path.join(codeRoot, 'linux/production-6518/profile/manage.cjs'));
  if (manager.toolingHash(codeBundle.manifest) !== transition.legacyToolingHash) throw Error('tooling_attestation_changed');
  const plan = manager.plan(codeRoot);
  if (plan.service !== 'la-plata-it-monitor-pilot.service' || plan.start !== false || plan.enable !== false || plan.migrate !== false) throw Error('legacy_manager_plan_invalid');
  const migrationFile = path.join(migrationRoot, 'release/database/migrations/019_dvr_hdd_event_evidence.sql');
  if (hash(fs.readFileSync(migrationFile)) !== SHA_019) throw Error('migration_019_file_checksum_mismatch');
  return {
    version: transition.version, codeBundleAcceptedByLegacyManager: true,
    legacySchemaHash: codeBundle.manifest.schemaHash, legacyToolingHash: transition.legacyToolingHash,
    codeBundleMigrationFiles: migrationEntries(codeBundle.manifest).length,
    migrationBundle: '019 only', migration019Sha256: SHA_019,
    planStartsOrEnablesService: false, productionModified: false
  };
}
module.exports = { verify, assertTransition, migrationEntries, SHA_018, SHA_019 };
if (require.main === module) {
  try { process.stdout.write(JSON.stringify(verify(process.argv[2])) + '\n'); }
  catch (error) { process.stderr.write('Paquete compatible rechazado: ' + error.message + '\n'); process.exitCode = 1; }
}

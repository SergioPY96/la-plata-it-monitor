const fs = require('node:fs');
const path = require('node:path');
const crypto = require('node:crypto');
const { buildRelease, files } = require('../../../backend/scripts/build-vm-lab.cjs');

const ROOT = path.resolve(__dirname, '../../..');
const BASE = path.join(ROOT, 'artifacts/la-plata-linux-6518-r3');
const SOURCE = path.join(ROOT, 'deployment/linux/production-6542/package-r3/release');
const OUT = path.join(ROOT, 'artifacts/la-plata-linux-6542-compatible-r4-ready');
const BASE_ZIP = path.join(ROOT, 'artifacts/la-plata-linux-6518-r3.zip');
const BASE_SHA = 'b3c15ddf4774ca1a6ada8474f26906069b198259dc0bbada12ef3800e086a8f8';
const SHA_018 = '37fd2ce860b64cbda4e3dc432eb78a0605f989b366308bd5b4540dc3f7c43d7e';
const SHA_019 = '28e230e34ebf112a86b86356a09a41e751af037a41b23b135cef4de83805736e';
const hash = data => crypto.createHash('sha256').update(data).digest('hex');
const hashFile = file => hash(fs.readFileSync(file));
const safeCopyTree = (source, destination) => {
  if (!fs.existsSync(source) || fs.existsSync(destination)) throw Error('fresh_package_paths_required');
  fs.cpSync(source, destination, { recursive: true, errorOnExist: true, dereference: false });
  for (const file of files(destination)) if (fs.lstatSync(file).isSymbolicLink()) throw Error('symlink_not_allowed');
};
const entries = root => files(root).map(file => ({
  file: path.relative(root, file).split(path.sep).join('/'), sha256: hashFile(file)
})).sort((a, b) => a.file.localeCompare(b.file, 'en'));
const schemaHash = manifest => hash(manifest.files
  .filter(file => file.file.startsWith('release/database/migrations/'))
  .map(file => `${file.file}:${file.sha256}`).sort().join('\n'));
function assertOriginalBase() {
  const sidecar = fs.readFileSync(BASE_ZIP + '.sha256', 'utf8').trim().split(/\s+/)[0];
  if (sidecar !== BASE_SHA || hashFile(BASE_ZIP) !== BASE_SHA) throw Error('approved_6518_archive_checksum_mismatch');
  const verify = require(path.join(BASE, 'linux/production-6518/verify.cjs'));
  const result = verify.verify(BASE);
  if (!result.integrityVerified || result.schemaHash !== '8448646b8b53d0dd947d2ce446b8ec3ea8d14dd5afff02e1126221f6e26b6695') throw Error('approved_6518_bundle_invalid');
  return JSON.parse(fs.readFileSync(path.join(BASE, 'manifest.json'), 'utf8'));
}
function releaseSource() {
  if (!fs.existsSync(SOURCE)) throw Error('6542_release_source_missing');
  const sourceMigration = path.join(SOURCE, 'database/migrations/019_dvr_hdd_event_evidence.sql');
  if (hashFile(sourceMigration) !== SHA_019) throw Error('6542_migration_019_source_mismatch');
}
function build() {
  if (fs.existsSync(OUT)) throw Error('output_must_be_new; preserve_previous_artifacts');
  const baseManifest = assertOriginalBase();
  releaseSource();
  const code = path.join(OUT, 'code-bundle');
  const migration = path.join(OUT, 'migration-019-bundle');
  fs.mkdirSync(code, { recursive: true });
  const builtRelease = path.join(code, 'release');
  buildRelease(ROOT, builtRelease);
  const binDirectory = path.join(builtRelease, 'node_modules/.bin');
  if (fs.existsSync(binDirectory)) {
    for (const name of fs.readdirSync(binDirectory)) fs.unlinkSync(path.join(binDirectory, name));
    fs.rmdirSync(binDirectory);
  }

  const builtMigrations = path.join(builtRelease, 'database/migrations');
  const code019 = path.join(builtMigrations, '019_dvr_hdd_event_evidence.sql');
  if (hashFile(code019) !== SHA_019) throw Error('built_migration_019_mismatch');
  // Keep the exact schema/tooling fingerprint accepted by the 6.5.18 manager.
  // The live DB ledger 011-018 is validated separately before the migration-only bundle.
  for (const name of fs.readdirSync(builtMigrations)) fs.unlinkSync(path.join(builtMigrations, name));
  for (const name of fs.readdirSync(path.join(BASE, 'release/database/migrations'))) {
    fs.copyFileSync(path.join(BASE, 'release/database/migrations', name), path.join(builtMigrations, name));
  }
  const source018 = path.join(ROOT, 'database/migrations/018_dvr_timezone_alerts.sql');
  if (hashFile(source018) !== SHA_018) throw Error('migration_018_source_mismatch');
  safeCopyTree(path.join(BASE, 'linux'), path.join(code, 'linux'));

  const codeManifest = {
    ...baseManifest,
    id: new Date().toISOString().replace(/[-:]/g, '').replace(/\.\d+Z$/, 'Z') + '-' + crypto.randomBytes(4).toString('hex'),
    files: entries(code)
  };
  codeManifest.schemaHash = schemaHash(codeManifest);
  if (codeManifest.schemaHash !== baseManifest.schemaHash) throw Error('code_bundle_schema_hash_changed');
  fs.writeFileSync(path.join(code, 'manifest.json'), JSON.stringify(codeManifest, null, 2) + '\n', { flag: 'wx' });

  fs.mkdirSync(migration, { recursive: true });
  const migrationRelease = path.join(migration, 'release');
  safeCopyTree(builtRelease, migrationRelease);
  const migrationFiles = path.join(migrationRelease, 'database/migrations');
  for (const name of fs.readdirSync(migrationFiles)) fs.unlinkSync(path.join(migrationFiles, name));
  fs.copyFileSync(path.join(SOURCE, 'database/migrations/019_dvr_hdd_event_evidence.sql'), path.join(migrationFiles, '019_dvr_hdd_event_evidence.sql'));
  const legacyRoot = path.join(BASE, 'linux/production-6518');
  const migrationLegacy = path.join(migration, 'linux/production-6518');
  fs.mkdirSync(migrationLegacy, { recursive: true });
  for (const name of ['lib.cjs', 'migrate.cjs']) fs.copyFileSync(path.join(legacyRoot, name), path.join(migrationLegacy, name));
  if (hashFile(path.join(migrationRelease, 'database/migrations/019_dvr_hdd_event_evidence.sql')) !== SHA_019) throw Error('migration_bundle_019_mismatch');
  const migrationManifest = {
    ...baseManifest,
    id: new Date().toISOString().replace(/[-:]/g, '').replace(/\.\d+Z$/, 'Z') + '-' + crypto.randomBytes(4).toString('hex'),
    files: entries(migration)
  };
  migrationManifest.schemaHash = schemaHash(migrationManifest);
  fs.writeFileSync(path.join(migration, 'manifest.json'), JSON.stringify(migrationManifest, null, 2) + '\n', { flag: 'wx' });

  const expectedDatabaseHistory = fs.readdirSync(path.join(ROOT, 'database/migrations'))
    .filter(name => /^0(?:0[1-9]|1[0-8])_[a-z0-9_]+\.sql$/.test(name)).sort()
    .map(name => ({ name, sha256: hashFile(path.join(ROOT, 'database/migrations', name)) }));
  if (expectedDatabaseHistory.length !== 18 || expectedDatabaseHistory.at(-1).name !== '018_dvr_timezone_alerts.sql' || expectedDatabaseHistory.at(-1).sha256 !== SHA_018) throw Error('expected_database_history_001_018_mismatch');
  const ledgerValues = expectedDatabaseHistory.map(row => `('${row.name.replaceAll("'", "''")}', '${row.sha256}')`).join(',\n    ');
  const ledgerSql = `-- Read-only gate. Run with psql -v ON_ERROR_STOP=1 before the 019 migration.\nDO $ledger_check$\nDECLARE mismatch boolean;\nBEGIN\n  IF to_regclass('public.schema_migrations') IS NULL THEN RAISE EXCEPTION 'schema_migrations missing'; END IF;\n  WITH expected(name, checksum) AS (VALUES\n    ${ledgerValues}\n  ), actual(name, checksum) AS (SELECT name, btrim(checksum::text) FROM public.schema_migrations)\n  SELECT EXISTS ((SELECT name, checksum FROM expected EXCEPT SELECT name, checksum FROM actual))\n      OR EXISTS ((SELECT name, checksum FROM actual EXCEPT SELECT name, checksum FROM expected))\n    INTO mismatch;\n  IF mismatch THEN RAISE EXCEPTION 'ledger must contain exactly checksummed migrations 001-018'; END IF;\nEND\n$ledger_check$;\nSELECT 'PASS: exact migration ledger 001-018' AS validation;\n`;
  const ledgerFile = path.join(OUT, 'CHECK-018.sql');
  fs.writeFileSync(ledgerFile, ledgerSql, { flag: 'wx' });

  const outer = {
    version: '6.5.42-compatible-r4', baseDelivery: '6.5.18-r3',
    code: { directory: 'code-bundle', schemaHash: codeManifest.schemaHash, managerPinnedMigrationsThrough: '010_internal_notifications.sql' },
    migration: { directory: 'migration-019-bundle', from: '018_dvr_timezone_alerts.sql', to: '019_dvr_hdd_event_evidence.sql', sha256: SHA_019 },
    expectedDatabaseHistory,
    preflightSqlSha256: hashFile(ledgerFile),
    legacyToolingHash: require(path.join(code, 'linux/production-6518/profile/manage.cjs')).toolingHash(codeManifest),
    installationApproved: false, productionModified: false,
    bundles: {
      code: { manifest: codeManifest, files: codeManifest.files },
      migration: { manifest: migrationManifest, files: migrationManifest.files }
    }
  };
  fs.writeFileSync(path.join(OUT, 'TRANSITION.json'), JSON.stringify(outer, null, 2) + '\n', { flag: 'wx' });
  fs.writeFileSync(path.join(OUT, 'README.txt'), 'La Plata IT Monitor 6.5.42 compatible with the unchanged 6.5.18 Linux profile.\r\nSee INFORME.md before use. Production installation is not approved by package creation.\r\n', { flag: 'wx' });
  for (const name of ['INFORME.md', 'PROCEDIMIENTO.md']) fs.copyFileSync(path.join(__dirname, name), path.join(OUT, name));
  fs.copyFileSync(path.join(__dirname, 'verify.cjs'), path.join(OUT, 'verify.cjs'));
  return { output: OUT, codeFiles: codeManifest.files.length, migrationFiles: migrationManifest.files.length, schemaHash: codeManifest.schemaHash, migration019Sha256: SHA_019 };
}
if (require.main === module) {
  try { process.stdout.write(JSON.stringify(build()) + '\n'); }
  catch (error) { process.stderr.write('Paquete compatible no generado: ' + error.message + '\n'); process.exitCode = 1; }
}
module.exports = { build, assertOriginalBase, schemaHash, SHA_018, SHA_019, BASE_SHA };

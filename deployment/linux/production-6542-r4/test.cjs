const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const { verify, assertTransition, migrationEntries, SHA_018, SHA_019 } = require('./verify.cjs');

const root = path.resolve(__dirname, '../../../artifacts/la-plata-linux-6542-compatible-r4-ready');
function load() {
  const t = JSON.parse(fs.readFileSync(path.join(root, 'TRANSITION.json'), 'utf8'));
  const c = JSON.parse(fs.readFileSync(path.join(root, t.code.directory, 'manifest.json'), 'utf8'));
  const m = JSON.parse(fs.readFileSync(path.join(root, t.migration.directory, 'manifest.json'), 'utf8'));
  return { t, c, m };
}

test('el manager 6.5.18 acepta el bundle de código sin cambiar schemaHash ni toolingHash', () => {
  const result = verify(root);
  assert.equal(result.codeBundleAcceptedByLegacyManager, true);
  assert.equal(result.planStartsOrEnablesService, false);
  assert.equal(result.productionModified, false);
});
test('la transición documenta ledger esperado 001-018 y empaqueta solo la migración 019', () => {
  const { t, c, m } = load();
  assert.equal(t.expectedDatabaseHistory.length, 18);
  assert.equal(t.expectedDatabaseHistory.at(-1).name, '018_dvr_timezone_alerts.sql');
  assert.equal(t.expectedDatabaseHistory.at(-1).sha256, SHA_018);
  assert.equal(migrationEntries(c).length, 10); // fingerprint del manager instalado 6.5.18-r3
  assert.deepEqual(migrationEntries(m), [{ name: '019_dvr_hdd_event_evidence.sql', sha256: SHA_019 }]);
  assert.doesNotThrow(() => assertTransition(t, c, m));
});
test('rechaza modificación del checksum 018 o del destino 019', () => {
  const { t, c, m } = load();
  const bad018 = structuredClone(t); bad018.expectedDatabaseHistory[17].sha256 = '0'.repeat(64);
  assert.throws(() => assertTransition(bad018, c, m), /source_018_checksum_mismatch/);
  const bad019 = structuredClone(m); bad019.files = bad019.files.map(x => x.file.endsWith('019_dvr_hdd_event_evidence.sql') ? { ...x, sha256: '0'.repeat(64) } : x);
  assert.throws(() => assertTransition(t, c, bad019), /migration_bundle_must_be_019_only/);
});
test('rechaza migraciones extra y cambios del fingerprint del tooling', () => {
  const { t, c, m } = load();
  const extra = structuredClone(m); extra.files.push({ file: 'release/database/migrations/020_unapproved.sql', sha256: '1'.repeat(64) });
  assert.throws(() => assertTransition(t, c, extra), /migration_bundle_must_be_019_only/);
  const bad = structuredClone(t); bad.legacyToolingHash = 'f'.repeat(64);
  assert.throws(() => verifyWith(bad, c, m), /tooling_attestation_changed|legacy_manager_fingerprint_mismatch/);
});
function verifyWith(t, c, m) { assertTransition(t, c, m); }

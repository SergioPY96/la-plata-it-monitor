import test from 'node:test';
import assert from 'node:assert/strict';
import crypto from 'node:crypto';
import fs from 'node:fs';
import path from 'node:path';
import os from 'node:os';
import { spawnSync } from 'node:child_process';
import pg from 'pg';
import runner from '../scripts/test-replacement.cjs';
import { getDatabaseConfig } from '../src/config/env.js';

const hash = value => crypto.createHash('sha256').update(value).digest('hex');
const tables = ['branches','devices','device_credentials','dvr_channels','checks','incidents','incident_events','notifications','device_monitoring','monitoring_control'];
const packageRoot = process.env.LAPLATA_COMPAT_PACKAGE_ROOT;

test('6.5.42 compatible: backup/restore aislado, ledger 018, migrator existente aplica solo 019 y rollback conserva esquema', {
  skip: process.env.TEST_COMPAT_6542 !== '1', timeout: 180000
}, async t => {
  const cfg = getDatabaseConfig();
  runner.assertTestDatabase(cfg.database);
  assert.equal(cfg.host, '127.0.0.1');
  assert.ok(packageRoot && fs.existsSync(path.join(packageRoot, 'release/backend/scripts/migrate.js')));
  const transitionRoot = path.resolve(process.env.LAPLATA_COMPAT_TRANSITION_ROOT || '');
  assert.ok(fs.existsSync(path.join(transitionRoot, 'CHECK-018.sql')));
  const admin = new pg.Client({ ...cfg, database: 'postgres', connectionTimeoutMillis: 5000 });
  const database = 'laplata_upg6542_' + crypto.randomBytes(6).toString('hex');
  const restoredDatabase = 'laplata_restore6542_' + crypto.randomBytes(6).toString('hex');
  const artifactRoot = path.resolve(process.env.REPLACEMENT_ARTIFACTS_DIR || os.tmpdir());
  await fs.promises.mkdir(artifactRoot, { recursive: true });
  const dumpFile = path.join(artifactRoot, 'compat-6542-' + crypto.randomBytes(8).toString('hex') + '.dump');
  const bin = process.env.TEST_POSTGRES_BIN;
  assert.ok(bin && fs.existsSync(path.join(bin, 'pg_dump.exe')) && fs.existsSync(path.join(bin, 'pg_restore.exe')));
  const childEnv = { ...process.env, PGHOST: cfg.host, PGPORT: String(cfg.port), PGUSER: cfg.user, PGPASSWORD: cfg.password, PGSSL: 'false', PGSSLMODE: 'disable' };
  function runPg(tool, args) {
    const result = spawnSync(path.join(bin, tool), args, { env: childEnv, encoding: 'utf8', windowsHide: true, timeout: 60000, maxBuffer: 2_000_000 });
    if (result.error || result.status !== 0) throw new Error(tool + '_failed');
    return result;
  }
  let created = false, createdRestore = false, pool;
  try {
    await admin.connect();
    assert.equal((await admin.query('SELECT current_database() AS name')).rows[0].name, 'postgres');
    await admin.query('CREATE DATABASE "' + database + '"'); created = true;
    await admin.query('CREATE DATABASE "' + restoredDatabase + '"'); createdRestore = true;
    pool = new pg.Pool({ ...cfg, database, max: 4 });
    await pool.query(`CREATE TABLE schema_migrations (name text PRIMARY KEY, checksum char(64) NOT NULL, applied_at timestamptz NOT NULL DEFAULT now())`);
    const migrationDir = path.resolve(process.cwd(), 'database/migrations');
    for (const name of (await fs.promises.readdir(migrationDir)).filter(x => /^\d+_[a-z0-9_]+\.sql$/.test(x) && Number(x.slice(0, 3)) <= 18).sort()) {
      const sql = await fs.promises.readFile(path.join(migrationDir, name), 'utf8');
      const client = await pool.connect();
      try { await client.query('BEGIN'); await client.query(sql); await client.query('INSERT INTO schema_migrations(name,checksum) VALUES($1,$2)', [name, hash(sql)]); await client.query('COMMIT'); }
      catch (error) { await client.query('ROLLBACK'); throw error; }
      finally { client.release(); }
    }
    const ledger = (await pool.query('SELECT name,btrim(checksum::text) checksum FROM schema_migrations ORDER BY name')).rows;
    assert.equal(ledger.length, 18);
    assert.equal(ledger.at(-1).name, '018_dvr_timezone_alerts.sql');
    const checkSql = await fs.promises.readFile(path.join(transitionRoot, 'CHECK-018.sql'), 'utf8');
    assert.match(checkSql, /exactly checksummed migrations 001-018/);
    await pool.query(checkSql);

    const branch = (await pool.query("INSERT INTO branches(number,name,enabled) VALUES(8,'Sucursal ficticia de prueba',false) RETURNING id")).rows[0];
    const device = (await pool.query("INSERT INTO devices(branch_id,name,device_type,ip_address,port,protocol,enabled,status,manufacturer,model,channel_capacity) VALUES($1,'DVR fixture','dvr','203.0.113.8',443,'https',true,'online','Hikvision','FAKE-6542',4) RETURNING id", [branch.id])).rows[0];
    const channel = (await pool.query("INSERT INTO dvr_channels(device_id,branch_id,recorder_type,channel_number,name,status) VALUES($1,$2,'dvr',1,'Canal fixture','online') RETURNING id", [device.id, branch.id])).rows[0];
    const check = (await pool.query("INSERT INTO checks(device_id,channel_id,check_type,method,status,finished_at,details) VALUES($1,$2,'hdd','isapi','warning',now(),'{}') RETURNING id", [device.id, channel.id])).rows[0];
    await pool.query("INSERT INTO device_credentials(device_id,ciphertext,nonce,auth_tag,key_reference) VALUES($1,$2,$3,$4,'fixture-key')", [device.id, Buffer.alloc(16, 7), Buffer.alloc(12, 8), Buffer.alloc(16, 9)]);
    const incident = (await pool.query("INSERT INTO incidents(device_id,source_check_id,title,description,severity,status,origin,problem_type,first_detected_at,last_detected_at,updated_at) VALUES($1,$2,'Fixture HDD','solo datos ficticios','critical','open','automatic','hdd',now(),now(),now()) RETURNING id", [device.id, check.id])).rows[0];
    await pool.query("INSERT INTO incident_events(incident_id,source_check_id,event_type,actor,status) VALUES($1,$2,'opened','automatic','open')", [incident.id, check.id]);
    await pool.query("INSERT INTO device_monitoring(device_id,interval_seconds,last_outcome) VALUES($1,900,'completed')", [device.id]);
    assert.equal((await pool.query('SELECT count(*)::int n FROM notifications')).rows[0].n, 1);

    async function snapshot(client) {
      const state = {};
      for (const table of tables) state[table] = (await client.query('SELECT * FROM public.' + table + ' ORDER BY 1')).rows;
      return hash(JSON.stringify(state));
    }
    const before = await snapshot(pool);
    runPg('pg_dump.exe', ['--host', cfg.host, '--port', String(cfg.port), '--username', cfg.user, '--dbname', database, '--format=custom', '--no-owner', '--no-acl', '--file', dumpFile]);
    assert.ok((await fs.promises.stat(dumpFile)).size > 0);
    runPg('pg_restore.exe', ['--host', cfg.host, '--port', String(cfg.port), '--username', cfg.user, '--dbname', restoredDatabase, '--format=custom', '--no-owner', '--no-acl', '--exit-on-error', '--single-transaction', dumpFile]);
    const restorePool = new pg.Pool({ ...cfg, database: restoredDatabase, max: 3 });
    let restoredFingerprint;
    try { restoredFingerprint = await snapshot(restorePool); }
    finally { await restorePool.end(); }
    await t.test('dump/restore independiente conserva inventario, credencial cifrada, historial, notificación y control', () => assert.equal(restoredFingerprint, before));

    const env = { ...childEnv, PGDATABASE: database, NODE_ENV: 'test' };
    delete env.DATABASE_URL; delete env.PGOPTIONS;
    const migrationScript = path.join(packageRoot, 'release/backend/scripts/migrate.js');
    const migrated = spawnSync(process.execPath, [migrationScript], { cwd: path.dirname(path.dirname(migrationScript)), env, encoding: 'utf8', windowsHide: true, timeout: 90000, maxBuffer: 1_000_000 });
    if (migrated.error || migrated.status !== 0) throw new Error('isolated_migrator_failed:' + String(migrated.stderr || '').replace(/[\r\n]+/g, ' ').slice(0, 240));
    const afterLedger = (await pool.query('SELECT name,btrim(checksum::text) checksum FROM schema_migrations ORDER BY name')).rows;
    assert.equal(afterLedger.length, 19);
    assert.equal(afterLedger.at(-2).name, '018_dvr_timezone_alerts.sql');
    assert.equal(afterLedger.at(-1).name, '019_dvr_hdd_event_evidence.sql');
    assert.equal(afterLedger.at(-1).checksum, '28e230e34ebf112a86b86356a09a41e751af037a41b23b135cef4de83805736e');
    assert.equal((await pool.query("SELECT to_regclass('public.dvr_hdd_event_evidence') IS NOT NULL AS ok")).rows[0].ok, true);
    assert.equal((await pool.query('SELECT count(*)::int n FROM notifications')).rows[0].n, 1);
    assert.equal((await pool.query('SELECT enabled FROM monitoring_control WHERE id=1')).rows[0].enabled, false);

    // Additive retention only; native manager/systemd rollback remains pending.
    assert.equal((await pool.query("SELECT count(*)::int n FROM schema_migrations WHERE name='019_dvr_hdd_event_evidence.sql'")).rows[0].n, 1);
    assert.equal((await snapshot(pool)), before);
    const rollbackSnapshot = await snapshot(pool);
    await t.test('migrador real aplica únicamente 019 y conserva los datos anteriores', () => {
      assert.equal(afterLedger.length, 19);
      assert.equal(rollbackSnapshot, before);
    });
  } finally {
    if (pool) await pool.end();
    if (createdRestore) await admin.query('DROP DATABASE "' + restoredDatabase + '"');
    if (created) await admin.query('DROP DATABASE "' + database + '"');
    await admin.end().catch(() => {});
    await fs.promises.rm(dumpFile, { force: true });
  }
});

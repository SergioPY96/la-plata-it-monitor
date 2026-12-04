import { readdir, readFile } from 'node:fs/promises';
import { createHash } from 'node:crypto';
import { createPool } from '../src/db/pool.js';

const directory = new URL('../../database/migrations/', import.meta.url);
let pool;
let client;
let inTransaction = false;
try {
  pool = createPool();
  client = await pool.connect();
  await client.query('BEGIN');
  inTransaction = true;
  // Serializa las ejecuciones del migrador de este proyecto.
  await client.query('SELECT pg_advisory_xact_lock(724103501)');
  await client.query(`CREATE TABLE IF NOT EXISTS schema_migrations (
    name text PRIMARY KEY, checksum char(64) NOT NULL,
    applied_at timestamptz NOT NULL DEFAULT now()
  )`);
  const files = (await readdir(directory)).filter(name => /^\d+_[a-z0-9_]+\.sql$/.test(name)).sort();
  for (const name of files) {
    const sql = await readFile(new URL(name, directory), 'utf8');
    const checksum = createHash('sha256').update(sql).digest('hex');
    const { rows } = await client.query('SELECT checksum FROM schema_migrations WHERE name = $1', [name]);
    if (rows.length) {
      if (rows[0].checksum !== checksum) throw new Error(`Migracion aplicada modificada: ${name}`);
      continue;
    }
    await client.query(sql);
    await client.query('INSERT INTO schema_migrations (name, checksum) VALUES ($1, $2)', [name, checksum]);
    console.log(`Preparada: ${name}`);
  }
  await client.query('COMMIT');
  inTransaction = false;
  console.log('Migraciones confirmadas.');
} catch (error) {
  if (inTransaction) await client.query('ROLLBACK').catch(() => {});
  console.error('Migracion cancelada. Codigo:', error.code || 'CONFIG_O_CHECKSUM');
  process.exitCode = 1;
} finally {
  if (client) client.release();
  if (pool) await pool.end();
}

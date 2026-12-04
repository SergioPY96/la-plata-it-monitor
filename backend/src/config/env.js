import dotenv from 'dotenv';
import { fileURLToPath } from 'node:url';
import { readFileSync } from 'node:fs';

dotenv.config({ path: fileURLToPath(new URL('../../../.env', import.meta.url)) });

function integer(name, fallback, max) {
  const value = process.env[name] ?? String(fallback);
  if (!/^\d+$/.test(value) || Number(value) < 1 || Number(value) > max) {
    throw new Error(`${name} debe ser un entero entre 1 y ${max}`);
  }
  return Number(value);
}

export function getServerConfig() {
  return { host: process.env.HOST || '127.0.0.1', port: integer('PORT', 3000, 65535) };
}

export function getDatabaseConfig() {
  for (const name of ['PGHOST', 'PGDATABASE', 'PGUSER', 'PGPASSWORD']) {
    if (!process.env[name] || process.env[name] === 'REEMPLAZAR_CON_UN_SECRETO_LOCAL') {
      throw new Error(`Configure ${name} en el entorno o en .env`);
    }
  }
  const ssl = process.env.PGSSL ?? 'false';
  if (!['true', 'false'].includes(ssl)) throw new Error('PGSSL debe ser true o false');
  return {
    host: process.env.PGHOST,
    port: integer('PGPORT', 5432, 65535),
    database: process.env.PGDATABASE,
    user: process.env.PGUSER,
    password: process.env.PGPASSWORD,
    ssl: ssl === 'true' ? {
      rejectUnauthorized: true,
      ...(process.env.PGSSL_CA_FILE ? { ca: readFileSync(process.env.PGSSL_CA_FILE, 'utf8') } : {})
    } : false,
    // Two diagnostic sessions + one dispatcher + one HTTP reader. Reserve the
    // fifth connection of the protected pilot role for its external guard.
    max: 4,
    connectionTimeoutMillis: 5000,
    query_timeout: 10000,
    statement_timeout: 10000
  };
}

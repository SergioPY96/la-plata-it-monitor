import { createPool } from '../src/db/pool.js';

let pool;
try {
  pool = createPool();
  await pool.query('SELECT 1');
  console.log('Conexion PostgreSQL correcta.');
} catch {
  console.error('No se pudo comprobar PostgreSQL. Revise configuracion y disponibilidad.');
  process.exitCode = 1;
} finally {
  if (pool) await pool.end();
}

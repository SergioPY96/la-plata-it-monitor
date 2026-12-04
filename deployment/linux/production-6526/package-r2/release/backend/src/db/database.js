import { createPool } from './pool.js';

// Se conecta solamente cuando una ruta necesita datos; health sigue siendo independiente.
export function createDatabase() {
  let pool;
  return {
    query(...args) {
      pool ??= createPool();
      return pool.query(...args);
    },
    connect() {
      pool ??= createPool();
      return pool.connect();
    },
    async end() {
      if (pool) await pool.end();
    }
  };
}

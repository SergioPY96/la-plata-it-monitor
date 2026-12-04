import pg from 'pg';
import { getDatabaseConfig } from '../config/env.js';

// Crear un pool no ejecuta consultas ni contacta dispositivos.
export function createPool() {
  const pool = new pg.Pool(getDatabaseConfig());
  pool.on('error', () => console.error('Error de conexion PostgreSQL en una conexion inactiva.'));
  return pool;
}

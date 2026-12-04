import pg from 'pg';
import { getDatabaseConfig } from '../config/env.js';
import {observeDatabase} from './observability.js';

// Crear un pool no ejecuta consultas ni contacta dispositivos.
export function createPool() {
  const pool = new pg.Pool(getDatabaseConfig());
  observeDatabase(pool,{onEvent:event=>console.error(JSON.stringify({service:'LaPlataITMonitor',...event}))});
  return pool;
}

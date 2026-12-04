import test from 'node:test';
import assert from 'node:assert/strict';
import { createApp } from '../src/app.js';
import { createPool } from '../src/db/pool.js';

test('integracion optativa: GET branches coincide con PostgreSQL real sin modificar datos', { skip: process.env.TEST_POSTGRES !== '1' }, async () => {
  const pool = createPool();
  let server;
  try {
    const expected = await pool.query('SELECT number, name, host(default_dvr_ip) AS default_dvr_ip, enabled FROM branches ORDER BY number');
    server = createApp({ database: pool, allowedOrigins: ['https://client.example'] }).listen(0, '127.0.0.1');
    await new Promise(resolve => server.once('listening', resolve));
    const response = await fetch(`http://127.0.0.1:${server.address().port}/api/branches`, { headers: { Origin: 'https://client.example' } });
    assert.equal(response.status, 200);
    assert.deepEqual(await response.json(), { branches: expected.rows });
    const after = await pool.query('SELECT number, name, host(default_dvr_ip) AS default_dvr_ip, enabled FROM branches ORDER BY number');
    assert.deepEqual(after.rows, expected.rows);
  } finally {
    if (server) await new Promise(resolve => server.close(resolve));
    await pool.end();
  }
});

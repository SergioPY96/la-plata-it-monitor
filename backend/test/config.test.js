import test from 'node:test';
import assert from 'node:assert/strict';
import { getDatabaseConfig, getServerConfig } from '../src/config/env.js';

test('configuracion rechaza puertos y TLS invalidos sin revelar secretos', () => {
  const saved = { ...process.env };
  try {
    process.env.PORT = '0';
    assert.throws(getServerConfig, /PORT/);
    Object.assign(process.env, { PGHOST: 'localhost', PGDATABASE: 'test', PGUSER: 'test', PGPASSWORD: 'secret', PGSSL: 'invalid' });
    assert.throws(getDatabaseConfig, /PGSSL/);
    process.env.PGSSL = 'false';
    process.env.PGPORT = '5432';
    assert.equal(getDatabaseConfig().database, 'test');
    delete process.env.PGPASSWORD;
    assert.throws(getDatabaseConfig, /PGPASSWORD/);
  } finally {
    for (const key of Object.keys(process.env)) if (!(key in saved)) delete process.env[key];
    Object.assign(process.env, saved);
  }
});

import test from 'node:test';
import assert from 'node:assert/strict';
import { getTlsOptions } from '../src/config/tls.js';

test('HTTPS opcional conserva HTTP local si no hay archivos TLS', () => {
  assert.equal(getTlsOptions({}), undefined);
});

test('HTTPS requiere certificado y clave conjuntamente', () => {
  assert.throws(() => getTlsOptions({ TLS_CERT_FILE: 'not-opened' }), /conjuntamente/);
  assert.throws(() => getTlsOptions({ TLS_KEY_FILE: 'not-opened' }), /conjuntamente/);
});

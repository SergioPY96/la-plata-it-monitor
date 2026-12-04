import test from 'node:test';
import assert from 'node:assert/strict';
import { BACKEND_URL_KEY, normalizeBackendUrl, readBackendUrl, saveBackendUrl } from '../../frontend/js/backend-config.js';

test('URL vacia y HTTPS con ruta son configuraciones validas', () => {
  assert.equal(normalizeBackendUrl('  '), '');
  assert.equal(normalizeBackendUrl(' https://monitor.example/ '), 'https://monitor.example');
  assert.equal(normalizeBackendUrl('https://monitor.example:8443/api/'), 'https://monitor.example:8443/api');
});

test('rechaza protocolos inseguros y secretos en la URL', () => {
  for (const value of [
    'http://monitor.example', 'file:///config', 'javascript:alert(1)',
    'monitor.example', 'https://user:secret@monitor.example',
    'https://monitor.example?token=secret', 'https://monitor.example/#token',
    null, undefined
  ]) assert.throws(() => normalizeBackendUrl(value));
});

test('persistencia, lectura y borrado; una entrada invalida no reemplaza la URL guardada', () => {
  const values = new Map();
  const storage = {
    getItem: key => values.get(key) ?? null,
    setItem: (key, value) => values.set(key, value),
    removeItem: key => values.delete(key)
  };
  assert.equal(readBackendUrl(storage), '');
  saveBackendUrl('https://monitor.example/api/', storage);
  assert.equal(readBackendUrl(storage), 'https://monitor.example/api');
  assert.throws(() => saveBackendUrl('https://user:secret@monitor.example', storage));
  assert.equal(readBackendUrl(storage), 'https://monitor.example/api');
  assert.deepEqual([...values.keys()], [BACKEND_URL_KEY]);
  saveBackendUrl('', storage);
  assert.equal(readBackendUrl(storage), '');
  assert.equal(values.size, 0);
});

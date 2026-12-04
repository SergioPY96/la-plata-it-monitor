import test from 'node:test';
import assert from 'node:assert/strict';
import { readFile } from 'node:fs/promises';
import { JSDOM } from 'jsdom';
import { getRuntimePolicy } from '../../frontend/js/runtime-policy.js';
import { BackendConfigError, normalizeBackendUrl, saveBackendUrl, readBackendUrl } from '../../frontend/js/backend-config.js';
import { initializeApp } from '../../frontend/js/desktop-app.js';
import { getHealth, getBranches } from '../../frontend/js/api.js';

const nativeScript = await readFile(new URL('../src-tauri/src/runtime-policy.js', import.meta.url), 'utf8');
const html = await readFile(new URL('../../frontend/index.html', import.meta.url), 'utf8');

test('script nativo real se ejecuta antes del frontend aunque IPC termine sin separador', async () => {
  const dom = new JSDOM(html, { url: 'http://tauri.localhost', runScripts: 'outside-only' });
  let app;
  try {
    // Ejecutar el MISMO archivo incluido por Rust, concatenado a una IIFE como Tauri.
    dom.window.eval('(()=>{window.__TAURI_INTERNALS__={ready:true}})()' + nativeScript.replace('__NATIVE_DEVELOPMENT__', 'true'));
    const policy = getRuntimePolicy(dom.window);
    assert.equal(policy.development, true);
    assert.equal(policy.nativeInitializationFailed, false);
    assert.equal(dom.window.globalThis, dom.window);
    assert.throws(() => dom.window.eval('"use strict";window.__LA_PLATA_DEV__=false'));
    dom.window.localStorage.setItem('la-plata-it-monitor.backend-url.v1', 'http://127.0.0.1:3000');
    const calls = [];
    app = initializeApp({ document: dom.window.document, storage: dom.window.localStorage, policy,
      fetchHealth: async url => { calls.push(url + '/api/health'); },
      fetchBranches: async url => { calls.push(url + '/api/branches'); return []; }
    });
    await app.ready;
    assert.deepEqual(calls, ['http://127.0.0.1:3000/api/health', 'http://127.0.0.1:3000/api/branches']);
    assert.equal(dom.window.document.querySelector('#server-status').dataset.state, 'connected');
  } finally { app?.destroy(); dom.window.close(); }
});

test('el mismo script renderizado para produccion conserva HTTPS obligatorio', () => {
  const dom = new JSDOM('', { runScripts: 'outside-only' });
  try {
    dom.window.eval(nativeScript.replace('__NATIVE_DEVELOPMENT__', 'false'));
    const policy = getRuntimePolicy(dom.window);
    assert.equal(policy.development, false);
    assert.equal(policy.nativeInitializationFailed, false);
    assert.throws(() => normalizeBackendUrl('http://127.0.0.1:3000', policy), error => error.code === 'validation');
    assert.equal(normalizeBackendUrl('https://monitor.example', policy), 'https://monitor.example');
  } finally { dom.window.close(); }
});

test('ventana Tauri sin señal recibe diagnostico de inicializacion y no un falso error HTTPS', async () => {
  const dom = new JSDOM(html, { url: 'http://tauri.localhost' });
  dom.window.isTauri = true;
  const policy = getRuntimePolicy(dom.window);
  assert.equal(policy.development, false);
  assert.equal(policy.nativeInitializationFailed, true);
  let calls = 0;
  const app = initializeApp({ document: dom.window.document, storage: dom.window.localStorage, policy, fetchHealth: async () => { calls++; } });
  try {
    await app.ready;
    const message = dom.window.document.querySelector('#config-message');
    assert.equal(message.dataset.code, 'native-initialization');
    assert.match(message.textContent, /política nativa/);
    assert.doesNotMatch(message.textContent, /Usá HTTPS/);
    dom.window.document.querySelector('#backend-url').value = 'http://127.0.0.1:3000';
    dom.window.document.querySelector('#server-form').dispatchEvent(new dom.window.Event('submit', { cancelable: true }));
    assert.equal(message.dataset.code, 'native-initialization');
    assert.equal(calls, 0);
  } finally { app.destroy(); dom.window.close(); }
});

test('validacion y almacenamiento fallan por separado, sin revelar errores internos', () => {
  let writes = 0;
  const storage = {
    getItem() { throw new Error('private-profile-path'); },
    setItem() { writes++; throw new Error('disk-private-secret'); },
    removeItem() { throw new Error('disk-private-secret'); }
  };
  const policy = { development: true };
  assert.throws(() => saveBackendUrl('http://remote.example', storage, policy), error => error instanceof BackendConfigError && error.code === 'validation');
  assert.equal(writes, 0);
  assert.throws(() => saveBackendUrl('http://127.0.0.1:3000', storage, policy), error => error.code === 'storage' && /válida/.test(error.message) && !/private-secret/.test(error.message));
  assert.throws(() => readBackendUrl(storage, policy), error => error.code === 'storage' && /leer/.test(error.message));
  assert.throws(() => saveBackendUrl('', storage, policy), error => error.code === 'storage' && /borrar/.test(error.message));
});

test('formulario no atribuye un fallo de almacenamiento a la validacion de HTTPS', async () => {
  const dom = new JSDOM(html);
  const storage = { getItem: () => null, setItem() { throw new Error('Quota-private-secret'); }, removeItem() {} };
  const app = initializeApp({ document: dom.window.document, storage, policy: { development: true } });
  try {
    await app.ready;
    dom.window.document.querySelector('#backend-url').value = 'http://127.0.0.1:3000';
    dom.window.document.querySelector('#server-form').dispatchEvent(new dom.window.Event('submit', { cancelable: true }));
    const message = dom.window.document.querySelector('#config-message');
    assert.equal(message.dataset.code, 'storage');
    assert.match(message.textContent, /válida, pero no se pudo guardar/);
    assert.doesNotMatch(message.textContent, /HTTPS|private-secret/);
  } finally { app.destroy(); dom.window.close(); }
});

test('interfaz distingue servidor incorrecto, fallo de sucursales y fallo de red', async () => {
  for (const scenario of ['health', 'branches', 'network']) {
    const dom = new JSDOM(html, { url: 'https://client.example' });
    dom.window.localStorage.setItem('la-plata-it-monitor.backend-url.v1', 'https://monitor.example');
    const fetchImpl = async url => {
      if (scenario === 'network') throw new Error('internal-secret-host');
      if (url.endsWith('/health')) return Response.json({ status: 'ok', service: scenario === 'health' ? 'other' : 'la-plata-it-monitor' });
      return new Response('private-postgres-error', { status: 503 });
    };
    const app = initializeApp({ document: dom.window.document, storage: dom.window.localStorage,
      fetchHealth: (url, options) => getHealth(url, { ...options, fetchImpl }),
      fetchBranches: (url, options) => getBranches(url, { ...options, fetchImpl })
    });
    try {
      await app.ready;
      const message = dom.window.document.querySelector('#branches-message').textContent;
      assert.match(message, scenario === 'health' ? /no se identificó/ : scenario === 'branches' ? /respondió, pero no pudo consultar/ : /No se pudo conectar/);
      assert.doesNotMatch(message, /internal-secret|private-postgres/);
    } finally { app.destroy(); dom.window.close(); }
  }
});

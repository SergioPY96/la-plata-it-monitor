import test from 'node:test';
import assert from 'node:assert/strict';
import { readFile } from 'node:fs/promises';
import { JSDOM } from 'jsdom';
import { normalizeBackendUrl, readBackendUrl, saveBackendUrl, BACKEND_URL_KEY } from '../../frontend/js/backend-config.js';
import { getRuntimePolicy } from '../../frontend/js/runtime-policy.js';
import { getHealth, getBranches, healthUrl } from '../../frontend/js/api.js';
import { initializeApp } from '../../frontend/js/desktop-app.js';

const development = Object.freeze({ development: true });
const production = Object.freeze({ development: false });
const html = await readFile(new URL('../../frontend/index.html', import.meta.url), 'utf8');
const health = { status: 'ok', service: 'la-plata-it-monitor', stage: 1 };
const branch = { number: 35, name: 'Sucursal 35', default_dvr_ip: '172.168.135.8', enabled: false };

test('HTTP local explicito se permite solo con politica de desarrollo', () => {
  for (const url of ['http://127.0.0.1:3000', 'http://localhost:3000', 'http://LOCALHOST:3000/api/']) {
    assert.match(normalizeBackendUrl(url, development), /^http:\/\/(127\.0\.0\.1|localhost):3000/);
    assert.throws(() => normalizeBackendUrl(url));
    assert.throws(() => normalizeBackendUrl(url, production));
  }
  assert.equal(normalizeBackendUrl('https://remote.example', development), 'https://remote.example');
  assert.equal(normalizeBackendUrl('https://remote.example', production), 'https://remote.example');
});

test('rechaza HTTP remoto, aliases de loopback y autoridades ambiguas incluso en desarrollo', () => {
  for (const url of [
    'http://172.168.135.8', 'http://192.168.1.1', 'http://0.0.0.0', 'http://remote.example',
    'http://127.0.0.1.evil.example', 'http://localhost.evil.example', 'http://localhost.',
    'http://127.1', 'http://2130706433', 'http://0x7f000001', 'http://0177.0.0.1',
    'http://127.000.000.001', 'http://[::1]', 'http://127.0.0.1\\evil',
    'http://remote.example@127.0.0.1:3000', 'http://127.0.0.1:3000@remote.example'
  ]) assert.throws(() => normalizeBackendUrl(url, development), url);
});

test('HTTP local no admite credenciales, tokens ni fragmentos', () => {
  for (const suffix of ['?token=secret', '#secret']) {
    assert.throws(() => normalizeBackendUrl(`http://127.0.0.1:3000/${suffix}`, development));
  }
  assert.throws(() => normalizeBackendUrl('http://user:secret@localhost:3000', development));
  assert.throws(() => normalizeBackendUrl('http://localhost:3000', { development: 'true' }));
});

test('modo no se deduce de hostname, querystring, almacenamiento ni una bandera mutable', () => {
  assert.equal(getRuntimePolicy({ location: { hostname: 'localhost', search: '?development=true' }, localStorage: { development: true } }).development, false);
  assert.equal(getRuntimePolicy({ __LA_PLATA_DEV__: true }).development, false);
  const scope = {};
  Object.defineProperty(scope, '__LA_PLATA_DEV__', { value: true, writable: false, configurable: false });
  assert.equal(getRuntimePolicy(scope).development, true);
  const release = {};
  Object.defineProperty(release, '__LA_PLATA_DEV__', { value: false, writable: false, configurable: false });
  assert.equal(getRuntimePolicy(release).development, false);
  assert.throws(() => { release.__LA_PLATA_DEV__ = true; });
});

test('URL HTTP persiste para desarrollo pero no se acepta al pasar a produccion', () => {
  const values = new Map();
  const storage = { getItem: key => values.get(key) ?? null, setItem: (key, value) => values.set(key, value), removeItem: key => values.delete(key) };
  saveBackendUrl('http://127.0.0.1:3000/', storage, development);
  assert.equal(readBackendUrl(storage, development), 'http://127.0.0.1:3000');
  assert.throws(() => readBackendUrl(storage, production));
  assert.deepEqual([...values.keys()], [BACKEND_URL_KEY]);
});

test('health usa ruta correcta, omite credenciales y valida el servicio esperado', async () => {
  assert.equal(healthUrl('http://localhost:3000/api', development), 'http://localhost:3000/api/health');
  const controller = new AbortController();
  let options;
  const result = await getHealth('http://localhost:3000', {
    policy: development, signal: controller.signal,
    fetchImpl: async (_url, request) => { options = request; return Response.json(health); }
  });
  assert.equal(result.status, 'ok');
  assert.equal(options.method, 'GET');
  assert.equal(options.credentials, 'omit');
  assert.equal(options.redirect, 'error');
  assert.equal(options.signal, controller.signal);
  for (const invalid of [{ status: 'ok', service: 'other' }, { ...health, status: 'error' }, null]) {
    await assert.rejects(() => getHealth('http://localhost:3000', { policy: development, fetchImpl: async () => Response.json(invalid) }), /no válida/);
  }
});

function setup({ policy = development, fetchImpl, initialUrl = 'http://127.0.0.1:3000' } = {}) {
  const dom = new JSDOM(html, { url: 'http://localhost:1430' });
  dom.window.localStorage.setItem(BACKEND_URL_KEY, initialUrl);
  const app = initializeApp({ document: dom.window.document, storage: dom.window.localStorage, policy,
    fetchHealth: (url, options) => getHealth(url, { ...options, fetchImpl }),
    fetchBranches: (url, options) => getBranches(url, { ...options, fetchImpl })
  });
  return { dom, app, find: selector => dom.window.document.querySelector(selector), close() { app.destroy(); dom.window.close(); } };
}

test('al reabrir conecta con URL HTTP guardada: health primero y branches despues', async () => {
  const requests = [];
  const ui = setup({ fetchImpl: async url => {
    requests.push(url);
    return Response.json(url.endsWith('/health') ? health : { branches: [branch] });
  } });
  try {
    await ui.app.ready;
    assert.deepEqual(requests, ['http://127.0.0.1:3000/api/health', 'http://127.0.0.1:3000/api/branches']);
    assert.equal(ui.find('#server-status').dataset.state, 'connected');
    assert.match(ui.find('#branches-list').textContent, /35Sucursal 35.*Deshabilitada/);
    assert.equal(ui.dom.window.localStorage.getItem(BACKEND_URL_KEY), 'http://127.0.0.1:3000');
  } finally { ui.close(); }
});

test('produccion rechaza URL HTTP previamente guardada antes de cualquier solicitud', async () => {
  let calls = 0;
  const ui = setup({ policy: production, fetchImpl: async () => { calls++; return Response.json(health); } });
  try {
    await ui.app.ready;
    assert.equal(calls, 0);
    assert.equal(ui.find('#server-status').dataset.state, 'unconfigured');
    assert.equal(ui.find('#config-message').dataset.error, 'true');
  } finally { ui.close(); }
});

test('fallo de health no consulta branches y permite reconexion manual completa', async () => {
  let fail = true;
  const requests = [];
  const ui = setup({ fetchImpl: async url => {
    requests.push(url);
    if (fail) throw new Error('password=internal-secret');
    return Response.json(url.endsWith('/health') ? health : { branches: [branch] });
  } });
  try {
    await ui.app.ready;
    assert.equal(requests.length, 1);
    assert.equal(ui.find('#server-status').dataset.state, 'error');
    assert.equal(ui.find('#refresh-branches').textContent, 'Reconectar');
    assert.doesNotMatch(ui.find('body').textContent, /internal-secret/);
    fail = false;
    await ui.app.refresh();
    assert.equal(ui.find('#server-status').dataset.state, 'connected');
    assert.deepEqual(requests.slice(1), ['http://127.0.0.1:3000/api/health', 'http://127.0.0.1:3000/api/branches']);
  } finally { ui.close(); }
});

test('borrar configuracion durante health impide iniciar la consulta de sucursales', async () => {
  let finish;
  const requests = [];
  const ui = setup({ fetchImpl: url => { requests.push(url); return new Promise(resolve => { finish = resolve; }); } });
  try {
    ui.find('#clear-url').click();
    finish(Response.json(health));
    await ui.app.ready;
    assert.equal(requests.length, 1);
    assert.equal(ui.find('#server-status').dataset.state, 'unconfigured');
  } finally { ui.close(); }
});

test('CSP de produccion no autoriza HTTP; devCsp agrega solo las dos direcciones locales en 3000', async () => {
  const config = JSON.parse(await readFile(new URL('../src-tauri/tauri.conf.json', import.meta.url), 'utf8'));
  const connect = csp => csp.split(';').map(item => item.trim()).find(item => item.startsWith('connect-src ')).split(/\s+/).slice(1);
  assert.deepEqual(connect(config.app.security.csp), ['https:']);
  assert.deepEqual(connect(config.app.security.devCsp), ['https:', 'http://127.0.0.1:3000', 'http://localhost:3000']);
  assert.equal(config.app.security.devCsp.includes('*'), false);
});

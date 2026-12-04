import test from 'node:test';
import assert from 'node:assert/strict';
import { readFile } from 'node:fs/promises';
import { JSDOM } from 'jsdom';
import { initializeApp } from '../../frontend/js/desktop-app.js';
import { getBranches } from '../../frontend/js/api.js';
import { BACKEND_URL_KEY } from '../../frontend/js/backend-config.js';

const html = await readFile(new URL('../../frontend/index.html', import.meta.url), 'utf8');
const branches = [
  { number: 35, name: 'Sucursal 35', default_dvr_ip: '172.168.135.8', enabled: false },
  { number: 65, name: 'Sucursal 65', default_dvr_ip: '172.168.165.8', enabled: false }
];
const response = rows => Response.json({ branches: rows });
function setup({ initialUrl = '', fetchImpl = async () => response(branches), timeoutMs } = {}) {
  const dom = new JSDOM(html, { url: 'https://client.example' });
  if (initialUrl) dom.window.localStorage.setItem(BACKEND_URL_KEY, initialUrl);
  const app = initializeApp({
    document: dom.window.document, storage: dom.window.localStorage, timeoutMs,
    fetchHealth: async () => ({ status: 'ok', service: 'la-plata-it-monitor' }),
    fetchBranches: (url, options) => getBranches(url, { ...options, fetchImpl })
  });
  return {
    dom, app, find: selector => dom.window.document.querySelector(selector),
    save(url) {
      dom.window.document.querySelector('#backend-url').value = url;
      dom.window.document.querySelector('#server-form').dispatchEvent(new dom.window.Event('submit', { cancelable: true }));
    },
    close() { app.destroy(); dom.window.close(); }
  };
}
async function until(predicate) {
  for (let count = 0; count < 100; count++) {
    if (predicate()) return;
    await new Promise(resolve => setTimeout(resolve, 5));
  }
  assert.fail('La interfaz no alcanzo el estado esperado');
}

test('sin URL no inicia solicitudes y pide configurar el servidor', async () => {
  let calls = 0;
  const ui = setup({ fetchImpl: async () => { calls++; return response(branches); } });
  try {
    await ui.app.ready;
    assert.equal(calls, 0);
    assert.equal(ui.find('#server-status').dataset.state, 'unconfigured');
    assert.equal(ui.find('#refresh-branches').disabled, true);
  } finally { ui.close(); }
});

test('muestra carga y despues los datos devueltos por la API con estado conectado', async () => {
  let finish;
  const ui = setup({ initialUrl: 'https://monitor.example', fetchImpl: () => new Promise(resolve => { finish = resolve; }) });
  try {
    assert.equal(ui.find('#branches-message').dataset.state, 'loading');
    assert.equal(ui.find('#technical-directory').getAttribute('aria-busy'), 'true');
    assert.equal(ui.find('#refresh-branches').disabled, true);
    await until(() => typeof finish === 'function');
    finish(response(branches));
    await ui.app.ready;
    assert.equal(ui.find('#server-status').dataset.state, 'connected');
    const rows = [...ui.dom.window.document.querySelectorAll('#branches-list tr')].map(row => row.textContent);
    assert.deepEqual(rows, ['35Sucursal 35172.168.135.8Deshabilitada', '65Sucursal 65172.168.165.8Deshabilitada']);
    assert.equal(ui.find('#technical-directory').getAttribute('aria-busy'), 'false');
  } finally { ui.close(); }
});

test('lista vacia conserva conexion exitosa y no crea sucursales de ejemplo', async () => {
  const ui = setup({ initialUrl: 'https://monitor.example', fetchImpl: async () => response([]) });
  try {
    await ui.app.ready;
    assert.equal(ui.find('#server-status').dataset.state, 'connected');
    assert.equal(ui.find('#branches-message').dataset.state, 'empty');
    assert.equal(ui.find('#branches-list').children.length, 0);
    assert.equal(ui.find('#branches-table').hidden, true);
  } finally { ui.close(); }
});

test('fallo de conexion no muestra secretos y permite actualizar manualmente', async () => {
  let fail = true;
  const ui = setup({ initialUrl: 'https://monitor.example', fetchImpl: async () => {
    if (fail) throw new Error('password=secret internal.host');
    return response(branches);
  } });
  try {
    await ui.app.ready;
    assert.equal(ui.find('#server-status').dataset.state, 'error');
    assert.equal(ui.find('#branches-message').dataset.state, 'error');
    assert.doesNotMatch(ui.find('body').textContent, /secret|internal\.host/);
    assert.equal(ui.find('#refresh-branches').disabled, false);
    fail = false;
    ui.find('#refresh-branches').click();
    await until(() => ui.find('#server-status').dataset.state === 'connected');
  } finally { ui.close(); }
});

test('guardar y borrar conservan la configuracion local; URL invalida no inicia conexion', async () => {
  let calls = 0;
  const ui = setup({ fetchImpl: async () => { calls++; return response(branches); } });
  try {
    await ui.app.ready;
    ui.save('https://monitor.example/api/');
    await until(() => ui.find('#server-status').dataset.state === 'connected');
    assert.equal(ui.dom.window.localStorage.getItem(BACKEND_URL_KEY), 'https://monitor.example/api');
    ui.save('http://monitor.example');
    assert.equal(ui.find('#config-message').dataset.error, 'true');
    assert.equal(calls, 1);
    assert.equal(ui.dom.window.localStorage.getItem(BACKEND_URL_KEY), 'https://monitor.example/api');
    ui.find('#clear-url').click();
    assert.equal(ui.dom.window.localStorage.getItem(BACKEND_URL_KEY), null);
    assert.equal(ui.find('#server-status').dataset.state, 'unconfigured');
    assert.equal(ui.find('#branches-list').children.length, 0);
  } finally { ui.close(); }
});

test('timeout finaliza la carga y permite reintentar', async () => {
  const ui = setup({ initialUrl: 'https://monitor.example', timeoutMs: 15, fetchImpl: (_url, { signal }) => new Promise((_resolve, reject) => {
    signal.addEventListener('abort', () => reject(new Error('aborted')), { once: true });
  }) });
  try {
    await ui.app.ready;
    assert.equal(ui.find('#server-status').dataset.state, 'error');
    assert.match(ui.find('#branches-message').textContent, /demasiado/);
    assert.equal(ui.find('#refresh-branches').disabled, false);
  } finally { ui.close(); }
});

test('una respuesta anterior no reemplaza los datos del servidor nuevo', async () => {
  let finishOld;
  const ui = setup({ initialUrl: 'https://old.example', fetchImpl: url => url.includes('old.example')
    ? new Promise(resolve => { finishOld = resolve; })
    : Promise.resolve(response([{ ...branches[1], name: 'Nombre real del servidor nuevo' }])) });
  try {
    await until(() => typeof finishOld === 'function');
    ui.save('https://new.example');
    await until(() => ui.find('#server-status').dataset.state === 'connected');
    finishOld(response(branches));
    await ui.app.ready;
    assert.equal(ui.find('#branches-list').children.length, 1);
    assert.match(ui.find('#branches-list').textContent, /Nombre real del servidor nuevo/);
  } finally { ui.close(); }
});

test('borrar URL durante una consulta ignora su respuesta tardia', async () => {
  let finish;
  const ui = setup({ initialUrl: 'https://monitor.example', fetchImpl: () => new Promise(resolve => { finish = resolve; }) });
  try {
    await until(() => typeof finish === 'function');
    ui.find('#clear-url').click();
    finish(response(branches));
    await ui.app.ready;
    assert.equal(ui.find('#server-status').dataset.state, 'unconfigured');
    assert.equal(ui.find('#branches-list').children.length, 0);
  } finally { ui.close(); }
});

test('nombres de sucursal se renderizan como texto y nunca como HTML ejecutable', async () => {
  const ui = setup({ initialUrl: 'https://monitor.example', fetchImpl: async () => response([{ ...branches[0], number: 7, name: '<img src=x onerror=alert(1)>' }]) });
  try {
    await ui.app.ready;
    assert.equal(ui.find('#branches-list img'), null);
    assert.match(ui.find('#branches-list').textContent, /<img/);
    assert.match(ui.find('#branches-list').textContent, /^07/);
  } finally { ui.close(); }
});

import test from 'node:test';
import assert from 'node:assert/strict';
import { branchesUrl, getBranches } from '../../frontend/js/api.js';

const branch = { number: 35, name: 'Sucursal 35', default_dvr_ip: '172.168.135.8', enabled: false };

test('endpoint admite raiz, prefijo de proxy y sufijo /api sin duplicarlo', () => {
  assert.equal(branchesUrl('https://monitor.example/'), 'https://monitor.example/api/branches');
  assert.equal(branchesUrl('https://monitor.example/api/'), 'https://monitor.example/api/branches');
  assert.equal(branchesUrl('https://monitor.example/monitor'), 'https://monitor.example/monitor/api/branches');
  assert.throws(() => branchesUrl(''));
  assert.throws(() => branchesUrl('http://monitor.example'));
});

test('consulta GET HTTPS omite credenciales, evita redirecciones y conserva el signal', async () => {
  const controller = new AbortController();
  let request;
  const result = await getBranches('https://monitor.example', {
    signal: controller.signal,
    fetchImpl: async (url, options) => {
      request = { url, ...options };
      return Response.json({ branches: [{ ...branch, private_field: 'ignored' }] });
    }
  });
  assert.equal(request.url, 'https://monitor.example/api/branches');
  assert.equal(request.method, 'GET');
  assert.equal(request.credentials, 'omit');
  assert.equal(request.redirect, 'error');
  assert.equal(request.cache, 'no-store');
  assert.equal(request.mode, 'cors');
  assert.equal(request.signal, controller.signal);
  assert.deepEqual(result, [branch]);
});

test('fallos HTTP no propagan mensajes internos del backend', async () => {
  await assert.rejects(() => getBranches('https://monitor.example', {
    fetchImpl: async () => new Response('password=secret host=private', { status: 503 })
  }), { message: 'No se pudieron consultar las sucursales.' });
});

test('rechaza JSON y contratos invalidos en lugar de mostrar datos inventados', async () => {
  for (const payload of [null, {}, { branches: [{}] }, { branches: [branch, branch] }, { branches: [{ ...branch, enabled: 'false' }] }, { branches: [{ ...branch, default_dvr_ip: '999.1.1.1' }] }]) {
    await assert.rejects(() => getBranches('https://monitor.example', { fetchImpl: async () => Response.json(payload) }), /no válida/);
  }
  await assert.rejects(() => getBranches('https://monitor.example', { fetchImpl: async () => new Response('not-json') }), /no válida/);
});

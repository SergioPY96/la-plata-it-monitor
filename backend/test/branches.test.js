import test from 'node:test';
import assert from 'node:assert/strict';
import { createApp } from '../src/app.js';
import { parseAllowedOrigins } from '../src/config/cors.js';

const branches = [
  { number: 35, name: 'Sucursal 35', default_dvr_ip: '172.168.135.8', enabled: false },
  { number: 65, name: 'Sucursal 65', default_dvr_ip: '172.168.165.8', enabled: false }
];
async function withApi(database, callback, allowedOrigins = ['http://tauri.localhost', 'https://client.example']) {
  const server = createApp({ database, allowedOrigins }).listen(0, '127.0.0.1');
  await new Promise(resolve => server.once('listening', resolve));
  try { await callback(`http://127.0.0.1:${server.address().port}`); }
  finally { await new Promise(resolve => server.close(resolve)); }
}

test('branches devuelve solo numero, nombre, IP y habilitacion, incluidos registros deshabilitados', async () => {
  await withApi({ query: async () => ({ rows: branches.map(row => ({ ...row, internal_secret: 'not-for-client' })) }) }, async base => {
    const response = await fetch(`${base}/api/branches`);
    assert.equal(response.status, 200);
    assert.equal(response.headers.get('cache-control'), 'no-store');
    assert.deepEqual(await response.json(), { branches });
  });
});

test('branches responde lista vacia sin inventar datos', async () => {
  await withApi({ query: async () => ({ rows: [] }) }, async base => {
    assert.deepEqual(await (await fetch(`${base}/api/branches`)).json(), { branches: [] });
  });
});

test('fallo PostgreSQL produce 503 sin detalles internos', async () => {
  await withApi({ query: async () => { throw new Error('password=secret host=internal SELECT * FROM private'); } }, async base => {
    const response = await fetch(`${base}/api/branches`);
    assert.equal(response.status, 503);
    assert.deepEqual(await response.json(), { error: 'No se pudieron consultar las sucursales. Intente nuevamente.' });
  });
});

test('CORS refleja solo origenes autorizados y no habilita credenciales', async () => {
  await withApi({ query: async () => ({ rows: branches }) }, async base => {
    for (const origin of ['http://tauri.localhost', 'https://client.example']) {
      const response = await fetch(`${base}/api/branches`, { headers: { Origin: origin } });
      assert.equal(response.status, 200);
      assert.equal(response.headers.get('access-control-allow-origin'), origin);
      assert.match(response.headers.get('vary'), /Origin/);
      assert.equal(response.headers.get('access-control-allow-credentials'), null);
    }
  });
});

test('CORS rechaza origenes no autorizados antes de consultar PostgreSQL', async () => {
  let queries = 0;
  await withApi({ query: async () => { queries++; return { rows: branches }; } }, async base => {
    for (const origin of ['https://evil.example', 'null', 'https://client.example.evil.example']) {
      const response = await fetch(`${base}/api/branches`, { headers: { Origin: origin } });
      assert.equal(response.status, 403);
      assert.equal(response.headers.get('access-control-allow-origin'), null);
      assert.deepEqual(await response.json(), { error: 'Origen no autorizado.' });
    }
    assert.equal(queries, 0);
  });
});

test('preflight autorizado solo anuncia GET y Accept; no consulta datos', async () => {
  let queries = 0;
  await withApi({ query: async () => { queries++; return { rows: [] }; } }, async base => {
    const response = await fetch(`${base}/api/branches`, {
      method: 'OPTIONS', headers: { Origin: 'https://client.example', 'Access-Control-Request-Method': 'GET' }
    });
    assert.equal(response.status, 204);
    assert.equal(response.headers.get('access-control-allow-methods'), 'GET');
    assert.equal(response.headers.get('access-control-allow-headers'), 'Accept');
    assert.equal(queries, 0);
  });
});

test('sin origenes configurados se rechaza el navegador; health conserva su respuesta', async () => {
  await withApi({ query: async () => { throw new Error('No debe consultarse'); } }, async base => {
    const response = await fetch(`${base}/api/branches`, { headers: { Origin: 'http://tauri.localhost' } });
    assert.equal(response.status, 403);
    const health = await fetch(`${base}/api/health`);
    assert.deepEqual(await health.json(), { status: 'ok', service: 'la-plata-it-monitor', stage: 1 });
  }, []);
});

test('POST branches no permite habilitar o modificar sucursales', async () => {
  let queries = 0;
  await withApi({ query: async () => { queries++; return { rows: branches }; } }, async base => {
    const response = await fetch(`${base}/api/branches`, { method: 'POST' });
    assert.equal(response.status, 404);
    assert.equal(queries, 0);
  });
});

test('configuracion CORS requiere origenes exactos y rechaza comodines, rutas y credenciales', () => {
  assert.deepEqual(parseAllowedOrigins(' https://client.example,http://tauri.localhost,https://client.example '), ['https://client.example', 'http://tauri.localhost']);
  assert.deepEqual(parseAllowedOrigins(), []);
  for (const value of ['*', 'null', 'https://client.example/path', 'https://client.example/', 'https://user:secret@client.example', 'http://remote.example']) {
    assert.throws(() => parseAllowedOrigins(value));
  }
});

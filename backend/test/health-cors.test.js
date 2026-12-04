import test from 'node:test';
import assert from 'node:assert/strict';
import { createApp } from '../src/app.js';

async function withApi(callback) {
  const server = createApp({ database: { query: () => { throw new Error('health no debe consultar PostgreSQL'); } },
    allowedOrigins: ['http://localhost:1430', 'http://127.0.0.1:1430', 'http://tauri.localhost']
  }).listen(0, '127.0.0.1');
  await new Promise(resolve => server.once('listening', resolve));
  try { await callback(`http://127.0.0.1:${server.address().port}`); }
  finally { await new Promise(resolve => server.close(resolve)); }
}

test('health admite origenes Tauri y de desarrollo exactos sin cambiar su respuesta', async () => {
  await withApi(async base => {
    for (const origin of ['http://localhost:1430', 'http://127.0.0.1:1430', 'http://tauri.localhost']) {
      const response = await fetch(`${base}/api/health`, { headers: { Origin: origin } });
      assert.equal(response.status, 200);
      assert.equal(response.headers.get('access-control-allow-origin'), origin);
      assert.equal(response.headers.get('access-control-allow-credentials'), null);
      assert.deepEqual(await response.json(), { status: 'ok', service: 'la-plata-it-monitor', stage: 1 });
    }
  });
});

test('health rechaza origenes desconocidos, null y dominios que solo imitan localhost', async () => {
  await withApi(async base => {
    for (const origin of ['http://localhost:9999', 'http://localhost.evil.example:1430', 'http://remote.example', 'null']) {
      const response = await fetch(`${base}/api/health`, { headers: { Origin: origin } });
      assert.equal(response.status, 403);
      assert.equal(response.headers.get('access-control-allow-origin'), null);
      assert.deepEqual(await response.json(), { error: 'Origen no autorizado.' });
    }
  });
});

test('preflight health anuncia GET y permite diagnostico sin Origin', async () => {
  await withApi(async base => {
    const response = await fetch(`${base}/api/health`, { method: 'OPTIONS', headers: {
      Origin: 'http://localhost:1430', 'Access-Control-Request-Method': 'GET'
    } });
    assert.equal(response.status, 204);
    assert.equal(response.headers.get('access-control-allow-methods'), 'GET');
    assert.equal((await fetch(`${base}/api/health`)).status, 200);
  });
});

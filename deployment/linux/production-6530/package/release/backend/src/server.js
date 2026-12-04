import http from 'node:http';
import https from 'node:https';
import { createApp } from './app.js';
import { getServerConfig } from './config/env.js';
import { getTlsOptions } from './config/tls.js';

try {
  const { host, port } = getServerConfig();
  const tls = getTlsOptions();
  const app = createApp();
  const server = tls ? https.createServer(tls, app) : http.createServer(app);
  server.listen(port, host, () => {
    void app.locals.monitoring.start(); // Recupera solo la habilitación persistida; despacha con demora y límites.
    console.log(`La Plata IT Monitor: ${tls ? 'https' : 'http'}://${host}:${port}/api/health`);
  });
  server.on('error', () => {
    console.error('No se pudo iniciar el servidor. Revise la configuración HTTP/HTTPS.');
    process.exitCode = 1;
  });
  for (const signal of ['SIGINT', 'SIGTERM']) {
    process.once(signal, () => {
      const closed = new Promise(resolve => server.close(resolve));
      void Promise.all([closed,app.locals.monitoring.stop()]).then(() => app.locals.database.end()).catch(() => { process.exitCode = 1; });
    });
  }
} catch {
  console.error('No se pudo iniciar el servidor. Revise la configuración HTTP/HTTPS y CORS.');
  process.exitCode = 1;
}

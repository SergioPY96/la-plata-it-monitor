// Regresion optativa de la ventana NATIVA. No inyecta ni simula __LA_PLATA_DEV__.
const { chromium } = require('playwright-core');
const { spawn } = require('node:child_process');
const fs = require('node:fs/promises');
const os = require('node:os');
const path = require('node:path');
const net = require('node:net');
const assert = require('node:assert/strict');

async function freePort() {
  const server = net.createServer();
  await new Promise(resolve => server.listen(0, '127.0.0.1', resolve));
  const port = server.address().port;
  await new Promise(resolve => server.close(resolve));
  return port;
}
async function build(desktop, env) {
  // Cargo verifica los cambios nativos; nunca se prueba silenciosamente un .exe viejo.
  const args = ['build', '--locked', '--offline', '--manifest-path', path.join(desktop, 'src-tauri/Cargo.toml')];
  const child = spawn('cargo', args, { cwd: desktop, env, windowsHide: true, stdio: 'inherit' });
  await new Promise((resolve, reject) => {
    child.once('error', reject);
    child.once('exit', code => code === 0 ? resolve() : reject(new Error('No se pudo compilar la aplicacion nativa.')));
  });
}
async function main() {
  if (process.platform !== 'win32') throw new Error('La prueba nativa requiere Windows y WebView2.');
  const desktop = path.resolve(__dirname, '..');
  const cargoHome = process.env.CARGO_HOME || path.join(os.homedir(), '.cargo');
  const env = { ...process.env, PATH: path.join(cargoHome, 'bin') + path.delimiter + process.env.PATH };
  // Probar el contexto embebido, sin heredar un devUrl de otra sesion CLI.
  delete env.TAURI_CONFIG;
  await build(desktop, env);
  const port = await freePort();
  const profile = await fs.mkdtemp(path.join(os.tmpdir(), 'la-plata-native-regression-'));
  const exe = path.join(desktop, 'src-tauri/target/debug/la-plata-it-monitor-desktop.exe');
  const child = spawn(exe, [], { cwd: desktop, windowsHide: true, stdio: ['ignore', 'pipe', 'pipe'], env: {
    ...env, WEBVIEW2_ADDITIONAL_BROWSER_ARGUMENTS: '--remote-debugging-port=' + port,
    WEBVIEW2_USER_DATA_FOLDER: profile
  } });
  // Solo diagnosticos nativos; la aplicacion no imprime secretos.
  child.stderr.on('data', chunk => process.stderr.write(chunk));
  let browser;
  try {
    for (let attempt = 0; attempt < 120; attempt++) {
      try { browser = await chromium.connectOverCDP('http://127.0.0.1:' + port); break; }
      catch { await new Promise(resolve => setTimeout(resolve, 250)); }
    }
    assert.ok(browser, 'No se pudo adjuntar el depurador al WebView2 nativo.');
    let page;
    for (let attempt = 0; attempt < 120; attempt++) {
      page = browser.contexts().flatMap(context => context.pages()).find(page => page.url().includes('tauri.localhost'));
      if (page) break;
      await new Promise(resolve => setTimeout(resolve, 250));
    }
    assert.ok(page, 'No se encontro la ventana nativa con recursos embebidos.');
    await page.waitForSelector('#server-form', { state: 'attached' });
    const actual = await page.evaluate(() => ({
      descriptor: Object.getOwnPropertyDescriptor(window, '__LA_PLATA_DEV__'),
      sameContext: window === globalThis,
      help: document.querySelector('#url-help').textContent
    }));
    assert.equal(actual.sameContext, true);
    assert.equal(actual.descriptor?.value, true, 'Ejecutable desactualizado o politica nativa ausente.');
    assert.equal(actual.descriptor.writable, false);
    assert.equal(actual.descriptor.configurable, false);
    assert.match(actual.help, /En desarrollo/);
    await page.locator('#server-settings summary').click();
    await page.locator('#backend-url').fill('http://127.0.0.1:3000');
    await page.locator('#server-form button[type="submit"]').click();
    assert.equal(await page.locator('#config-message').getAttribute('data-error'), 'false', 'HTTP local fue rechazado por la ventana nativa.');
    await page.waitForFunction(() => document.querySelector('#server-status').dataset.state === 'connected');
    const rows = await page.locator('#branches-list tr').allTextContents();
    assert.ok(rows.some(row => row.startsWith('35') && row.includes('Deshabilitada')));
    assert.ok(rows.some(row => row.startsWith('65') && row.includes('Deshabilitada')));
    await page.reload({ waitUntil: 'domcontentloaded' });
    await page.waitForFunction(() => document.querySelector('#server-status').dataset.state === 'connected');
    assert.equal(await page.locator('#backend-url').inputValue(), 'http://127.0.0.1:3000');
    assert.equal(await page.evaluate(() => Object.getOwnPropertyDescriptor(window, '__LA_PLATA_DEV__').value), true);
    await page.locator('#devices-tab').click();
    await page.waitForFunction(() => document.querySelector('#device-list').children.length >= 2);
    await page.locator('[data-device-id]').first().click();
    await page.waitForFunction(() => document.querySelector('#channel-list').children.length === 4);
    assert.equal(await page.locator('#device-new').isDisabled(), true);
    assert.ok((await page.locator('#channel-list tr').allTextContents()).every(row => row.includes('Sin verificar')));
    console.log('Inventario nativo OK: dos DVR reales, cuatro posiciones por DVR, edicion protegida.');
    console.log('REGRESION NATIVA OK: señal real antes del frontend, HTTP local, health/branches, 35/65 deshabilitadas y recarga.');
  } finally {
    if (browser) await browser.close();
    if (!child.killed) child.kill();
    // Perfil aislado en TEMP; nunca se usa el perfil de la aplicacion del usuario.
  }
}
main().catch(error => { console.error(error.message); process.exitCode = 1; });

// Solo configuracion publica. No almacenar credenciales, tokens ni secretos.
export const BACKEND_URL_KEY = 'la-plata-it-monitor.backend-url.v1';

export class BackendConfigError extends Error {
  constructor(code, message) { super(message); this.code = code; }
}
const invalidUrl = () => new BackendConfigError('validation', 'Ingresá una dirección URL válida.');

export function normalizeBackendUrl(value, policy = {}) {
  if (typeof value !== 'string') throw invalidUrl();
  const input = value.trim();
  if (!input) return '';
  let url;
  try { url = new URL(input); }
  catch { throw invalidUrl(); }
  if (url.protocol !== 'https:') {
    // Verificar el host escrito: URL normaliza aliases numericos y barras inversas.
    const authority = input.match(/^http:\/\/([^/?#]+)/i)?.[1] ?? '';
    const explicitLoopback = /^(127\.0\.0\.1|localhost)(:\d{1,5})?$/i.test(authority);
    if (url.protocol !== 'http:' || policy.development !== true || !explicitLoopback ||
        !['127.0.0.1', 'localhost'].includes(url.hostname)) {
      if (explicitLoopback && policy.nativeInitializationFailed === true) {
        throw new BackendConfigError('native-initialization', 'La ventana no recibió la política nativa. Cerrá la aplicación y volvé a ejecutar npm run desktop:dev para recompilarla.');
      }
      throw new BackendConfigError('validation', 'Usá HTTPS. HTTP solo se permite para 127.0.0.1 o localhost en desarrollo.');
    }
  }
  if (url.username || url.password || url.search || url.hash) {
    throw new BackendConfigError('validation', 'La URL no debe incluir credenciales, parámetros ni fragmentos.');
  }
  return `${url.origin}${url.pathname.replace(/\/+$/, '')}`;
}

export function readBackendUrl(storage, policy = {}) {
  let stored;
  try { stored = storage.getItem(BACKEND_URL_KEY) ?? ''; }
  catch { throw new BackendConfigError('storage', 'No se pudo leer la dirección guardada en este equipo.'); }
  return normalizeBackendUrl(stored, policy);
}

export function saveBackendUrl(value, storage, policy = {}) {
  const url = normalizeBackendUrl(value, policy);
  try {
    if (url) storage.setItem(BACKEND_URL_KEY, url);
    else storage.removeItem(BACKEND_URL_KEY);
  } catch {
    throw new BackendConfigError('storage', url ? 'La dirección es válida, pero no se pudo guardar en este equipo.' : 'No se pudo borrar la dirección guardada en este equipo.');
  }
  return url;
}

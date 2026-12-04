import './env.js';
export const DEVELOPMENT_ORIGIN='http://127.0.0.1:1430';
export function withDevelopmentOrigin(value=''){return [...new Set([...parseAllowedOrigins(value),DEVELOPMENT_ORIGIN])].join(',');}

export function parseAllowedOrigins(value = '') {
  const origins = value.split(',').map(value => value.trim()).filter(Boolean);
  for (const origin of origins) {
    let url;
    try { url = new URL(origin); } catch { throw new Error('CORS_ALLOWED_ORIGINS invalido.'); }
    const local = ['localhost', 'tauri.localhost', '127.0.0.1', '[::1]'].includes(url.hostname);
    if (url.origin !== origin || (url.protocol !== 'https:' && !(url.protocol === 'http:' && local))) {
      throw new Error('CORS_ALLOWED_ORIGINS requiere origenes HTTPS exactos o un origen local de desarrollo.');
    }
  }
  return [...new Set(origins)];
}

export function getAllowedOrigins() {
  return parseAllowedOrigins(process.env.CORS_ALLOWED_ORIGINS);
}

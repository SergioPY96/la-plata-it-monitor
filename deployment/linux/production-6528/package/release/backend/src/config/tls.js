import { readFileSync } from 'node:fs';
import './env.js';

export function getTlsOptions(env = process.env) {
  const cert = env.TLS_CERT_FILE;
  const key = env.TLS_KEY_FILE;
  if (!cert && !key) return undefined;
  if (!cert || !key) throw new Error('Configure TLS_CERT_FILE y TLS_KEY_FILE conjuntamente.');
  return { cert: readFileSync(cert), key: readFileSync(key), minVersion: 'TLSv1.2' };
}

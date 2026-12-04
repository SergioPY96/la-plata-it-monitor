import { normalizeBackendUrl } from './backend-config.js';
import {clientFetch} from './persistent-auth-bridge.js';

export class ApiError extends Error {
  constructor(code, message, resource) { super(message); this.code = code; this.resource = resource; }
}

function endpointUrl(value, endpoint, policy = {}) {
  const base = normalizeBackendUrl(value, policy);
  if (!base) throw new Error('Configure la URL del servidor.');
  return `${base.endsWith('/api') ? base : `${base}/api`}/${endpoint}`;
}

export function branchesUrl(value, policy = {}) { return endpointUrl(value, 'branches', policy); }
export function healthUrl(value, policy = {}) { return endpointUrl(value, 'health', policy); }

function validBranch(branch) {
  const parts = typeof branch?.default_dvr_ip === 'string' ? branch.default_dvr_ip.split('.') : [];
  return Number.isInteger(branch?.number) && branch.number >= 1 && branch.number <= 65 &&
    typeof branch.name === 'string' && branch.name.trim().length > 0 && branch.name.length <= 512 &&
    typeof branch.enabled === 'boolean' && parts.length === 4 &&
    parts.every(part => /^\d{1,3}$/.test(part) && Number(part) <= 255);
}

async function getJson(url, { signal, fetchImpl = clientFetch } = {}, resource) {
  let response;
  try { response = await fetchImpl(url, {
    method: 'GET', headers: { Accept: 'application/json' },
    mode: 'cors', credentials: 'omit', cache: 'no-store', redirect: 'error', signal
  }); } catch { throw new ApiError('connection', 'No se pudo establecer la conexión con el servidor.', resource); }
  if (!response.ok) throw new ApiError('http', resource === 'health' ? 'El servidor rechazó la comprobación de salud.' : 'No se pudieron consultar las sucursales.', resource);
  try { return await response.json(); } catch { throw new ApiError('response', 'Respuesta del servidor no válida.', resource); }
}

export async function getHealth(backendUrl, options = {}) {
  const data = await getJson(healthUrl(backendUrl, options.policy), options, 'health');
  if (data?.status !== 'ok' || data?.service !== 'la-plata-it-monitor') {
    throw new ApiError('response', 'Respuesta del servidor no válida.', 'health');
  }
  return { status: data.status, service: data.service };
}

export async function getBranches(backendUrl, options = {}) {
  const data = await getJson(branchesUrl(backendUrl, options.policy), options, 'branches');
  if (!Array.isArray(data?.branches) || data.branches.length > 65 ||
      !data.branches.every(validBranch) || new Set(data.branches.map(branch => branch.number)).size !== data.branches.length) {
    throw new ApiError('response', 'Respuesta del servidor no válida.', 'branches');
  }
  return data.branches.map(({ number, name, default_dvr_ip, enabled }) => ({ number, name, default_dvr_ip, enabled }));
}

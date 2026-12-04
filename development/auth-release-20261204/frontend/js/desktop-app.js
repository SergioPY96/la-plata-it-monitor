import { initializeTechnicalDirectory } from './technical-directory.js';
import { BackendConfigError, readBackendUrl, saveBackendUrl } from './backend-config.js';
import { ApiError, getBranches, getHealth } from './api.js';
import { getRuntimePolicy } from './runtime-policy.js';

export function initializeApp({ document, storage, fetchBranches = getBranches, fetchHealth = getHealth, policy = getRuntimePolicy(), timeoutMs = 10000 }) {
  const form = document.querySelector('#server-form');
  const input = document.querySelector('#backend-url');
  const status = document.querySelector('#server-status');
  const message = document.querySelector('#config-message');
  const refreshButton = document.querySelector('#refresh-branches');
  const clearButton = document.querySelector('#clear-url');
  const section = document.querySelector('#technical-directory') || document.querySelector('#branches');
  const table = document.querySelector('#branches-table');
  const list = document.querySelector('#branches-list');
  const resultMessage = document.querySelector('#branches-message');
  const directory = initializeTechnicalDirectory({document,onRefresh:()=>refresh()});
  let backendUrl = '';
  let active;
  let generation = 0;
  if (policy.development === true) {
    document.querySelector('#url-help').textContent += ' En desarrollo se permite HTTP local en 127.0.0.1:3000 o localhost:3000.';
  }

  function showMessage(text, isError = false) {
    message.textContent = text;
    delete message.dataset.code;
    message.dataset.error = String(isError);
  }

  function configurationError(error) {
    showMessage(error instanceof BackendConfigError ? error.message : 'No se pudo acceder a la configuración local.', true);
    message.dataset.code = error instanceof BackendConfigError ? error.code : 'storage';
  }

  function setConnection(state, text) {
    status.dataset.state = state;
    status.textContent = text;
  }

  function showBranches(branches) {
    if(directory){directory.render(branches);return;}
    list.replaceChildren();
    for (const branch of branches) {
      const row = document.createElement('tr');
      for (const value of [String(branch.number).padStart(2, '0'), branch.name, branch.default_dvr_ip]) {
        const cell = document.createElement('td');
        cell.textContent = value;
        row.append(cell);
      }
      const cell = document.createElement('td');
      const badge = document.createElement('span');
      badge.className = `branch-state ${branch.enabled ? 'is-enabled' : 'is-disabled'}`;
      badge.textContent = branch.enabled ? 'Habilitada' : 'Deshabilitada';
      cell.append(badge);
      row.append(cell);
      list.append(row);
    }
    table.hidden = branches.length === 0;
  }

  async function refresh() {
    const current = ++generation;
    active?.abort();
    active = undefined;
    if (!backendUrl) { list.replaceChildren(); directory?.render([]); table.hidden = true; }
    refreshButton.disabled = true;
    if (!backendUrl) {
      section.setAttribute('aria-busy', 'false');
      resultMessage.dataset.state = 'unconfigured';
      resultMessage.textContent = 'Configurá el servidor central para consultar las sucursales.';
      setConnection('unconfigured', 'Pendiente de configurar');
      return;
    }
    const controller = new AbortController();
    active = controller;
    let timedOut = false;
    const timer = setTimeout(() => { timedOut = true; controller.abort(); }, timeoutMs);
    section.setAttribute('aria-busy', 'true');
    setConnection('loading', 'Conectando…');
    resultMessage.dataset.state = 'loading';
    resultMessage.textContent = 'Comprobando el servidor central…';
    try {
      await fetchHealth(backendUrl, { signal: controller.signal, policy });
      if (current !== generation) return;
      resultMessage.textContent = 'Cargando sucursales…';
      const branches = await fetchBranches(backendUrl, { signal: controller.signal, policy });
      if (current !== generation) return;
      showBranches(branches);
      table.dataset.stale = 'false';
      setConnection('connected', 'Conectado al servidor central');
      resultMessage.dataset.state = branches.length ? 'success' : 'empty';
      resultMessage.textContent = branches.length ? `${branches.length} sucursales registradas.` : 'No hay sucursales registradas.';
    } catch (error) {
      if (current !== generation) return;
      setConnection('error', 'Sin conexión · Reconexión disponible');
      resultMessage.dataset.state = 'error';
      table.dataset.stale = 'true';
      resultMessage.textContent = timedOut
        ? 'El servidor tardó demasiado en responder. Podés volver a intentar.'
        : error instanceof ApiError
          ? error.code === 'connection'
            ? 'No se pudo conectar al servidor. Verificá que esté iniciado y que la URL, CORS y TLS sean correctos.'
            : error.code === 'response'
              ? error.resource === 'health' ? 'El servidor no se identificó como La Plata IT Monitor.' : 'El servidor devolvió datos de sucursales no válidos.'
              : error.resource === 'health' ? 'El servidor rechazó la comprobación de salud.' : 'El servidor respondió, pero no pudo consultar las sucursales.'
          : 'No se pudieron cargar las sucursales. Revisá la conexión con el servidor.';
      if (list.children.length) resultMessage.textContent += ' Directorio desactualizado: se conserva la última consulta.';
    } finally {
      clearTimeout(timer);
      if (current === generation) {
        active = undefined;
        refreshButton.disabled = !backendUrl;
        refreshButton.textContent = status.dataset.state === 'error' ? 'Reconectar' : 'Actualizar';
        section.setAttribute('aria-busy', 'false');
      }
    }
  }

  function onSave(event) {
    event.preventDefault();
    try {
      const url = saveBackendUrl(input.value, storage, policy);
      if (backendUrl !== url) { list.replaceChildren(); directory?.render([]); table.hidden = true; }
      backendUrl = url;
      input.value = url;
      showMessage(url ? 'Dirección guardada.' : 'Dirección borrada.');
      document.dispatchEvent(new document.defaultView.CustomEvent('backend-config-changed'));
      void refresh();
    } catch (error) { configurationError(error); }
  }

  function onClear() {
    try {
      saveBackendUrl('', storage, policy);
      backendUrl = '';
      input.value = '';
      showMessage('Dirección borrada.');
      document.dispatchEvent(new document.defaultView.CustomEvent('backend-config-changed'));
      void refresh();
      input.focus();
    } catch (error) { configurationError(error); }
  }

  const onRefresh = () => { void refresh(); };
  try {
    backendUrl = readBackendUrl(storage, policy);
    input.value = backendUrl;
  } catch (error) {
    document.querySelector('#server-settings').open = true;
    configurationError(error);
  }
  if (policy.nativeInitializationFailed === true) {
    document.querySelector('#server-settings').open = true;
    configurationError(new BackendConfigError('native-initialization', 'La ventana no recibió la política nativa. Cerrá la aplicación y volvé a ejecutar npm run desktop:dev para recompilarla.'));
  }
  form.addEventListener('submit', onSave);
  clearButton.addEventListener('click', onClear);
  refreshButton.addEventListener('click', onRefresh);
  return {
    ready: refresh(),
    refresh,
    destroy() {
      directory?.destroy();
      generation++;
      active?.abort();
      form.removeEventListener('submit', onSave);
      clearButton.removeEventListener('click', onClear);
      refreshButton.removeEventListener('click', onRefresh);
    }
  };
}

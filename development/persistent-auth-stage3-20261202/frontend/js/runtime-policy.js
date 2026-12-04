// Valor inmutable inyectado por Tauri antes de cargar el frontend.
// Sin Tauri (o sin senal nativa) se aplica la politica de produccion.
export function getRuntimePolicy(scope = globalThis) {
  const flag = Object.getOwnPropertyDescriptor(scope, '__LA_PLATA_DEV__');
  const initialized = typeof flag?.value === 'boolean' && flag.writable === false && flag.configurable === false;
  return Object.freeze({
    development: initialized && flag.value === true,
    nativeInitializationFailed: scope.isTauri === true && !initialized
  });
}

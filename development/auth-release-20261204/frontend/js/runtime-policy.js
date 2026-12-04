// Valor inmutable inyectado por Tauri antes de cargar el frontend.
// Sin Tauri (o sin senal nativa) se aplica la politica de produccion.
export function getRuntimePolicy(scope = globalThis) {
  const flag = Object.getOwnPropertyDescriptor(scope, '__LA_PLATA_DEV__');
  const initialized = typeof flag?.value === 'boolean' && flag.writable === false && flag.configurable === false;
  const lab = Object.getOwnPropertyDescriptor(scope, '__LA_PLATA_AUTH_LAB__');
  const persistent=Object.getOwnPropertyDescriptor(scope,'__LA_PLATA_PERSISTENT_AUTH__');
  const persistentClient=initialized&&flag.value===false&&persistent?.value===true&&persistent.writable===false&&persistent.configurable===false;
  return Object.freeze({
    persistentClient,
    development: initialized && flag.value === true,
    authenticationLab: initialized && flag.value === false && lab?.value === true && lab.writable === false && lab.configurable === false,
    nativeInitializationFailed: scope.isTauri === true && !initialized
  });
}

export const monitoringReasons={
  database_unavailable:'PostgreSQL no está disponible',configuration_unavailable:'Falta la configuración persistente o su migración',
  credentials_unavailable:'La clave de credenciales seguras no está disponible',security_unavailable:'La configuración de seguridad no está disponible',
  configuration_stale:'No se pudo renovar la configuración del servidor',target_not_authorized:'El destino ya no está autorizado',
  authentication:'El DVR rechazó la autenticación',interrupted:'La verificación fue interrumpida',busy:'Otra operación está en curso',device_error:'No se pudo completar la verificación'
};
export const monitoringEnabled=runtime=>runtime.enabled===undefined?runtime.active===true:runtime.enabled===true;
export function runtimeLabel(runtime){
  if(runtime.status==='blocked'||runtime.error)return 'Programador bloqueado · '+(monitoringReasons[runtime.reason||runtime.error]||'Revise la seguridad y conexión del servidor');
  if(runtime.status==='disabled')return 'Programador deshabilitado · requiere activación administrativa';
  if(runtime.status==='starting')return 'Programador iniciando · verificando configuración persistente';
  if(runtime.status==='stopped')return 'Programador detenido en esta instancia';
  return runtime.active?'Programador activo':'Programador pausado';
}
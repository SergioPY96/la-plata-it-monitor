export class DiagnosticError extends Error {
  constructor(category, message, status=400) { super(message); this.category=category; this.status=status; }
}
export const descriptions={
  normal:'Consulta completada.', no_connection:'Sin conexión con el DVR.', timeout:'El DVR no respondió dentro del plazo.',
  authentication:'El DVR rechazó la autenticación.', unsupported:'El dispositivo no admite esta consulta.',
  device_error:'El dispositivo devolvió un error.', invalid_response:'El dispositivo devolvió una respuesta no válida.',
  tls:'No se pudo validar el certificado TLS del DVR.', unverified:'No hay evidencia suficiente para determinar el estado.',
  configuration:'Revise el destino autorizado, protocolo, puerto y credenciales del servidor.',
  configuration_changed:'La configuración del equipo cambió durante la verificación.', interrupted:'La verificación fue interrumpida antes de finalizar.'
};

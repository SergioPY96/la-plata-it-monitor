# Canal seguro y continuación del piloto DVR65

## Bloqueo confirmado

El responsable confirmó que todavía no hay un canal aprobado. El 05/11/2026 Ubuntu no logró abrir TLS en 172.168.165.8:443 (35 ms, una conexión, sin credenciales). El backend tiene cero destinos ISAPI aprobados y cero credenciales DVR almacenadas. Esto no prueba que el modelo carezca de HTTPS: podría estar deshabilitado o usar otro puerto; no se escanearon alternativas.

## Recomendación

Priorizar **HTTPS nativo del DVR**, con TLS 1.2 o superior y certificado cuyo SAN identifique 172.168.165.8, firmado por una CA interna aprobada. La clave privada debe generarse y permanecer en el DVR. Ubuntu recibirá únicamente la CA pública necesaria para verificarlo.

Hace falta un administrador autorizado con acceso a la consola local del DVR o un canal de administración ya protegido. Esta etapa no autoriza omitir ese acceso ni enviar contraseña por HTTP para habilitar HTTPS. No se modificó el DVR ni se generaron claves privadas para él.

Si el firmware no permite HTTPS compatible y verificable, evaluar una VPN o un gateway en la sucursal con Redes y Seguridad. Deben definirse los extremos cifrados y el riesgo del último tramo. Un túnel SSH que termina en Ubuntu y continúa por HTTP sin protección hasta el DVR **no** resuelve el problema. No se declara una VPN instalada o aprobada sin evidencia.

## Secuencia requerida

1. El administrador de la sucursal confirma modelo/firmware exactos y el puerto HTTPS desde la consola local, sin sondear rangos de puertos.
2. Se autoriza explícitamente el cambio de configuración y su reversión; se habilita TLS compatible y se entrega el CSR/certificado público, nunca la clave privada.
3. Se valida desde Ubuntu la conexión sin autenticación, SAN, cadena, vigencia, protocolo TLS y confianza. No usar rejectUnauthorized=false, NODE_TLS_REJECT_UNAUTHORIZED=0 ni excepciones de certificado.
4. Se revisa el destino registrado y se aprueba únicamente su ID/IP/puerto/protocolo/CA. El perfil y nftables del monitor deben concordar y renovar la aprobación de integridad. No se abren las 65 sucursales.
5. Se aprovisionan las credenciales mediante entrada protegida en el servidor; se guardan con AES-GCM y clave externa a PostgreSQL. No enviarlas por chat, argumentos de consola ni archivos del proyecto.
6. Se ejecuta una primera comprobación manual autorizada. Comparar identidad, canales y HDD con la consola del DVR; conservar respuestas técnicas anonimizadas para variantes no reconocidas.
7. Probar grabaciones manuales de 15 minutos, 24 horas y 7 días. La ausencia por movimiento no es una falla. Confirmar hora/zona del DVR y que una búsqueda parcial no se muestre como completa.
8. Con evidencia de modelo/firmware, completar eventos y estado operativo/uptime. AlertStream es un flujo persistente, no un GET ordinario que termina; requiere presupuesto propio de conexiones, tamaño y duración. Un evento inactive no confirma señal.
9. Diseñar las búsquedas automáticas de grabación con opt-in, límites y exclusión compartida. El lease actual es 60 s y el diagnóstico general 20 s; no insertar búsquedas manuales de hasta 120 s en ese trabajo sin rediseñarlo y probar cancelación/recuperación.
10. Activar progresivamente solo el DVR validado. Mantener límites de concurrencia y las dos confirmaciones de falla/recuperación. Repetir el procedimiento por equipo; no asumir el mismo firmware en 65 locales.

## Qué significa una falla de grabación

Encontrar un segmento confirma su existencia en el intervalo, no grabación continua ni grabación actual. Para confirmar interrupciones se necesitan segmentos de toda la ventana, paginación completa, reloj validado y una política/schedule de grabación continua conocida por canal. Con movimiento o política desconocida, los huecos no prueban una falla. No se activan nuevas incidencias físicas por esos casos.

## Aprobaciones y datos pendientes

- Responsable y autorización para acceder a la consola del DVR y habilitar su HTTPS, o aprobación/evidencia del canal alternativo.
- Puerto TLS real, CA pública y certificado verificable; compatibilidad TLS 1.2+.
- Credenciales, a introducir exclusivamente por el procedimiento protegido del servidor cuando el canal esté validado.
- Evidencia ISAPI de identidad, almacenamiento, canales, grabaciones y eventos de este firmware.
- Política de grabación por canal antes de interpretar huecos.

La consulta de Estado técnico guardado y el monitoreo TCP existente pueden seguir funcionando mientras se resuelve este bloqueo. No deben presentarse como diagnóstico completo ISAPI.

Referencia oficial del fabricante: [integración y naturaleza persistente de AlertStream](https://www.hikvisioneurope.com/eu/portal/portal/Technology%20Partner%20Program/02-Solutioins%20of%20Hikvision%20product%20integration/Perimeter%20Protection%20NVR%20Integration%20Solution.pdf).
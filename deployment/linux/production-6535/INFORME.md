# Etapa 6.5.35 — Compatibilidad de autenticación ISAPI

Fecha: 09/11/2026. Equipo afectado: sucursal 03, DVR `172.168.103.8`. Servidor: `10.0.111.140`.

## Resultado y límite de validación

Corrección desplegada en Ubuntu. Backend listo, programador activo, TLS verificado, guardián correcto y servicios/temporizadores activos y habilitados. Nueva aplicación Windows `artifacts/LaPlataITMonitor-6535.exe` compilada, verificada y abierta; acceso directo actualizado.

**La autenticación real del DVR 03 queda pendiente del usuario**, quien pidió ingresar personalmente sus credenciales después del ajuste. No se enviaron credenciales al DVR 03 durante esta intervención. No se registró ni habilitó automáticamente ese equipo.

## Causa comprobada

Una consulta sin credenciales a `/ISAPI/System/deviceInfo` recibió HTTP 401 y dos campos `WWW-Authenticate`: Digest MD5 (realm DVRNVRDVS, qop auth, opaque vacío) y Basic. Node podía presentar ambos campos unidos. El analizador anterior incorporaba el segundo `realm`, perteneciente a Basic, como parámetro duplicado de Digest y rechazaba la negociación antes de enviar credenciales. Con Basic primero, el transporte tampoco llegaba a considerar Digest por HTTP.

El cálculo MD5 existente coincide con el vector de referencia y no fue reemplazado. La estructura de desafíos múltiples está contemplada por [RFC 9110 §11.6.1](https://www.rfc-editor.org/rfc/rfc9110.html#section-11.6.1); el cálculo y los parámetros de Digest se describen en [RFC 7616](https://www.rfc-editor.org/rfc/rfc7616.html).

## Implementación

- Conservación de los campos originales de autenticación y separación de desafíos respetando comas y escapes dentro de valores entre comillas.
- Selección de Digest compatible independientemente del orden de Basic/Digest. Se mantienen MD5, MD5-sess, SHA-256 y SHA-256-sess, la firma del método GET/POST y el rechazo de parámetros duplicados dentro de un mismo desafío.
- Se refleja `opaque` incluso cuando es vacío.
- Cada consulta sigue limitada a una solicitud inicial sin credenciales y, si corresponde, una única solicitud autenticada. No hay reintento con otra contraseña ni degradación a Basic después de un rechazo. Basic continúa permitido únicamente con HTTPS.
- Se mantienen lista de destinos autorizados, endpoints permitidos, plazos, tamaños máximos, validación TLS y rechazo de redirecciones.
- Razones estáticas y seguras para distinguir negociación no compatible, credenciales rechazadas/cuenta restringida y acceso denegado. Un 401 del DVR no se presenta como prueba definitiva de contraseña incorrecta. La API de detección conserva HTTP 400 para estos casos, sin invalidar la sesión administrativa de Windows.
- No se exponen contraseñas, desafíos ni textos arbitrarios del DVR en los nuevos mensajes.

## Credenciales y registro

Revisado el flujo detección → vista previa → confirmación → almacenamiento. No se identificó un defecto en el almacenamiento: las credenciales se conservan exactamente, con cifrado AES-256-GCM y asociación criptográfica al destino. Las pruebas verifican espacios, símbolos, Unicode y rechazo de un destino diferente. No se cambiaron claves, contraseñas, esquemas ni datos existentes.

La consulta del inventario no encontró registro ni credenciales guardadas para el DVR 03. La detección fallida no debe registrar un equipo; la confirmación posterior conserva sus protecciones e idempotencia.

## Pruebas y evidencias

| Comprobación | Resultado | Evidencia |
|---|---|---|
| Regresión backend con PostgreSQL temporal independiente | 506 aprobadas, 0 fallidas, 0 omitidas | `evidence/regression-tests.log` (bloque backend) |
| Pruebas específicas de autenticación, detección, grabaciones y cifrado | 43 aprobadas, 0 fallidas | `evidence/authentication-tests.log` |
| Pruebas nativas Ubuntu, red privada y sin acceso a secretos del servidor | 31 aprobadas, 0 fallidas | `evidence/NATIVE.json`, `native-tests.tap` |
| Regresión final Windows y navegador real con base independiente | 166 aprobadas, 0 fallidas, 0 omitidas | `evidence/desktop-tests-verified.log` |
| Ejecutable final contra HTTPS real, solo lectura | 5 comprobaciones aprobadas, sin errores JavaScript ni diagnósticos disparados | `evidence/native-results.json`, `native-windows-final.log` |
| Respuesta real guardada del DVR 03 interpretada por el código desplegado | Digest MD5 seleccionado, opaque vacío conservado, 0 solicitudes con credenciales | `evidence/REAL-CHALLENGE.json` |
| Seguridad, arranque, respaldo y configuración persistente | Preservados y verificados | `evidence/FINAL.json`, `BACKUP-COMPLETION.json` |
| Continuidad programada | Nuevas verificaciones normales después del despliegue, sin adelantar consultas | `evidence/MONITORING-CONTINUITY.json` |

Las ejecuciones iniciales de Windows detectaron expectativas anteriores al rediseño 6.5.34 y un desborde real de la tabla desplegada a 390 px. Se actualizaron las expectativas de prueba, se cerró el desplegable de configuración antes de operar el panel y se corrigió la restricción de ancho del contenedor. La ejecución final aprobó todas las pruebas. Los registros iniciales se conservan para trazabilidad.

La primera ejecución visual coincidió con una conexión fallida; la repetición y la verificación final consultaron HTTPS correctamente. No se desactivó la validación de certificados del WebView. La comprobación adicional mediante curl de Windows necesitó `--ssl-no-revoke` por ausencia de información de revocación de la CA interna; no se utilizó `--insecure`.

## Despliegue y recuperación

Release Ubuntu: `20261109T184408Z-cd518176`. Paquete backend SHA-256: `9884d0eb6d3670d6842dbbafc98aac05904ee1963b53d1209f00934b8eba2ffe`. Se verificaron los 883 archivos del paquete y las 16 migraciones existentes, sin cambios de esquema. Antes de aplicar se completó y verificó el respaldo cifrado. Se conservaron la configuración de monitoreo, los límites de recursos, las protecciones de arranque de 6.5.32, las credenciales y la configuración ajena a esta aplicación.

La release previa y las configuraciones necesarias para reversión quedaron guardadas en el servidor. El procedimiento de reversión controlada está en `server.py rollback`; restaura la release y autorizaciones anteriores sin borrar historiales ni respaldos.

Ejecutable Windows SHA-256: `4974ef5035a9d5d5656614c0e3f6360d5e09e6ff29e1a650c2032b15e1188668`. Compilación Tauri con recursos incorporados y política de producción (`__LA_PLATA_DEV__ = false`), perfil de compilación debug. Ventana abierta PID 27800. Se conserva copia del acceso directo anterior.

## Validación pendiente del usuario

1. En la nueva aplicación, abrir Dispositivos y la detección de DVR para sucursal 03 / `172.168.103.8`, con el protocolo y puerto autorizados.
2. Ingresar usuario y contraseña y ejecutar **una sola detección**.
3. Si muestra identidad/modelo y canales, revisar la vista previa y confirmar el registro cuando corresponda.
4. Si aparece rechazo, revisar el nuevo mensaje antes de repetir. No ejecutar detecciones consecutivas que puedan bloquear la cuenta.

La corrección de compatibilidad está comprobada con la respuesta real y equipos simulados. Solo la detección autenticada que realice el usuario permitirá confirmar el resultado final con las credenciales reales del DVR 03.
# Alertas: carga automática y recuperación de sesión

Fecha: 13/11/2026, horario de Paraguay. Corrección del cliente Windows; sin despliegue ni cambios de configuración en Ubuntu, sin migraciones, cambios de DVR o push.

## Causas confirmadas en el código

1. `incidents-app.js` no consultaba las tarjetas al recibir una autorización válida. Mostraba un mensaje que exigía seleccionar la pestaña o actualizar; si la autorización llegaba después del clic, la consulta no se retomaba.
2. Cada cambio de token, incluso una renovación legítima, ejecutaba `cards.clear()` y borraba los últimos datos. La renovación de la sesión corta podía dejar las tarjetas con «Sin consultar».
3. El primer HTTP 401 de una sesión corta establecía `nativePaused=true`, borraba la sesión y detenía el temporizador. Se confundía el vencimiento de la sesión corta con la revocación de la autorización persistente del equipo.
4. La recuperación nativa estaba vinculada al contador de navegación del inventario. Navegar mientras Windows respondía podía invalidar su resultado y provocar otra recuperación innecesaria.
5. Un error de lectura del inventario invalidaba también la autorización de Alertas. Además, cambiar de backend con Alertas visible no siempre iniciaba la recuperación de sesión: el controlador de conexión solo contemplaba Resumen o Dispositivos.

Estas causas son del cliente. La API existente y la autorización protegida ya permiten recuperar sesiones; no fue necesario ampliar permisos ni modificar el backend operativo.

## Comportamiento corregido

- Alertas consulta automáticamente al obtener autorización y al entrar a la pestaña. La conexión inicial y los cambios de backend funcionan desde cualquier sección.
- Las comprobaciones visuales siguen cada **30 segundos** cuando la aplicación está visible. Al volver de una ventana oculta se consulta nuevamente.
- Ante errores de consulta, se conserva la última respuesta completa y se marca como desactualizada. Los reintentos usan **60 y luego 120 segundos**, con techo de 120 segundos; después de una respuesta válida vuelven a 30 segundos. Se mantienen límites de páginas, duración y deduplicación existentes.
- Si nunca hubo una consulta válida, se muestra **«—»**, pendiente/no verificable y un motivo; no se publica un cero. Cero significa una respuesta válida sin incidencias para el alcance consultado.
- Se diferencian falta de sesión, acceso denegado, error de conexión, respuesta no validable y ausencia confirmada de incidencias. Se usan mensajes sanitizados; no se muestran excepciones internas arbitrarias.
- La renovación nativa es compartida por las consultas concurrentes, independiente de la navegación. Utiliza la autorización DPAPI existente, sin aprovisionar otra autorización automáticamente ni recuperar la clave manualmente.
- Se renueva antes del vencimiento informado de la sesión, como máximo cada 12 minutos y con un minuto de margen. Un rechazo 401 de una sesión corta permite recuperarla y reintentar una lectura una sola vez. No se repiten escrituras automáticamente ni se confunde un rechazo de credenciales del DVR con la sesión administrativa.
- Ante un fallo temporal de recuperación nativa se reintenta a los **10, 30, 60 y luego 300 segundos**, sin ráfagas. Una autorización revocada, vencida o no permitida permanece bloqueada y requiere intervención explícita; no se reautoriza sola.
- Los datos se conservan en memoria durante una recuperación temporal dentro del mismo servidor. Cambiar de servidor, cerrar sesión o revocar explícitamente la autorización limpia el alcance protegido. No se guardan tokens, claves ni incidencias en almacenamiento web.

## Pruebas

| Verificación | Resultado |
| --- | --- |
| Suite backend completa | 390 aprobadas, 0 fallidas; 33 condicionadas a otros entornos omitidas |
| Suite cliente completa | 181 aprobadas, 0 fallidas; 2 integrales ejecutadas por separado |
| PostgreSQL temporal: API de diagnóstico existente | 7 aprobadas, sin fallos ni omisiones |
| Edge + PostgreSQL temporal: reemplazo, inventario, monitoreo, persistencia y vista de cámaras | 20 aprobadas, sin fallos ni omisiones |
| Compilación Tauri y NSIS | Correcta |

Las nuevas pruebas cubren arranque sin visitar Dispositivos, ingreso a Alertas, primer fallo sin datos, error con datos anteriores, reintentos, cero confirmado, renovación concurrente de sesión, fallo temporal nativo, revocación, cambio de servidor y fallo del inventario independiente de la sesión validada. Las pruebas existentes de navegación se ajustaron para exigir una sola recuperación compartida, conservando las verificaciones de autorización y almacenamiento seguro.

La suite también detectó un problema local anterior de empaquetado Linux: el constructor incluía directorios operativos `*-review`, entre ellos accesos directos con espacios, incompatibles con el manifiesto permitido. Se excluyeron esos directorios del paquete y se añadió una comprobación. No se relajó el validador ni se modificaron herramientas instaladas en Ubuntu. Esto evita distribuir capturas, accesos directos y evidencia operativa como herramientas de despliegue.

La procedencia del cliente mantiene hashes exactos, snapshots y la cadena de revisiones anteriores, con pruebas negativas de manipulación. Las aprobaciones anteriores no se reescribieron.

## Validación real Windows → HTTPS → Ubuntu

Se abrió una ventana Tauri de producción con la CA confiable existente y la autorización nativa guardada. No se introdujo una clave ni se visitó Dispositivos para habilitar Alertas. Se comprobó carga inicial, ingreso a la pestaña y recarga completa de la aplicación.

La prueba bloqueó temporalmente las consultas de incidencias **solo en el cliente de ensayo**. Las tarjetas conservaron las 19 incidencias de cámaras sin señal, mostraron el motivo de conexión y se recuperaron automáticamente en aproximadamente 60 segundos. No se detuvo el backend ni su monitoreo.

También se simularon respuestas 401 para la sesión anterior dentro de ese cliente. La aplicación recuperó una sesión nueva mediante el mecanismo nativo real y volvió a consultar Ubuntu por HTTPS, sin solicitar la clave. La simulación no revocó autorizaciones ni alteró el reloj o la caducidad del servidor. No se esperó un vencimiento natural de quince minutos; se validaron su tratamiento y renovación con rechazos controlados y temporizadores simulados en las pruebas unitarias.

Evidencia final: `WINDOWS-VALIDATION.json`, `windows-live.log`, capturas de carga, desconexión y recuperación. Cero errores JavaScript, cero escrituras inesperadas, cero solicitudes directas a DVR. La autorización se procesó en memoria y mediante DPAPI; no se exportó ningún token al informe.

## Archivos

- `frontend/js/inventory-app.js`: recuperación y renovación nativa compartida, reintento limitado de lecturas y separación entre errores de inventario y autorización.
- `frontend/js/incidents-app.js`: carga inicial, actualización periódica, conservación de datos y errores diferenciados.
- `frontend/js/incident-cards.js`: estado desactualizado y primera consulta desconocida, conservando contadores.
- `frontend/js/alerts-app.js`: conserva el resumen al cambiar la sesión dentro del mismo servidor.
- `frontend/js/app.js`: recupera la conexión desde cualquier pestaña.
- `desktop/test/alerts-autoload.test.js`, `desktop/test/incidents.test.js`, `desktop/test/inventory.test.js`: pruebas y expectativas actualizadas.
- `backend/scripts/verify-alerts-autoload-revision.cjs`, `backend/scripts/verify-client-provenance.cjs`, `backend/test/alerts-autoload-provenance.test.js`: integridad de la revisión local.
- `backend/scripts/build-linux.cjs`, `backend/test/linux-deployment.test.js`: exclusión comprobada de evidencia operativa del empaquetado.
- Este directorio: snapshots, manifiesto de cambios, pruebas, validación Windows y copia del acceso directo anterior.

No hubo cambios en rutas API, tablas, migraciones, Rust/DPAPI, certificados, credenciales ni permisos del servidor.

## Uso y reversión

Cerrar y volver a abrir La Plata IT Monitor desde su acceso directo actualizado. Con el servidor configurado y una autorización vigente, Alertas carga sin solicitar la clave. Si Windows informa que la autorización fue revocada o venció, la corrección no omite ese control.

Cliente final: `artifacts/LaPlataITMonitor-alerts-autoload-r2.exe`. SHA-256: `782812617022d571b01e6c336d15f057b8478275497f2929389dae8b66f3ce46`.

Se conserva el cliente anterior `artifacts/LaPlataITMonitor-camera-recording.exe` y su acceso directo en `La Plata IT Monitor.previous.lnk`. Para revertir: cerrar el cliente y restaurar esa copia del acceso directo en el Escritorio del usuario. No se necesita rollback SQL ni intervención en Ubuntu. No se cerraron por la fuerza las ventanas que el usuario ya tuviera abiertas.

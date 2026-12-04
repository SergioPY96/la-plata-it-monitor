# Optimización de consultas ISAPI — primera etapa

Validación y despliegue: 13/11/2026. Servidor `10.0.111.140`.

## Resultado

Se desplegó `6.5.42-isapi-cache`, release `20261113T181818Z-0f63879f`, revisión 18. La promoción finalizó a las **15:19:04 de Paraguay**. PostgreSQL permanece en esquema 019; **no se crearon ni ejecutaron migraciones**.

Primero se validaron los tres archivos en Linux/Node.js 24/PostgreSQL 16 aislados. Después se utilizó el mecanismo protegido existente: verificación de origen, hashes, recibo nativo, permisos, atestaciones, guardián, nftables, configuración y respaldo cifrado reciente. Se realizó un reinicio controlado del backend; no se habilitaron dispositivos adicionales ni se modificaron los DVR.

## Cambios de funcionamiento

| Información | Política aplicada | Evidencia nueva |
| --- | --- | --- |
| Identidad del DVR | Caché de 1 hora, con fecha original visible | Una identidad guardada no acredita conexión ni autenticación actual |
| Ruta de canales | Recuerda la alternativa compatible durante 6 horas | Consulta nuevamente los canales en cada diagnóstico |
| Eventos HDD incompatibles | Omite únicamente incompatibilidad explícita durante 6 horas | Se informa `No verificable`, nunca ausencia de errores ni recuperación |
| Señal y HDD | Lecturas nuevas en cada diagnóstico general | Mantiene estados y confirmación de incidencias existentes |
| Fecha/zona horaria | Sin cambios; tarea independiente cada 5 minutos | Lectura nueva, sin reutilizar resultados |
| Grabaciones, TCP e ICMP | Sin cambios | Conservan su programación y autorizaciones |

Los vencimientos se cuentan desde la consulta original; los aciertos de caché no los prolongan. Los diagnósticos manuales omiten las cachés y renuevan la información consultada.

La caché queda ligada al destino autorizado, protocolo/puerto, información registrada, revisión de credenciales y CA. Se invalida ante cambios detectados de identidad/firmware, ruta o conjunto de canales, además de fallos de comunicación/autenticación. Un cambio físico sin indicios en las respuestas se descubrirá al renovar la identidad, como máximo al siguiente diagnóstico después del vencimiento de una hora; la caché no permite prometer detección inmediata de ese cambio.

No se guardan contraseñas, señales, salud del HDD ni confirmaciones de recuperación en la caché. Los errores de formato, autenticación, TLS o red no se almacenan como incompatibilidad. Se reutiliza `devices.capabilities.isapi_cache`, con escrituras transaccionales y sin alterar registros históricos. Los intentos reales y sus métricas se conservan en `checks.details`; una consulta omitida no se registra como petición ejecutada.

## Archivos

Código desplegado, exclusivamente:

- `backend/src/adapters/recorders/hikvision/index.js`: caché de metadatos y compatibilidad; lecturas de estado frescas.
- `backend/src/diagnostics/service.js`: vinculación e invalidación, persistencia y métricas; conserva verificaciones de seguridad antes de cada petición.
- `backend/src/diagnostics/overview.js`: conserva la fecha original de identidad en las consultas históricas.

Pruebas nuevas:

- `backend/test/isapi-cache.test.js`.
- `backend/test/isapi-cache.integration.test.js`.
- `backend/test/isapi-cache-load.test.js`.
- `backend/test/isapi-cache-promotion.test.js`.

Soporte y evidencia local en esta carpeta: `prepare.cjs`, `promote.cjs`, `native-tests.py`, `read-metrics.py`, `windows-live.cjs`, `PATCH.json`, `MANIFEST.json`, recibos JSON, registros de pruebas y capturas. Los paquetes anteriores se conservaron. No se incluyeron las modificaciones locales pendientes de intervalos globales ni la corrección pendiente de búsqueda histórica HDD.

## Pruebas

| Ejecución | Resultado | Evidencia |
| --- | --- | --- |
| Suite completa backend final | 403 aprobadas, 0 fallidas, 35 omitidas por condiciones de integración | `backend-tests-final.log` |
| Suite escritorio | 183 aprobadas, 0 fallidas, 2 omitidas | `desktop-tests.log` |
| PostgreSQL independiente local + integración escritorio | 21 backend y 9 escritorio aprobadas, ninguna omitida | `postgres-tests.log` |
| Linux nativo Node.js 24/PostgreSQL 16 aislados | 61 aprobadas, 0 fallidas y 0 omitidas | `NATIVE.json`, `NATIVE.tap` |
| Integridad de promoción y reversión | 2 aprobadas | `deployment-tests.log` |
| Windows nativo contra Ubuntu HTTPS | Autorización recuperada, lectura correcta, sin peticiones directas a DVR ni escrituras de inventario | `WINDOWS-VALIDATION.json` |

Las ejecuciones se solapan; no deben sumarse como casos distintos. La prueba nativa utilizó red privada y PostgreSQL temporal, posteriormente eliminado. No se utilizaron DVR reales en las pruebas aisladas.

Los casos cubren vencimientos de 1 y 6 horas, reinicio de la instancia lógica y persistencia de caché, cambios de firmware/canales/credenciales, autenticación rechazada, desconexión, respuestas inválidas, HDD defectuoso, señal perdida y doble confirmación: dos lecturas frescas abren una incidencia y dos satisfactorias la resuelven. La prueba de rollback del promotor se ejecutó aislada; no se forzó un rollback real del servicio operativo.

## Medición antes y después

**Unidad: consultas lógicas ISAPI.** No equivale al número de paquetes ni de intercambios HTTP de autenticación Digest. Las cifras de ahorro corresponden al diagnóstico general; no incluyen reloj, grabaciones o TCP/ICMP.

Simulación con 65 DVR, 4/16 canales, concurrencia máxima 2 y 288 ciclos de 5 minutos: **18.720 observaciones**, equivalentes a 24 horas virtuales. Incluye respuestas demoradas simuladas, desconexiones, pérdida de señal y falla HDD. Los estados obtenidos con y sin caché coinciden en todas las observaciones.

| Simulación | Sin caché | Con caché |
| --- | ---: | ---: |
| Consultas lógicas | 93.540 | 39.520 |
| Ahorro | — | **54.020 / 57,8%** |
| Pico de operaciones concurrentes | Máximo 2 | Máximo 2 |

Este ensayo tomó aproximadamente 6,8 segundos locales usando reloj virtual. No representa un día real ni demuestra por sí solo capacidad bajo 65 DVR permanentemente lentos. Los límites y tiempos máximos existentes continúan aplicándose; la caché no elimina una saturación causada por muchos equipos inaccesibles.

Línea base real: hora anterior a las 15:08:32 de Paraguay, diagnóstico general automático: **216 trabajos, 1.080 consultas, media 501 ms, p95 1.307,5 ms**. Reloj: 575 trabajos; grabaciones: 2; TCP: 4. Evidencia: `BASELINE-METRICS.json`.

Primeros ciclos reales con caché cargada, ejecutados por el programador existente:

| Sucursal | Consultas primer ciclo → siguiente | Duración primer ciclo → siguiente | Resultado conservado |
| --- | --- | --- | --- |
| 07 | 5 → 2 | 235 → 143 ms | `warning` |
| 17 | 5 → 2 | 291 → 199 ms | `ok` |
| 35 | 5 → 2 | 248 → 194 ms | `critical`, canal 04 `no_video` |

En los tres se consultaron nuevamente canales y almacenamiento; se omitieron identidad vigente, prueba moderna incompatible y eventos explícitamente incompatibles. **60% menos consultas en estos tres ciclos calientes**, con tiempos mejores en esta pequeña muestra. No se extrapola ese porcentaje a todo el servidor. La pérdida de señal del canal 04 de la sucursal 35 permaneció detectada por una lectura nueva.

Ventana inicial completa hasta las 15:24:36: 30 diagnósticos fríos (141 consultas, media 423 ms, 1 error) y 2 calientes (4 consultas, media 171 ms, sin errores). Reloj: 60 trabajos, media 149 ms, sin errores. No son cohortes homogéneas ni una comparación de CPU antes/después.

Fotografía final a las **15:27:13**, guardada en `FINAL-SNAPSHOT.json`: 37 diagnósticos fríos (181 consultas, media 422 ms, 1 error), 3 calientes (6 consultas, media 179 ms, sin errores), 93 tareas de reloj y 1 TCP. Sin diagnósticos ni relojes vencidos pendientes. El guardián completó satisfactoriamente su ejecución de las 15:26:06 (`ExecMainStatus=0`). Backend habilitado y activo, mismo PID y cero reinicios inesperados; memoria 47,2 MiB y 11 tareas.

El error observado fue un timeout al consultar identidad de la sucursal 30, clasificado `no_connection`; no se sustituyó por salud guardada. Su reloj ya estaba `No verificable` a las 15:14, antes del despliegue. No se modificó ese DVR ni se añadieron reintentos manuales.

## Estado operativo verificado

- Backend `active/running`, habilitado, `NRestarts=0` tras la promoción.
- Guardián y temporizador de respaldos activos; HTTPS verificado con validación de certificado.
- 48 DVR: 45 conservan diagnóstico general a 900 segundos y 3 a 300 segundos. Los tres existentes de 5 minutos son 07, 17 y 35.
- Reloj mantiene 300 segundos. Grabaciones habilitadas solamente en 08 y 65, conservando 3.600 segundos. La computadora TCP mantiene 900 segundos.
- Control global ya activo: se conservó habilitación y revisión, sin activar más equipos.
- Muestra de cola a las 15:24:36: 1 lease, 0 diagnósticos vencidos y 0 relojes vencidos.
- Muestra de recursos: 46,3 MiB de memoria, 11 tareas; consumo CPU acumulado del proceso 4,22 segundos. Sin medición homogénea de CPU previa, no se atribuye un porcentaje de ahorro CPU.
- Límites conservados: CPU 25%, memoria 512 MiB, 128 tareas; políticas I/O, nftables, secretos y guardián verificadas sin cambios por el promotor.
- Slice padre conservado: CPU 50%, memoria 768 MiB, 192 tareas; I/O sobre `/dev/block/8:0`: lectura 20 MB/s y 500 IOPS, escritura 10 MB/s y 250 IOPS. Son las políticas existentes; esta etapa no ejecutó pruebas de disco sobre producción ni cambió esos límites.
- Los hashes de los tres archivos instalados coinciden con el recibo de pruebas nativas (`AFTER-METRICS.json`).

Windows utilizó el ejecutable operativo `LaPlataITMonitor-alerts-autoload-r2.exe`, sin reconstruirlo ni cambiar el acceso directo. Se comprobaron sucursales 08 y 65, concordancia cámara por cámara con la API y lectura independiente de señal/grabación. En la sucursal 17, la identidad reutilizada mostró **13/11/2026 15:19:21**, su fecha original, y no la de la nueva comprobación de las 15:24. Sin errores JavaScript, sin escrituras de inventario y sin consultas directas a DVR desde Windows.

## Respaldo y reversión

Antes de detener el backend se generó y verificó el respaldo cifrado:

```text
/var/backups/la-plata-it-monitor-pilot/20261113T181812954Z-1f39475f.dump.cms
SHA-256 eeb86e5b208b1f95cb501999153b9ae1fa5ed46ad6bccf6fd84341f7ae6296eb
```

Se comprobó su checksum; no se restauró este respaldo nuevo sobre producción. La release anterior y las atestaciones permanecen conservadas. La validación nativa usa PostgreSQL independiente y no restaura secretos reales.

Para revertir exclusivamente esta optimización, el operador autorizado puede ejecutar por SSH:

```bash
sudo /usr/bin/node - <<'JS'
require('/var/lib/la-plata-it-monitor-pilot/isapi-cache-validation/promote.cjs')
  .rollback('ROLLBACK_ISAPI_CACHE_OPTIMIZATION')
  .then(result => console.log(JSON.stringify(result)))
  .catch(error => { console.error(error.message); process.exitCode = 1; });
JS
```

El rollback verifica integridad, protecciones y baseline; pausa solamente el monitor, publica los archivos anteriores y comprueba HTTPS, salud e intervalos al reiniciarlo. Conserva el lector corregido de fechas de identidad para interpretar correctamente los históricos creados durante esta versión. No restaura la base sobre datos nuevos, no borra caché/historial y no altera migraciones. Si existieran cambios posteriores incompatibles, se bloquea para revisión en lugar de forzar la reversión.

## Repetición y seguimiento

En PowerShell, desde `C:\Proyectos\la-plata-it-monitor`:

```powershell
npm test
npm run desktop:test
node --test backend/test/isapi-cache.test.js backend/test/isapi-cache-load.test.js backend/test/isapi-cache-promotion.test.js
node deployment/linux/isapi-cache-review/windows-live.cjs
```

`windows-live.cjs` usa el cliente operativo y solo consulta datos guardados; requiere la autorización Windows vigente. La prueba de PostgreSQL precisa la base aislada y la configuración de pruebas existentes; no se debe apuntar a la base operativa. `native-tests.py` es el arnés del entorno aislado documentado en `prepare.cjs`, no una instrucción para ejecutarlo libremente sobre el servicio.

Para una nueva fotografía de carga, un operador puede ejecutar por SSH el contenido de `read-metrics.py` mediante `sudo python3` (solo lecturas SQL y systemd). La salida `METRICS=` es JSON comprimido/base64 sin secretos. No modifica el programador ni fuerza consultas ISAPI.

Queda recomendado observar una hora completa y la renovación de 6 horas mediante las métricas existentes. La medición real inicial solo cubre los primeros minutos; los vencimientos completos y los fallos se probaron con reloj virtual. No se cambiaron intervalos, políticas de alertas, historial, reglas de red, configuraciones de DVR ni autorizaciones de dispositivos. No se realizó push.

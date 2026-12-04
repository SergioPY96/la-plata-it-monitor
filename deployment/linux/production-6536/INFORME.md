# Etapa 6.5.36 — Grabaciones ISAPI del DVR 03

Fecha: 09/11/2026, horario de Paraguay (UTC−3).

## Resultado

Corregida y validada la consulta de grabaciones del DVR de sucursal 03 (`172.168.103.8`, DS-7104HGHI-F1, firmware V3.4.1). La aplicación encontró y confirmó segmentos en las cuatro pistas principales, sin modificar la configuración del DVR ni descargar video.

Validación real: comprobación **5929**, período del **09/11/2026 16:07:37 al 16:22:37**, cuatro búsquedas lógicas POST, una por canal, sin alternativas de XML ni fallos de autenticación.

| Canal | Pista | Resultado | Fin del último segmento encontrado, hora Paraguay |
|---|---|---|---|
| 01 | 101 | Grabación confirmada en el período | 09/11/2026 16:22:25 |
| 02 | 201 | Grabación confirmada en el período | 09/11/2026 16:21:32 |
| 03 | 301 | Grabación confirmada en el período | 09/11/2026 16:08:36 |
| 04 | 401 | Grabación confirmada en el período | 09/11/2026 16:21:43 |

Encontrar segmentos confirma metadatos de grabaciones en ese período; no certifica calidad de imagen ni grabación continua. La configuración informada es grabación por movimiento.

Evidencias: `evidence/LIVE-VALIDATION.json`, `evidence/dvr03-recordings.png` y `evidence/native-results.json`.

## Causa comprobada

El DVR informa su reloj con desplazamiento `-03:00` y zona `CST+3:00:00`. Su implementación de búsqueda utiliza horas locales en los campos de búsqueda y devuelve segmentos con horas locales, aunque agrega sufijo `Z`. Interpretar ese sufijo como UTC en este firmware desplaza tres horas la ventana consultada.

Comparación controlada del mismo intervalo de 15 minutos, pista 101:

- Período real: 15:57:52–16:12:52 de Paraguay.
- XML con horas UTC 18:57:52Z–19:12:52Z: HTTP 200, `NO MATCHES`, cero segmentos.
- XML con horas locales 15:57:52Z–16:12:52Z: HTTP 200, `OK`, 16 segmentos válidos.
- Al normalizar la respuesta local con UTC−3, el último segmento terminó a las 16:11:56 de Paraguay, dentro del intervalo correcto.

La comparación más amplia de 24 horas encontró segmentos con ambas interpretaciones; por sí sola no permitía decidir qué perfil correspondía. La comparación estrecha y el reloj del dispositivo permitieron identificar el desfase.

Se guardó el perfil de compatibilidad **`dvr_local` exclusivamente para el dispositivo 11 / sucursal 03**, con referencia de la validación. El perfil `protocol` permanece para los demás equipos. No se realiza una segunda búsqueda horaria automáticamente cuando un DVR devuelve cero segmentos: hacerlo podría atribuir al período actual grabaciones de otro momento.

Evidencias: `PROBE-15m.json`, `PROBE.json`, `PROFILE.json` y `PROFILE-SCOPE.json`, dentro de `evidence/`.

## XML y compatibilidad

El error manual `Invalid XML Content` no se reprodujo con el XML generado por la aplicación: el DVR aceptó el contenedor `trackList`, las pistas 101/201/301/401 y las búsquedas de validación. El historial anterior también contenía respuestas HTTP 200 `NO MATCHES`, no rechazos XML. Sin el cuerpo de las consultas manuales fallidas no se puede atribuir su error a un campo concreto.

Se revisaron y cubrieron con pruebas:

- XML UTF-8 con `CMSearchDescription`, UUID, `trackList` o `trackIDList`, `timeSpanList/timeSpan`, fechas ISO, `maxResults`, posición y descriptor de grabación.
- Las dos grafías de firmware: `searchResultPosition` y `searchResultPostion`.
- Una alternativa adicional, acotada, con versión 2.0 y namespace `http://www.isapi.org/ver20/XMLSchema`, comprobada con simulación. El DVR 03 real no la necesitó.
- Rechazo de identificadores ajenos al flujo principal XX01 y de perfiles horarios locales sin un offset válido.
- Respeto del identificador de búsqueda, la pista, el tipo de contenido, los contadores, la paginación y el intervalo de cada segmento.

Las alternativas solo se consideran ante errores compatibles con formato/esquema, en la primera página y dentro de los límites de consulta existentes. Una respuesta con pista incorrecta, fechas inválidas u otra incoherencia semántica no se transforma en una búsqueda vacía ni provoca cambios arbitrarios de XML. `NO MATCHES` válido no dispara alternativas.

Se entrega `dvr03-search-example.xml`: ejemplo aceptable para este perfil con un **intervalo histórico fijo**, sin credenciales. Debe actualizarse el intervalo antes de usarlo para otra fecha; sus horas son locales por la particularidad del firmware 03.

El fabricante distingue las consultas inválidas de las búsquedas válidas sin coincidencias en su [guía oficial de búsqueda ISAPI](https://www.hikvisioneurope.com/eu/portal/portal/Technology%20Partner%20Program/03-How%20to/How%20to%20search%20and%20download%20the%20video%20file%20from%20NVR%20via%20ISAPI.pdf).

## Estados y protección contra falsas alarmas

1. **Grabaciones encontradas:** segmentos válidos del track y período solicitado. La comprobación completa puede confirmar la última grabación del período; una búsqueda parcial conserva la evidencia sin afirmar que revisó todo.
2. **Sin segmentos en el período (modo movimiento):** respuesta válida y completa sin coincidencias. Es un resultado informativo; no se genera una falla de grabación continua.
3. **Verificación fallida:** rechazo XML, error de autenticación, comunicación o respuesta inválida. Se muestra el motivo y no se contabiliza como ausencia de segmentos.
4. **Sin verificar / parcial:** consulta sin finalizar o cobertura insuficiente. No confirma ausencia.

Los errores de formato devueltos mediante `ResponseStatus` conservan ahora la razón técnica `request_format_rejected`, incluso cuando el HTTP es 200. Windows explica expresamente que un XML rechazado significa verificación fallida y no ausencia de grabaciones. El reporte técnico incorpora la alternativa de namespace utilizada, sin exponer respuestas arbitrarias ni secretos.

## Autenticación y operaciones realizadas

Se utilizaron las credenciales ya guardadas en el monitor, sin mostrarlas, trasladarlas a Windows ni cambiarlas. Se mantuvo la corrección Digest de 6.5.35. Cada consulta permite un desafío inicial y una única solicitud autenticada. Un rechazo de autenticación detiene la verificación, sin alternar contraseñas, degradar el método o continuar con los canales restantes.

La investigación directa realizó dos consultas del reloj y cuatro búsquedas de metadatos, repartidas en las comparaciones de 24 horas y 15 minutos. Después del despliegue se ejecutó una sola verificación manual completa mediante la API: una consulta de reloj y cuatro búsquedas. No hubo errores de autenticación en estas operaciones. La revisión visual posterior leyó el historial guardado y no volvió a consultar al DVR.

No se enviaron PUT, DELETE ni operaciones de configuración al dispositivo. El POST utilizado es exclusivamente de búsqueda. Se conservaron permisos de red, destinos autorizados, certificados, plazos, tamaños máximos y límites de recursos.

Las grabaciones automáticas del DVR 03 estaban deshabilitadas y permanecen deshabilitadas. Su monitoreo general conserva su estado; el cambio no habilita ni deshabilita sucursales, dispositivos u otros trabajos automáticos.

## Pruebas

| Entorno | Resultado | Evidencia |
|---|---|---|
| Backend completo, PostgreSQL temporal independiente | 514 aprobadas, 0 fallidas, 0 omitidas | `evidence/regression-tests.log` |
| Windows completo, incluyendo navegador real y base independiente | 166 aprobadas, 0 fallidas, 0 omitidas | mismo registro, bloque Windows |
| Pruebas específicas de grabaciones y presentación | 48 aprobadas | `evidence/focused-tests.log` |
| Ubuntu nativo, red privada y sin acceso a secretos del host | 36 aprobadas | `evidence/NATIVE.json`, `native-tests.tap` |
| Ejecutable Windows con HTTPS real | 6 comprobaciones aprobadas, sin errores JavaScript ni nuevos diagnósticos | `evidence/native-results.json`, `native-windows.log` |
| DVR 03 real | Cuatro pistas con grabaciones confirmadas | `evidence/LIVE-VALIDATION.json` |

Se cubrieron XML rechazado por HTTP 200/400, alternativas de esquema, namespace, fechas y medianoche, reloj UTC−3, perfil local-Z, conservación del perfil UTC de otros equipos, tracks incorrectos, paginación, movimiento sin segmentos y detención por autenticación. Las tres diferencias iniciales de pruebas fueron expectativas del texto anterior «Sin verificar»; se actualizaron para el nuevo estado explícito «Verificación fallida». La regresión final pasó completa.

## Despliegue y continuidad

Release Ubuntu: `20261109T192150Z-c0c75cbc`. Paquete SHA-256: `8bbc485381a878f8803b77b09fd9fcd447bdacfc24ebaaf782da3be4e7af779a`.

Se verificaron los 883 archivos del paquete y las 16 migraciones existentes, sin cambios de esquema. Se completó el respaldo cifrado antes del despliegue. La verificación final confirmó backend listo, programador activo, TLS válido, guardián correcto y servicios de red, backend, vigilancia y respaldo activos y habilitados. Se preservaron las protecciones de arranque, límites de recursos, configuraciones ajenas y respaldos anteriores.

La comparación del perfil confirmó que las demás configuraciones permanecen iguales. No se forzaron diagnósticos de otras sucursales para esta validación; la compatibilidad se comprobó mediante la regresión y se conservaron los trabajos programados. Evidencias: `FINAL.json`, `MONITORING-CONTINUITY.json`, `PROFILE-SCOPE.json` y `BACKUP-COMPLETION.json`.

Aplicación: `artifacts/LaPlataITMonitor-6536.exe`, SHA-256 `439f71752e772ef7763651e12d52e9287197beb958799076cd0739fbe08951ad`. Tauri con recursos incorporados y política de producción, compilada con perfil debug. Acceso directo actualizado y ventana abierta, PID 6324.

La release anterior y su configuración de autorización quedaron disponibles para reversión controlada con `server.py rollback`. La reversión de código conserva los datos e historiales; el perfil horario vive en PostgreSQL y es compatible con la versión anterior.
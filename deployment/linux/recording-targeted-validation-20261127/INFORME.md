# Validación puntual de grabaciones — 08, 09 y 65

## Resultado y presupuesto

Se ejecutaron desde Ubuntu **exactamente las ocho consultas lógicas autorizadas**, con **16 intercambios HTTP Digest**, entre **27/11/2026 17:29:47 y 17:30:06, Paraguay**. Plazo total de consultas: 19,118 s. No hubo reintentos adicionales, paginación, barridos, descarga de video ni consultas a otros canales.

**Autorización consumida: no volver a ejecutar el payload.** Cualquier consulta adicional a DVR requiere otra autorización. Se conservó el perfil del monitor y las incidencias; no se crearon checks ni se aplicaron correcciones horarias.

| Sucursal | Resultado | Conclusión |
|---|---|---|
| **08** | Reloj respondió; búsqueda del canal 01 venció a **4034 ms**. TCP autenticado conectó a **4,289 ms**, petición escrita a **4,335 ms**, sin cabeceras ni cuerpo de respuesta. | **Espera de respuesta después de conectar**, no timeout de conexión TCP ni transferencia de cuerpo ya iniciada. No demuestra por sí sola que el procesamiento interno del DVR sea la causa. Grabación permanece no verificable en esta prueba. |
| **09** | Búsqueda con fechas UTC: cero coincidencias, **74,642 ms**. Misma ventana lógica con interpretación local: **un segmento**, **268,574 ms**, que abarca la referencia iVMS de **17:23**. | La diferencia de **tres horas está en la interpretación de las fechas ISAPI**, no en el reloj del DVR. La interpretación local está respaldada para esta consulta/canal/firmware. No se cambió el perfil del monitor. |
| **65** | Modelo **DS-7104HGHI-M1/T**, firmware leído **V4.83.600, build 241230**. Un segmento válido del canal 01 en **439,450 ms**. | Control satisfactorio para el formato y canal consultados; no prueba la salud o compatibilidad de todos los equipos. |

## Verificaciones previas y protección de la ejecución

- SSH autenticado con validación estricta de la clave de host ya aprobada. No se crearon claves SSH ni se cambió su configuración. Las contraseñas se introdujeron en prompts sin eco, sin archivos del proyecto.
- Release activo: **20261126T210558Z-ba71ac20**, **6.5.42-monitoring-phase1.1**. Backend activo, PID **2350118**. Guardián válido, sin razones ni advertencias.
- Se revalidaron los DVR **ID6/08 → 172.168.108.8:80**, **ID15/09 → 172.168.109.8:80**, **ID1/65 → 172.168.165.8:80**. Tipo, sucursal, modelo registrado, estado activo y permisos concordaban. Para 08/09 los modelos y firmware se verificaron contra los registros y autorizaciones existentes; no se añadió un deviceInfo fuera del presupuesto. 65 sí recibió la lectura de identidad prevista.
- Se verificaron los permisos aplicados de destino, sus revisiones, ruta autorizada, aprobación de VPN y la tabla nftables mediante los módulos existentes. HTTP se utilizó exclusivamente dentro de esa VPN aprobada, con Digest. No se comprobó independientemente el cifrado de gateways ni se modificaron sus reglas.
- Las credenciales AES se validaron y recuperaron únicamente en memoria del proceso protegido en Ubuntu. No se exportaron usuario/contraseña, clave AES, token, Authorization, desafío, serial, playbackURI ni cuerpos XML completos.
- No se instaló un servicio o archivo remoto. El proceso efímero fue colocado **temporalmente en el cgroup existente del backend**, sin cambiar sus cuotas ni la unidad, y descendió a UID/GID **999**. Compartió CPU/RAM/I/O/pids ya limitados, nftables por UID y validación de atestación. Límite adicional de CPU 15 s y heap antiguo Node 64 MiB; terminó con código 0. El movimiento afectó solo al PID nuevo, no al backend.
- Se utilizaron las exclusiones de sesión por DVR y uno de los dos cupos existentes, liberados al terminar. No se escribieron filas o agendas. La conexión SQL usó **default_transaction_read_only=on**, statement_timeout 5 s y lock_timeout 500 ms; el ejecutor además rechazaba cualquier sentencia que no fuera SELECT.
- No se invocaron servicios de diagnóstico que guardan datos: ni `/api/devices/:id/recordings`, ni `/diagnostics`, ni `createDiagnosticService.runRecordings`. Los módulos de autorización, credenciales y transporte se reutilizaron con consultas de lectura.

El monitoreo normal siguió funcionando y pudo producir sus propios checks durante la ventana. Por eso no se pretende probar ausencia de escrituras mediante un conteo global antes/después de una base activa; la prueba del ensayo es el código revisado, la sesión READ ONLY y el rechazo de DML. Los locks temporales ocuparon recursos compartidos brevemente; no se cambiaron sus intervalos ni se detuvieron trabajos existentes.

## Detalle de las ocho consultas

| ID | DVR | Consulta | Duración lógica ms | Resultado |
|---|---|---|---:|---|
| 08-T | 08 | GET /ISAPI/System/time | 99,512 | Reloj 17:29:47−03:00; diferencia −1 s |
| 08-S | 08 | POST /ISAPI/ContentMgmt/search, canal 01 | 4034,028 | Timeout esperando cabeceras autenticadas |
| 09-T | 09 | GET /ISAPI/System/time | 49,828 | Reloj 17:29:55−03:00; diferencia −1 s |
| 09-P | 09 | POST búsqueda, interpretación protocol | 74,642 | Respuesta válida, cero coincidencias |
| 09-L | 09 | POST búsqueda, interpretación dvr_local | 268,574 | Un segmento, sin MORE ni errores de parser |
| 65-I | 65 | GET /ISAPI/System/deviceInfo | 36,633 | Modelo y firmware compatibles con la identidad esperada |
| 65-T | 65 | GET /ISAPI/System/time | 37,815 | Reloj 17:30:03−03:00; diferencia −1 s |
| 65-S | 65 | POST búsqueda, canal 01 | 439,450 | Un segmento, sin MORE ni errores de parser |

Cada consulta incluyó un desafío Digest 401 y una segunda solicitud autenticada. El 401 inicial no se clasificó como credenciales rechazadas. Pausas entre consultas ≥2 s, una consulta a la vez, maxResults 40, posición 0, sin alternativas XML ni otras páginas. Los 16 intercambios quedaron registrados; el presupuesto terminó agotado.

## 08: qué demuestra ahora el timeout

Ventana de búsqueda: **17:14:47–17:29:47 Paraguay**, canal 01. Desafío inicial: TCP 5,448 ms y cabeceras 401 a 11,777 ms. Segunda petición autenticada: TCP 4,289 ms, escritura terminada a 4,335 ms, sin cabeceras hasta el vencimiento del intercambio.

Esto descarta, **en esta muestra**, no completar el handshake TCP y quedarse transfiriendo un cuerpo que ya hubiese comenzado. El vencimiento ocurre esperando la primera respuesta autenticada. No se alcanzaron páginas posteriores ni el plazo de 45 segundos. La observación reproduce la fase sugerida por las once trazas anteriores, ahora con connect registrado.

No prueba el tiempo de procesamiento de la aplicación del DVR: una conexión TCP establecida y una escritura local completa no demuestran cuándo el servidor recibió/procesó la petición ni cuándo la respuesta cruzó el enlace. Hace falta contraste con Infraestructura y actividad/carga del equipo para atribuir la causa última. No se afirma HDD averiado, pérdida de grabaciones o fallo de credenciales.

Recomendación: conservar No verificable, no aumentar reintentos ni el timeout global por esta única muestra. Si se autoriza otra etapa, observar fases en comprobaciones ya programadas y correlacionar con el enlace/carga; cualquier consulta puntual nueva necesitará nueva aprobación.

## 09: correlación con iVMS y perfil horario

El usuario identificó **27/11/2026 17:23, canal 01**, como referencia de grabación en iVMS. La consulta de hora real dio 17:29:55−03:00 = **20:29:55Z**, a un segundo del servidor. No hay un reloj tres horas atrasado.

Ambas búsquedas usaron la misma ventana lógica: **20:08:00Z–20:29:55Z**, equivalente a **17:08:00–17:29:55 Paraguay**.

| Hipótesis | Fechas enviadas en XML | Resultado |
|---|---|---|
| protocol | 20:08:00Z → 20:29:55Z | NO MATCHES |
| dvr_local | 17:08:00Z → 17:29:55Z | Un segmento con start=17:08:00Z y end=17:29:55Z |

En la segunda interpretación, esos campos se normalizan a **20:08:00Z–20:29:55Z**, es decir **17:08:00–17:29:55 de Paraguay**, cubriendo todo el minuto **17:23** informado en iVMS. La diferencia de serialización es exactamente **10800 segundos**. El resultado respalda usar el perfil local **para este DVR/firmware y consulta**, y explica que el modo protocol no encontrara segmentos recientes en la búsqueda de 15 minutos anterior.

Es correlación temporal con referencia del operador al minuto, no una comparación de imágenes ni una auditoría de continuidad de todos los canales. El DVR puede devolver segmentos recortados a la ventana solicitada; estos límites no se presentan como inicio/fin físico completo del archivo. No se reprodujo ni descargó video.

**No se cambió time_basis, time_basis_reference, la política de grabación, el reloj del DVR ni el estado de incidencia alguno.** La aplicación puede seguir mostrando No verificable hasta una futura configuración autorizada del monitor y nuevas comprobaciones normales. No se trasladó este perfil a otros equipos.

Nota de interpretación de la evidencia: el capturador puntual usa `search.latestVerified` para indicar que terminó la página sin MORE/errores; no es el campo operativo del monitor. En 09-P, state=not_found y matches=0 siguen siendo una búsqueda vacía, **nunca grabación confirmada ni falla confirmada**. El análisis usa state, segmentos y la referencia temporal, sin convertir ese indicador técnico en evidencia de grabación.

## 65: referencia y compatibilidad

DeviceInfo confirmó **DS-7104HGHI-M1/T, V4.83.600, build 241230**. La búsqueda del canal 01, ventana **17:15:03–17:30:03 Paraguay**, devolvió un segmento normalizado **10:32:08–17:30:03 Paraguay**, con coincidencia de track, XML interpretable y sin MORE. Acredita existencia de una grabación que intersecta la ventana; no demuestra cobertura íntegra de todo el día ni reproducción libre de errores.

La petición autenticada conectó a 5,104 ms, recibió cabeceras a 424,051 ms y completó el cuerpo a 424,164 ms. El intercambio lógico completo, incluyendo Digest, tardó 439,450 ms. Sirve de control satisfactorio de este procedimiento, sin atribuir diferencias de hardware al rendimiento del monitor.

## Compatibilidad y siguiente ampliación

- 08 soporta la consulta de reloj y autenticación; la consulta de segmentos no fue verificable en esta muestra. El timeout no demuestra función no compatible.
- 09 respondió correctamente al formato de búsqueda y al perfil local del canal 01. Esto no acredita todos los tipos de grabación ni los otros canales.
- 65 respondió a DeviceInfo, reloj y búsqueda del canal 01 con perfil local aprobado.
- **No se consultaron profile, tracks ni capabilities de programación.** Esas rutas no estaban dentro de las ocho lecturas; su compatibilidad continúa pendiente por modelo/firmware.

Propuesta, sin aplicarla: primero completar el diagnóstico de respuesta del 08; preparar la configuración del perfil horario **del monitor** para 09 usando esta evidencia y autorización separada; mantener 65 como control. Después, lectura de programación y clasificación en sombra, con presupuesto propio y aceptación de 24–48 h. Ampliación en lotes pequeños, sin activar los 63 de una vez ni generar fallas por ausencia de movimiento/eventos. Mantener doble confirmación e historial en cualquier fase posterior.

## Estado final y evidencia

Backend sigue con **PID 2350118, active/running, NRestarts=0**. Guardián ok, sin razones ni advertencias; timer y unidad de red activos. PostgreSQL, Nginx y SSH activos. El proceso de auditoría ya terminó y los locks de sesión se liberaron. Se cerró la conexión SSH de trabajo.

Windows r5 y las 53 fuentes del manifiesto se verificaron sin cambios. No hubo despliegue, migraciones, nuevas incidencias, cambio de intervalos, configuración de DVR ni eliminación de datos.

Archivos: [PREFLIGHT.json](PREFLIGHT.json), [RESULTADO.json](RESULTADO.json), [POSTCHECK.json](POSTCHECK.json), [VALIDACION.json](VALIDACION.json), [AUTORIZACION-CONSUMIDA.json](AUTORIZACION-CONSUMIDA.json). Las trazas son metadatos saneados, sin secretos ni URL de reproducción. Los scripts y el payload exacto se conservan solo para trazabilidad; **no reutilizarlos para nuevas consultas sin autorización**.

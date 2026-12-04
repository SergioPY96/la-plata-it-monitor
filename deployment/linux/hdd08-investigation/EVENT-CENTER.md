# DVR 08 — contraste con Event Center de iVMS

Investigación de solo lectura, 11/11/2026. **No se recuperó el evento HDD específico mediante ISAPI. Mantener «No verificable».** No se desplegó ninguna versión ni se modificaron DVR, aplicación instalada, credenciales, configuración de servicios o base de datos.

## Referencia aportada por el usuario

- Equipo: Encoding Device:08, DVR `172.168.108.8`.
- Aviso: `HDD Read And Write Error Start`.
- Fecha y hora: 10/11/2026 13:20:17.
- Origen: **Event Center de iVMS-4200**, no Remote Configuration → Log Search.

Se interpretó la hora aportada como Paraguay, conforme al contexto de operación: `2026-11-10T13:20:17-03:00`, equivalente a `2026-11-10T16:20:17Z`. El reloj actual del DVR respondió con offset -03:00. Esto no demuestra que la hora de recepción de iVMS sea idéntica al timestamp del dispositivo en el momento anterior; no se corrigieron timestamps por suposición.

## Consultas reales efectuadas desde Ubuntu

Se accedió por SSH y se ejecutaron sondas efímeras en memoria como `laplata-monitor`, usando exclusivamente el destino ya registrado y autorizado, sus credenciales cifradas existentes y la VPN aprobada. Se mantuvieron las validaciones SQL de destino, ruta y transporte, y se comprobó el recibo protegido del guardián. El proceso externo de investigación no pertenece al cgroup del servicio ni se presenta como una autoatestación de ese servicio.

La consulta histórica utilizó las fuentes candidatas del transporte y parser probadas en la etapa anterior, cargadas solamente en memoria. PostgreSQL se abrió con `BEGIN READ ONLY`; se tomó el bloqueo consultivo del dispositivo y se cerró con ROLLBACK. No se ejecutaron endpoints de diagnóstico que guardan checks.

| Intervalo de Paraguay, 10/11/2026 | Consulta | Resultado |
|---|---|---|
| 13:18:17–13:22:17 | Todos los logs, `metaId=log.std-cgi.com` | HTTP 200 autenticado; MORE, 64 filas; parcial |
| 13:18:17–13:22:17 | Excepciones, `metaId=log.std-cgi.com/Exception` | HTTP 200 autenticado; NO MATCHES |
| **13:19:17–13:21:17** | **Todos los logs** | **HTTP 200 autenticado; OK, 36 declarados y recibidos; completo** |
| 13:19:17–13:21:17 | Excepciones | HTTP 200 autenticado; NO MATCHES |

La ventana más corta permitió completar la consulta sin recorrer páginas indefinidamente. Las 36 filas contienen movimiento, inicio/parada de grabación y acceso remoto. No contienen un identificador ni texto HDD interpretable. El parser aceptó sus descriptores y fechas sin filas desconocidas. Por ejemplo, en torno al instante referido aparecen movimiento a las 16:20:16Z y 16:20:22Z, pero no el aviso HDD aportado.

**Conclusión limitada:** no se encontró esa alarma en los logs ISAPI devueltos para el intervalo. No se deduce que nunca ocurriera ni que el historial ISAPI contenga todas las alarmas recibidas por iVMS. La búsqueda general anterior de cuatro minutos sigue siendo parcial, aunque la de dos minutos sí terminó completa.

## Eventos en vivo: comprobación independiente

Se consultó de lectura `GET /ISAPI/Event/notification/alertStream` mediante curl con Digest, credenciales por stdin en memoria, sin archivo de configuración ni argumentos con contraseñas. Se verificó el destino autorizado antes de iniciar la solicitud. No se habilitó seguimiento de redirecciones, proxy, reintentos automáticos ni TLS inseguro. Límite de 15 segundos y 256 KiB; no se dejó una conexión o suscripción persistente.

El primer ensayo de curl terminó con código 47 y no se usó para juzgar la compatibilidad del DVR. Se ajustó exclusivamente el arnés para permitir la negociación Digest sin habilitar seguimiento de redirecciones. El ensayo posterior observó el desafío inicial HTTP 401 y terminó con **curl 52, respuesta vacía**, sin HTTP 200 posterior ni XML de eventos. Ese código significa que el servidor no entregó una respuesta válida, según la [documentación oficial de curl](https://curl.se/docs/manpage.html). Es consistente con el cierre de conexión observado anteriormente con Node.js.

No se observó un rechazo final de credenciales; otras consultas al mismo equipo sí se autenticaron. No se atribuye el cierre a una causa exacta ni se declara incompatible definitivamente el endpoint: puede requerir una investigación de compatibilidad del modelo/firmware o del trayecto. **La recepción en vivo permanece sin verificar.** Incluso un flujo que funcionase hoy no reconstruiría por sí solo una alarma de ayer.

## Vía SDK: evidencia documental y alcance

Hikvision documenta una vía de alarmas del SDK: [`NET_DVR_ALARMINFO_V30`](https://open.hikvision.com/hardware/structures/NET_DVR_ALARMINFO_V30.html) incluye el tipo **5 — error de lectura/escritura del HDD**, con `byDiskNumber` para identificar el disco afectado. La documentación de [`NET_DVR_SetDVRMessageCallBack_V31`](https://open.hikvision.com/hardware/definitions/NET_DVR_SetDVRMessageCallBack_V31.html) identifica `COMM_ALARM_V30` como una notificación del SDK.

Esto demuestra que el fabricante contempla una vía de alarmas distinta de una búsqueda histórica ISAPI. **Es una hipótesis técnica para el aviso recibido por iVMS, no una prueba del protocolo utilizado por esa notificación particular.** No se capturó el payload original de iVMS, no se instaló HCNetSDK ni se abrió o consultó otro puerto para intentar reproducirla.

El hecho de que las capacidades del DVR indiquen `isSupportHDError=true` y que exista un trigger `diskerror` confirma que reconoce esa clase de alarma, pero no garantiza que el firmware la exporte por el endpoint ISAPI probado ni que la persista en su historial.

## Interpretación que debe conservar el producto

- Una consulta de logs completa sin coincidencias significa **«Sin eventos encontrados en los logs consultados»**, limitada a su intervalo y categoría.
- No debe transformarse en **«No hubo alarmas de lectura/escritura»** ni cerrar una incidencia originada en un aviso de Event Center.
- La cobertura del evento exacto y su recepción en vivo continúan **«No verificable»**. Un HDD que informe `ok` no demuestra recuperación de ese aviso intermitente.
- El estado interno `verified` del parser acredita la estructura/completitud de la búsqueda, no cobertura de todas las alarmas del SDK. Antes de un despliegue futuro, la presentación debe respetar esa diferencia; no usar únicamente un historial vacío para afirmar que este modelo tiene vigilancia completa de alarmas HDD.

No se modificó el código de aplicación en esta etapa para cambiar estados o registrar una incidencia sin evidencia. La corrección de consulta continúa local y sin instalar.

## Evidencias, pruebas y estado final

- `event-center-initial.json`: búsquedas iniciales y primer ensayo curl; no se utiliza su código 47 como diagnóstico del endpoint.
- `event-center-window.json`: consulta completa de 36 filas del intervalo referido.
- `event-center-live.json`: ensayo independiente del flujo, código 52 y cero eventos.
- `validate-event-center.cjs`, `validate-event-window.cjs`, `validate-event-stream-only.cjs`: sondas locales ejecutadas en memoria, sin secretos incrustados.
- `event-center-evidence.test.cjs`: **3 pruebas aprobadas**, 0 fallidas, de conversión horaria, parser sobre las 36 filas reales y conservación de «No verificable» ante el fallo del flujo. Registro: `event-center-evidence-tests.log`.

No se repitieron las suites completas ni se recompiló el cliente: no hubo cambios nuevos en código de ejecución de la aplicación; los resultados generales de la etapa anterior siguen documentados en `VALIDACION-FINAL.md`.

Al finalizar, backend y temporizador del guardián estaban activos. Se cerró la conexión PostgreSQL, se invalidó sudo y se cerró SSH. No se descargaron grabaciones, ejecutaron pruebas SMART, provocaron fallas, guardaron credenciales ni modificaron herramientas instaladas. El monitoreo existente siguió funcionando.

## Próximo paso recomendado

Conservar el aviso de iVMS como evidencia externa de un error reportado y mantener pendiente la verificación automatizada equivalente. Solicitar al fabricante/integrador la compatibilidad de `alertStream` y la correspondencia ISAPI de la alarma para **DS-7108HGHI-K1 V4.30.204 build 240221**. Si solo está disponible mediante SDK, evaluar esa integración en otra etapa con autorización de destino/puerto, transporte seguro y pruebas aisladas, sin cambiar la configuración del DVR.

**Resultado final:** consulta histórica funcional, pero el aviso real no fue recuperado; flujo ISAPI en vivo sin validar. No declarar detectado ni resuelto el evento específico. Sin despliegue.

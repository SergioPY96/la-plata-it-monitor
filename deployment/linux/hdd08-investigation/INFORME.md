# DVR 08: investigación de eventos HDD — 11/11/2026

## Conclusión

El DVR permite consultar logs históricos por ISAPI. Se identificó una petición compatible y una respuesta real que la implementación 6.5.42 necesita adaptar. **No se confirmó todavía que el evento específico `HDD Read And Write Error Start` esté expuesto con un identificador determinado por este firmware.** No se debe declarar ausencia de fallas ni recuperación a partir de estos resultados.

No se actualizaron Ubuntu, Windows, herramientas de despliegue ni base de datos. No se ejecutó el endpoint de diagnóstico de la aplicación, porque guarda comprobaciones. Se utilizaron consultas independientes, de lectura y con resultados únicamente en memoria; se guardó documentación anonimizada en el proyecto local.

## Equipo y estado actual

Identificación directa mediante `GET /ISAPI/System/deviceInfo`: Hikvision **DS-7108HGHI-K1**, firmware **V4.30.204**, **build 240221**. Destino exclusivo: sucursal 08, `172.168.108.8`, ya registrado y autorizado.

`GET /ISAPI/ContentMgmt/Storage/hdd` respondió HTTP 200: un HDD SATA, `status=ok`, `property=RW`, `capacity=953869`, `freeSpace=0` en las unidades originales de la respuesta. Estos valores describen el estado informado actualmente; no descartan errores intermitentes. `freeSpace=0` no se trató como daño físico.

Reloj observado: `2026-11-11T15:05:29-03:00`, `timeZone=CST+3:00:00`. Las búsquedas de esta investigación utilizaron intervalos UTC explícitos. No se aplicaron correcciones de timestamps por suposición.

## Causas verificadas de «No verificable»

1. **Método no propagado por el perfil instalado.** `managed.cjs` y, para los destinos administrados actuales, `target-policy.cjs`, entregan `get` y `search`, pero no `searchLogs`. El diagnóstico automático termina registrando `unsupported` antes de consultar logs. Esto es una limitación del transporte protegido de la aplicación, no evidencia de que el DVR carezca de logs.
2. **XML de petición incompatible.** La petición actual con `languageID`, `channelID` y `LogTypeList/logType=ALL` devuelve HTTP 400, `statusCode=6`, `Invalid XML Content`, `badXmlContent`.
3. **Estructura de respuesta distinta.** La respuesta compatible usa `matchList/searchMatchItem/logDescriptor`. El parser actual inspecciona campos directamente en cada elemento y no interpreta ese descriptor anidado. Sus fixtures con texto inglés directo no representan la respuesta observada de este DVR.

## Método histórico probado

Endpoint de lectura: `POST /ISAPI/ContentMgmt/logSearch`. Aunque utiliza POST, busca registros; no cambia configuración ni grabaciones.

Se conservó `CMSearchDescription version=2.0`, `searchID`, `timeSpanList`, `searchResultPostion=0` y `maxResults=100`, reemplazando el bloque `languageID…LogTypeList` por:

```xml
<metaId>log.std-cgi.com</metaId>
```

Resultado de las últimas 24 horas: **HTTP 200**, `CMSearchResult`, `responseStatus=true`, `responseStatusStrg=MORE`, `numOfMatches=64`. Se observaron entradas de movimiento y grabación. **MORE es una página parcial: no permite concluir que no existan errores.** No se recorrió masivamente el historial general.

Ejemplo estructural anonimizado realmente observado:

```xml
<searchMatchItem>
  <logDescriptor>
    <metaId>log.hikvision.com/Alarm/motionStop/1</metaId>
    <StartDateTime>2026-11-10T18:05:30Z</StartDateTime>
    <localId>A1</localId>
    <paraType></paraType>
  </logDescriptor>
</searchMatchItem>
```

Filtros de excepciones, en una ventana de siete días terminada durante la prueba:

| Filtro metaId | Resultado real |
|---|---|
| `log.std-cgi.com/Exception` | HTTP 200, OK, 2 declarados y 2 recibidos |
| `log.hikvision.com/Exception` | HTTP 200, OK, los mismos 2 registros |
| `log.hikvision.com/Exception/hdError` | HTTP 200, NO MATCHES, 0 registros |

Los dos registros de la categoría Exception fueron `log.hikvision.com/Exception/illlegealAccess`; no fueron eventos HDD. La ausencia de resultados del filtro `hdError` **no valida por sí sola que sea el identificador exacto del aviso de iVMS**, ni que no haya habido errores en otro momento o categoría. El usuario explicó que es una notificación que aparece en el momento, sin proporcionar una fecha concreta para contrastar un registro histórico.

La variante `log.std-cgi.com/All` fue rechazada con `badXmlContent`. Se detuvieron las alternativas tras estas consultas acotadas; no hubo búsqueda indefinida de nombres o endpoints.

## Otras consultas y eventos en vivo

| Consulta | Resultado |
|---|---|
| GET `/ISAPI/System/capabilities` | 200; declara soporte de errores HDD y consulta de logs por UTC |
| GET `/ISAPI/ContentMgmt/capabilities` | 200; `isSupportFindLogByUTC=true` |
| GET `/ISAPI/Event/capabilities` | 200; `isSupportHDError=true`, `isSupportRecordException=true` |
| GET `/ISAPI/Event/triggers` | 200; incluye `diskerror`, `diskfull`, `recordingfailure` |
| GET `/ISAPI/ContentMgmt/logSearch/profile` | 400; `statusCode=5`, `badXmlFormat`; no se obtuvo un perfil utilizable |
| GET `/ISAPI/System/workingstatus` | 400; sin una respuesta XML interpretable en esta consulta |
| GET `/ISAPI/Event/notification/alertStream` | Cierre de conexión (`socket hang up`); no se obtuvieron eventos |

El flujo en vivo se probó de forma breve y limitada, con una alternativa de cabeceras keep-alive/multipart. En esta última se observó el desafío Digest HTTP 401 inicial y cierre de conexión en la solicitud posterior. No se observó un rechazo final de credenciales, pero tampoco se recibió un flujo válido. **No se declara compatible ni incompatible de forma definitiva.** No se dejó ninguna suscripción abierta.

Que el dispositivo declare `diskerror` significa que ofrece ese tipo de evento; no demuestra que esté activo ni que su payload equivalga exactamente al texto traducido por iVMS. Tampoco se interpreta un eventual `inactive` como prueba suficiente para cerrar una incidencia intermitente.

## Seguridad y efectos

- SSH con identidad previamente confiable y autenticación en prompt; sin contraseñas en archivos o argumentos.
- Consultas a un único DVR. Credenciales recuperadas cifradas desde el servidor y utilizadas únicamente en memoria, mediante Digest y la VPN ya aprobada.
- Sondas principales ejecutadas como `laplata-monitor`; se comprobaron las autorizaciones existentes con `authorizeRegisteredTarget` y `assertDatabaseTarget` antes de cada solicitud.
- PostgreSQL: transacciones `READ ONLY`, bloqueo consultivo por dispositivo y `ROLLBACK` al finalizar. No se guardaron nuevos checks ni se modificaron incidencias, credenciales o inventario.
- Límite por ejecución: 20 solicitudes HTTP incluyendo desafíos, 60 segundos, 256 KiB por respuesta, consultas secuenciales. Interrupción prevista ante rechazo de autenticación; no hubo reintentos de contraseñas. Flujo en vivo con ventana máxima de ocho segundos tras HTTP 200.
- No se formateó, reparó, reinició ni modificó el DVR. No se descargaron grabaciones ni se invocaron pruebas SMART.
- Al terminar, backend y temporizador del guardián permanecían activos. No se pausó el monitoreo existente; sus escrituras habituales son independientes de esta investigación.

## Incorporación posterior propuesta — no aplicada

1. Propagar `searchLogs` mediante los wrappers existentes, con las mismas comprobaciones por solicitud; cualquier cambio en herramientas protegidas requiere actualizar sus atestaciones mediante el mecanismo de despliegue autorizado.
2. Incorporar la variante `metaId` validada para este firmware, con alternativas limitadas y detección de capacidades.
3. Interpretar `searchMatchItem.logDescriptor`, `metaId`, `StartDateTime` y `localId`. No considerar una estructura desconocida como lista vacía verificada.
4. Implementar paginación acotada de logs y conservar el carácter parcial cuando queden páginas. Confirmar el identificador real HDD con un registro histórico contrastable o un evento capturado cuando ocurra, sin provocar la falla.
5. Mantener separados: estado HDD actual, evento confirmado, ausencia dentro de una búsqueda completa validada y estado no verificable. Conservar incidencias intermitentes hasta contar con evidencia de recuperación adecuada.
6. Agregar fixtures anonimizados y pruebas del transporte protegido, XML real, filtros, paginación y recuperación antes de desplegar. La tabla 019 existente ya almacena evidencia; esta investigación no demuestra necesidad de otra migración.

La búsqueda histórica puede incorporarse con la evidencia obtenida. La detección exacta y automática del aviso de iVMS sigue pendiente de confirmar su correspondencia con un evento devuelto por este modelo. No hace falta provocar ni modificar el error: cuando aparezca nuevamente, registrar hora y texto de iVMS para contrastarlo con una búsqueda ISAPI acotada.

## Archivos locales y verificación

`probe*.cjs`: sondas de investigación sin credenciales; ejecutadas en memoria, no instaladas en Ubuntu. `historical.jsonl`, `alternatives.jsonl`, `trigger-types.jsonl`, `live*.jsonl`: evidencias sanitizadas. Se verificó sintaxis Node de las sondas generadas y formato JSON de las evidencias. No se recompiló ni actualizó el cliente Windows.

Referencia del fabricante para distinguir logs de dispositivos de otros logs: [Hikvision — Log Search](https://enpinfo.hikvision.com/hkwsen/unzip/20230830144955_12918_doc/GUID-3A42FD08-11E9-4A2D-8658-E674EF475BEC.html). Las afirmaciones sobre compatibilidad y XML de este informe provienen de las respuestas reales del DVR 08, no de extrapolar documentación de otros modelos.

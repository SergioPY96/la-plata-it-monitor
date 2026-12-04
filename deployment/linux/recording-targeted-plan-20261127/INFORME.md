# Preparación de diagnóstico puntual: 08, 09 y 65

## Estado

**Preparado, no ejecutado contra equipos reales.** Se reutilizaron los registros de 10:43 Paraguay del 27/11 y la investigación anterior de timeouts. Se ejecutaron **9 pruebas locales aprobadas, 0 fallidas y 0 omitidas**; solo servidores ficticios en 127.0.0.1. No hubo SSH, SQL ni nuevas consultas al backend o los DVR. No se modificaron aplicaciones, políticas, intervalos, incidencias ni históricos.

El usuario informó en esta conversación que **en iVMS hay grabaciones de hace un minuto en el contexto del DVR 09/canal 01**. Referencia relativa recibida cerca del 27/11/2026 17:16:59 Paraguay; no es una captura de un timestamp exacto ni identifica un fragmento concreto. Se conserva como evidencia de usuario de existencia reciente, sin convertirla automáticamente en una validación de cómo ISAPI representa las fechas. No hay fundamento para afirmar que el DVR 09 no graba.

## Evidencia por equipo

| Sucursal | DVR / firmware guardado | Qué sabemos | Qué falta |
|---|---|---|---|
| 08 | DS-7108HGHI-K1 / V4.30.204, dispositivo 6 | Once intentos detallados vencieron a 4021–4108 ms después del desafío Digest; página 0, ventana de 15 min. En las 24 h del último corte hay 19 timeouts de 24 checks, dos respuestas inválidas. | Tiempos de conexión, cabeceras y cuerpo del intercambio autenticado; distinguir red/servidor no es posible con los registros actuales. |
| 09 | DS-7104HGHI-F1 / V4.30.101, dispositivo 15 | Reloj a un segundo del servidor; canal 01 con segmento bruto 10801 s anterior al final de ventana. El backend muestra time_profile_unverified y política unknown; automatismo de grabaciones deshabilitado. Usuario confirma grabaciones recientes en iVMS. | Correspondencia de un segmento y su hora visible con las fechas ISAPI, sin heredar el perfil de otro DVR. |
| 65 | DS-7104HGHI-M1/T / firmware no verificado en la captura, dispositivo 1 | Cuatro canales con grabaciones confirmadas; 24 checks horarios de categoría normal. Perfil dvr_local previamente validado. | Revalidar identidad/firmware por lectura puntual y usar canal 01 como control, sin certificar por analogía otras familias. |

Los once timeouts con detalle y las 19 categorías timeout de la última ventana no son el mismo conjunto temporal; no se atribuye automáticamente la misma fase a los 19.

## Lo que permiten distinguir las pruebas aisladas

El archivo `phases.test.mjs` observa el transporte existente únicamente en un proceso de laboratorio. Registra asignación de socket, conexión, fin de escritura de petición, primeras cabeceras, primer fragmento de respuesta y fin. El parche temporal de observación se restaura en cada prueba; no se editó el transporte operativo. El guardia del ensayo rechaza cualquier IP distinta de loopback antes de crear un socket saliente.

| Resultado | Interpretación válida | Lo que no demuestra |
|---|---|---|
| No hubo connect antes del timeout | Conexión no completada | DVR apagado o causa física específica |
| Connect y petición escrita, sin cabeceras | Espera de respuesta autenticada | Procesamiento lento demostrado dentro del DVR: el enlace también puede retrasar la respuesta |
| Cabeceras recibidas y cuerpo incompleto | Transferencia de respuesta incompleta | Si la causa última es el servidor, el enlace o una cancelación externa sin más métricas |
| Cuerpo completo | Intercambio terminado | Segmentos válidos o grabación correcta: aún hay que validar XML, canal, fechas y cobertura |
| 401 inicial y luego timeout | Desafío Digest recibido, respuesta posterior no completada | Credenciales rechazadas |
| 401/403 final | Autenticación rechazada | Un timeout |
| 404 | Ruta no compatible | DVR sin comunicación |

Los ensayos de fase usan límites abreviados de 180 ms para escenarios sintéticos; **otra prueba conserva los 4000 ms reales** y reproduce la espera posterior a Digest. No se cambiaron los plazos de producción. Los eventos de escritura del cliente no prueban que el DVR haya recibido o procesado la petición. Para atribuir procesamiento interno haría falta evidencia del equipo/enlace; no se inventa esa conclusión a partir de TTFB.

Registro saneado: [FASES.json](FASES.json). Pruebas: [PRUEBAS.log](PRUEBAS.log). Se reutilizan las 17 comprobaciones y diez simulaciones de [la investigación de cobertura](../recording-coverage-study-20261127/INFORME.md), sin presentarlas como ensayos nuevos de Ubuntu.

## Consultas reales propuestas: presupuesto cerrado de ocho

**Todas pendientes de autorización.** Destinos históricos: 08 `172.168.108.8`, 09 `172.168.109.8`, 65 `172.168.165.8`, HTTP/80 exclusivamente dentro de la VPN previamente aprobada. El 09 consta así en el inventario del 13/11; antes de enviar nada se debe revalidar la vinculación exacta dispositivo/IP/puerto/transporte actual. Si cambió, parar y revisar el alcance, sin probar IP o puerto alternativos.

| ID | DVR | Método y ruta ISAPI | Parámetros / finalidad |
|---|---|---|---|
| 08-T | 08 | GET `/ISAPI/System/time` | Una lectura para construir la ventana y contrastar reloj. |
| 08-S | 08 | POST `/ISAPI/ContentMgmt/search` | Canal 01/track de búsqueda 101, últimos 15 min, perfil horario aprobado del 08; observar fases. |
| 09-T | 09 | GET `/ISAPI/System/time` | Una lectura, sin modificar fecha, hora o zona. |
| 09-P | 09 | POST `/ISAPI/ContentMgmt/search` | Canal 01/track 101; ventana de referencia de iVMS ±15 min, serializada con la interpretación protocol. |
| 09-L | 09 | POST `/ISAPI/ContentMgmt/search` | Mismo canal y ventana lógica, hipótesis dvr_local. No configura el perfil del monitor. |
| 65-I | 65 | GET `/ISAPI/System/deviceInfo` | Solo marca/modelo/firmware; no conservar seriales u otros identificadores. |
| 65-T | 65 | GET `/ISAPI/System/time` | Reloj para el control. |
| 65-S | 65 | POST `/ISAPI/ContentMgmt/search` | Canal 01/track 101, últimos 15 min, perfil dvr_local previamente aprobado. |

POST search es una operación de búsqueda de información, no un comando que inicie grabación. No se usarán `/api/devices/:id/recordings` ni `/diagnostics`, ni `createDiagnosticService.runRecordings`: **esas rutas sí guardan checks y pueden evaluar incidencias**, fuera de este alcance. El futuro ensayo debe utilizar únicamente el transporte/adaptador de lectura existente en un proceso efímero sin persistencia de resultados en PostgreSQL.

Cada búsqueda tiene searchID distinto, contenedor trackList, etiqueta searchResultPosition=0 y maxResults=40; sin paginación, subdivisión, reintentos de formato ni búsqueda de otros canales. Se validará la coincidencia del track y la ventana. MORE o resultados incompletos conservan No verificable; no se convierten en ausencia confirmada. El cuerpo exacto y fechas se producirán después de fijar la referencia de iVMS y leer el reloj: no se enviarán placeholders ni fechas inventadas.

En 09, la referencia relativa actual orienta la prueba, pero para confirmar el perfil se debe fijar fecha/hora visible de una grabación identificable. Si la referencia caducó o no se puede identificar, no ejecutar comparaciones a ciegas ni aprobar el perfil solo porque aparezcan coincidencias. Las dos hipótesis pueden encontrar archivos diferentes si hay grabación durante todo el día.

## Límites y controles para una futura ejecución

- Máximo **8 consultas lógicas, hasta 16 intercambios HTTP** contando un desafío Digest y una respuesta por consulta; cero reintentos adicionales. Si falla una consulta, el total puede ser menor.
- Una consulta a la vez, pausa mínima de 2 s entre consultas. Plazo 4 s/intercambio, 45 s por DVR y 120 s global; mantener límites de respuesta 256 KiB y cabeceras 16 KiB.
- Mantener la identidad técnica y los controles existentes de guardián, VPN/TLS, nftables y destino autorizado. No abrir reglas, servicios, excepciones TLS ni permisos. Si no se puede ejecutar bajo esas protecciones sin cambios, no ejecutar.
- Compartir la exclusión por DVR y los dos cupos existentes mediante los locks de sesión ya definidos; si no hay disponibilidad, abandonar sin esperar ni encolar otro trabajo. Su uso temporal no debe crear filas ni modificar agendas; liberar en finally y al cerrar la conexión. No mantener una transacción de lectura abierta durante la espera de red.
- Credenciales existentes solo dentro del proceso protegido del servidor; ninguna copia a Windows, frontend, consola o repositorio. No se solicitarán nuevas contraseñas por chat.
- No crear archivos remotos ni instalar scripts/unidades; devolver solo métricas y metadatos saneados. Debe haber revisión del ejecutor efímero y sus controles antes de usarlo; el archivo de pruebas entregado no es un ejecutor para equipos reales.
- No guardar cuerpos completos, Authorization, desafíos, tokens, playbackURI, URLs RTSP, seriales ni video. Registrar únicamente fases, categoría, tamaño, modelo/firmware, canal y fechas necesarias.
- Al primer fallo de autenticación final, terminar ese equipo sin repetir credenciales; ante cambio de destino, pérdida del canal protegido o error crítico de seguridad, detener todo. Un timeout no justifica reintentar automáticamente.

## Compatibilidad y ampliación posterior

Las búsquedas guardadas acreditan funcionamiento de ContentMgmt/search con limitaciones en 08, 09 y 65; **no acreditan lectura de programación real**. No se conoce aún el firmware de 65 en la captura. La [matriz de modelos](../recording-coverage-study-20261127/MODELOS.md) y las [fuentes del fabricante](../recording-coverage-study-20261127/SOURCES.md) siguen siendo aplicables.

Las rutas profile/tracks/capabilities para leer programación requieren una etapa aparte: no están autorizadas por el transporte operativo y **no forman parte de estas ocho consultas**. No se ampliará la allowlist para esta validación. Si el modelo necesita una variante XML o un endpoint distinto, se documentará y se solicitará un alcance adicional, sin fallback ilimitado.

Tras demostrar las fases del 08, contrastar 09 con iVMS y mantener 65 como control, proponer una ventana en sombra de 24–48 h. No activar tareas reales nuevas ahora. Una futura incorporación del 09 a una hora exige otra autorización; máximo tres DVR en el piloto, conservación de valores previos, doble confirmación y desconocido ante falta de evidencia. Nunca declarar falla por ausencia de movimiento/eventos, ni recuperación con datos antiguos.

El criterio de éxito de esta validación puntual es **obtener evidencia interpretable**, no forzar un resultado normal. Mantener No verificable y documentar una causa aún indeterminada es un resultado correcto. No cambia ninguna incidencia ni sirve por sí solo para habilitar los 63 DVR.

## Próximo paso

Solicitar aprobación de las ocho lecturas descritas, manteniendo 09 condicionado a una referencia horaria identificable y todos los destinos a la verificación de su vinculación actual. **No hay autorización nueva recibida ni ejecución real iniciada con este documento.** La comunicación sobre iVMS no se interpreta como autorización para consultar el DVR.

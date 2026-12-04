# Compatibilidad PAL y 1080P Lite: validación aislada

**19/11/2026. Sin despliegue ni cambios del código operativo.** Referencia: captura guardada del 19/11 a las 13:44:44 de Paraguay, correspondiente a 63 DVR, 304 canales y 69 estados no verificables. Este trabajo no es una medición nueva de los dispositivos: se analizaron los archivos guardados, el parser y los contratos existentes, y se ejecutaron simulaciones locales.

No hubo SSH, consultas a equipos reales, acceso PostgreSQL, cambios de intervalos, configuraciones, credenciales, incidencias ni registros históricos. No se agregaron endpoints ni se modificaron los tiempos de caché. Tampoco se preparó una versión para publicar.

## Conclusión

**Con la evidencia actual no se puede reclasificar con seguridad ninguno de los 69 canales.** Los 18 Lite son candidatos a una mejora del parser, pero las observaciones guardadas no contienen confirmación independiente de señal para esas variantes. Los 51 PAL requieren aclarar el estado de entrada mediante otra evidencia. Reconocer una grafía no equivale a demostrar una cámara conectada.

Por ese motivo se conservó la lista de formatos de señal ya validada, sin añadir PAL ni Lite. La implementación condicional solicitada queda sin cambio operativo: no se amplía compatibilidad de señal hasta disponer de prueba suficiente. Sí se incorporó una batería nueva de regresión por modelo/firmware y un comparador reproducible por canal.

## Etapa 1: valores exactos de los 18 Lite

| resDesc original | Canales | Sucursal / canal | Modelo y firmware |
| --- | ---: | --- | --- |
| `1080P25 Lite` | 1 | 33/02 | DS-7104HGHI-F1, V3.4.88 |
| `1080P30 Lite` | 3 | 61/01–03 | DS-7104HGHI-K1, V4.30.202 |
| `960*1080(1080PLite)P25` | 6 | 43/01–02; 62/01–04 | DS-7104HGHI-M1, V4.71.400 y V4.75.011 |
| `960*1080(1080PLite)P30` | 4 | 56/01–02; 57/01; 58/01 | DS-7104HGHI-M1, V4.71.400 y V4.71.411 |
| `960*1080(HD1080PLite)P25` | 4 | 63/01–04 | DS-7104HGHI-M1/T, V4.83.614 |

Son ocho DVR y seis combinaciones modelo/firmware. El detalle individual está en `COHORTE-LITE.json`; no se normalizaron esas grafías para convertirlas automáticamente en señal.

### Evidencia presente y evidencia faltante

En los 18 canales se conserva la resolución original, entrada habilitada, `videoFormat=PAL`, número de puerto y motivo `resolution_not_validated`. Los campos normalizados `online`, `signal` y `record` son nulos. No hay un bit de señal independiente en estos resultados.

Los nuevos metadatos proceden de la ruta legacy y son útiles para explicación. Sin embargo, los cuerpos XML/JSON completos originales no forman parte de los resultados guardados que examinamos: el adaptador transforma la respuesta en campos normalizados y conserva categorías de intento. No se reconstruyó ni se atribuyó al firmware un campo que no estuviera almacenado.

La evidencia demuestra que el equipo reporta una variante Lite; no demuestra por sí sola si ese texto describe señal de entrada detectada, configuración o un valor retenido por ese firmware. La capacidad de codificar Lite tampoco resuelve esa ambigüedad. No existe una confirmación independiente de esos 18 canales equivalente a la utilizada anteriormente para validar HD720P.

**Qué requiere la mejora del parser:** respuesta del mismo modelo/firmware con un indicador explícito cuyo significado esté validado, o contraste independiente y contemporáneo que establezca la semántica de ese `resDesc`, incluyendo un caso sin señal. Nunca una prueba que solo compruebe que el texto coincide con una lista. Si esa evidencia aparece, podrá evaluarse una regla exacta por perfil; hoy no se puede afirmar que esos 18 casos estén solucionados.

## Etapa 2: los 51 PAL

Los modelos y canales completos se conservan en [inventario de la auditoría](../channel-metadata-audit/20261119/INVENTARIO.md). Afectan a las sucursales **01, 02, 03, 04, 06, 07, 08, 15, 18, 19, 26, 27, 28, 34, 38, 39 y 59**.

El mismo `videoFormat=PAL` está presente en **todos los 304 canales**, incluidos los 214 con señal confirmada y los 21 con `NO VIDEO`. Por tanto, es incorrecto usar ese campo configurado como detector. Los 51 `resDesc=PAL` también reportan habilitación verdadera, pero una habilitación no identifica ocupación física ni señal. No se confirmó ningún canal libre o deshabilitado.

### Respuestas modernas disponibles

Los registros guardados desde el despliegue contienen 129 intentos `invalid_response` en 32 DVR y 123 `unsupported` en 31 DVR. Son consultas ya ejecutadas por el sistema, no generadas por este trabajo. La captura más reciente usa `video_inputs` en los 63 DVR.

Hay un problema que podría resolverse en el parser moderno: hoy exige raíz `ChanStatus` como arreglo y bits numéricos 0/1. Una respuesta real con otra raíz o representación podría ser compatible, pero **no está guardado el cuerpo rechazado para validarlo**. Las pruebas sintéticas demuestran cómo responde el parser; no demuestran qué estructura devolvió un equipo. No se añadieron conversiones especulativas ni se invirtió el significado de `signal`/`online`.

| Familias afectadas | Evidencia guardada de ruta moderna | Alternativa prioritaria | Solicitudes adicionales |
| --- | --- | --- | ---: |
| M1/M1-T; K1 08/26/61; F1/N 06; F1 27/34 | Formato no interpretable | Obtener estructura anonimizada durante la próxima reevaluación **ya prevista**, antes de modificar el parser. | **0 GET extra** si se aprovecha esa consulta. Requiere una implementación futura de captura limitada. |
| F1 antiguos de 03/07/15/19/28/33/38/39/59 | Consulta no compatible | Mantener legacy. No insistir en el endpoint moderno en cada ciclo ni suponer que otro esquema lo arregla. | **0** mientras no exista otra alternativa validada. |
| Híbridos con entradas IP realmente identificadas | Compatibilidad de InputProxy no probada | Evaluar posteriormente una consulta agregada `InputProxy/channels/status`, solo para el alcance digital pertinente. | **1 GET lógica por DVR**, si se añade como consulta nueva. No una por canal. |
| Todos | Streams configurados o grabaciones históricas | Mantenerlos como topología o grabación, respectivamente; no usarlos como sustitutos de señal actual. | No agregar consultas para esta inferencia. |

No hay hoy un método alternativo **demostrado** en estos resultados que resuelva todos los PAL. InputProxy no es una solución universal para entradas analógicas. Una respuesta HTTP 200 no es señal; un evento `inactive` tampoco. No se abrieron rutas nuevas ni se usó video, snapshots o búsquedas adicionales de grabación.

## Costo y prioridad técnica

1. **Cero solicitudes nuevas:** explicaciones basadas en campos ya disponibles, validación de Lite y revisión de respuestas modernas que el programador ya obtiene. Es la primera opción.
2. Si posteriormente se autoriza una ruta agregada, usar una sola por dispositivo, con plazos y concurrencia existentes. Recordar compatibilidad y preferir sustituir una ruta comprobada a llamar ambas permanentemente. Mantener fresca la señal: no cachear salud para contar recuperaciones.
3. Estimación nominal para una consulta adicional en los 17 DVR con PAL: 68 solicitudes lógicas/hora si todos verificaran cada 15 minutos; 204/hora si todos verificaran cada cinco. Es una hipótesis de costo, **no un cambio de intervalos ni una prueba de capacidad**, y Digest puede implicar más de un intercambio HTTP por solicitud lógica. No se propone añadirlas indiscriminadamente.

## Pruebas y simulaciones

Se agregó únicamente `backend/test/channel-pal-lite.test.js`, sin cambios en `backend/src`, frontend, configuración ni migraciones.

| Validación | Resultado |
| --- | --- |
| Batería nueva | **15 pruebas aprobadas**, cero fallidas/omitidas. Incluye ocho casos por sucursal/modelo/firmware Lite. |
| Compatibilidad general, HDD, caché, seguridad, incidencias y cobertura | **69 pruebas aprobadas** en total, incluidas las 15 nuevas. |
| Grabaciones, paginación y optimización existente | **65 pruebas aprobadas**, cero fallidas/omitidas. |
| Reproducción de los 304 canales en XML y JSON | Misma clasificación que la captura: 214 con señal, 21 sin señal, 69 desconocidos. |
| Simulación de 65 DVR / seis horas virtuales | 4.745 diagnósticos, 10.187 operaciones simuladas, concurrencia máxima dos, cero consultas reales o escrituras PostgreSQL. |
| Regresión existente de caché / 24 horas virtuales | 18.720 diagnósticos comparados; resultados frescos iguales con y sin caché, concurrencia máxima dos, cero consultas reales. No se atribuye aquí un ahorro nuevo. |

Las pruebas XML/JSON **reconstruyen** mensajes a partir de metadatos normalizados guardados; no son nuevas capturas reales ni validación física de los equipos. Los cuerpos modernos de prueba también son sintéticos y están identificados como tales.

Se probó el motor real `evaluateAutomaticIncidents` mediante un cliente SQL **en memoria**, sin PostgreSQL: dos NO VIDEO abren una incidencia; PAL/Lite mantienen desconocido y no la cierran; una lectura con señal seguida de PAL interrumpe la recuperación; dos lecturas consecutivas con señal validada la resuelven conservando eventos. No se copió la regla de doble confirmación a un clasificador paralelo.

La simulación de seis horas comprueba límites e invariantes de las llamadas mock y sus cachés. Sus tiempos locales no son una medición de red, carga de Ubuntu ni capacidad de un DVR real. Los ensayos de transporte existentes utilizan únicamente servidores ficticios locales.

### Comparación por canal

`COMPARACION.csv` y `COMPARACION.json` incluyen los 304 canales, sucursal, modelo, firmware, resolución, estado anterior y resultado del parser reproducido.

| Estado | Antes | Después del ensayo |
| --- | ---: | ---: |
| Con señal | 214 | 214 |
| Sin señal | 21 | 21 |
| No verificable | 69 | 69 |
| Reclasificaciones | — | **0** |

Las 21 pérdidas de la referencia conservan evidencia de falla; sus incidencias guardadas tienen doble confirmación. No se tocaron las cuatro incidencias asociadas a estados desconocidos ni la recuperación pendiente de 56/03. Las observaciones históricas y sus archivos se preservaron. La comparación no permite estimar la tasa física de falsos positivos/negativos de los 69 desconocidos: falta una referencia independiente.

## Qué está resuelto y qué continúa pendiente

- **Resuelto:** inventario exacto de variantes; separación explícita de configuración, habilitación, señal y grabación; reproducción por modelo/firmware; pruebas de conservación de fallas, recuperación y llamadas; explicación de los límites del parser.
- **Candidato a solución con parser:** los 18 Lite, si se valida su semántica; esquemas modernos rechazados, si se obtiene un cuerpo real anonimizado suficiente. No están autorizados como señal confirmada con los datos actuales.
- **Requiere otra evidencia:** los 51 PAL y las raíces/tipos modernos no guardados. No existe base para marcar canales libres ni para cerrar incidencias por esos valores.
- **No desplegable como mejora de señal:** no hay una nueva regla operativa demostrada. Se mantiene el backend instalado y no se generó paquete ni se actualizó Windows.

### Reproducción local

```powershell
node --test backend/test/channel-pal-lite.test.js
node deployment/linux/channel-pal-lite-review/compare.cjs
```

El comparador requiere los recibos de las baterías guardadas en esta carpeta y rechaza cambios inesperados de clasificación o de fuentes operativas. No inicia el backend, no se conecta a PostgreSQL y no contacta DVR.

Evidencias: `RESULTADO.json`, `COHORTE-LITE.json`, `COMPARACION.csv/.json`, `regression-final.log`, `compatibility-final.log`, `recordings-final.log` y hashes de fuentes operativas. No se realizó push.

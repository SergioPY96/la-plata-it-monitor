# Auditoría general de incidencias activas de cámaras sin señal

Fecha de referencia: **27/11/26, 08:37:24, Paraguay**. Servidor 10.0.111.140, laplata_monitor_pilot, release 20261126T210558Z-ba71ac20 (6.5.42-monitoring-phase1.1). Se revisaron **todas las incidencias activas tipificadas signal**, no una selección de sucursales. En la captura hay 29 incidencias, todas automáticas/open, en 14 sucursales.

## Resultado principal

- **18 pérdidas de señal siguen confirmadas** en las últimas lecturas autenticadas y recientes.
- **11 incidencias históricas están actualmente No verificables**: nueve canales PAL ambiguos en 06, 07, 19 y 59, y dos canales de 56 con problemas intermitentes de comunicación y metadatos Lite insuficientes.
- **Cero cámaras con recuperación actual comprobada y una incidencia indebidamente abierta** en los registros revisados. Cero rachas positivas actuales; las 29 success_streak están en 0. No hay casos esperando únicamente la segunda lectura positiva después de una primera positiva reciente.
- Las **29 aperturas** conservan dos observaciones automáticas autenticadas consecutivas de no_video. No se detectaron aperturas sustentadas únicamente en un estado desconocido. Esto acredita coherencia del contrato almacenado, no una comprobación física independiente de todas las cámaras.
- **No se encontró un defecto de cierre automático** en estos casos. El principal problema de presentación es que “29 incidencias abiertas” puede interpretarse erróneamente como “29 cámaras actualmente sin señal confirmada”. Solo 18 tienen esa confirmación actual; las otras 11 no tienen recuperación demostrada ni pérdida actual verificable.

## Alcance de lectura y controles

El inventario, incidencias, reglas, cursores, eventos y últimos checks se capturaron en una misma transacción REPEATABLE READ / READ ONLY, con statement_timeout 15 s y lock_timeout 1 s. Se exportaron 80 últimos checks padre automáticos por DVR afectado (1120 en total), hasta 12 eventos por incidencia y hasta 5 diagnósticos manuales por DVR. Esos límites son explícitos; no se presentan como un volcado completo de todos los checks.

Además se agregaron **todos los checks de canal desde la apertura** y se consultaron **todas las filas positivas históricas** y sus padres/adyacentes, sin muestreo. Se verificaron también los dos checks que sustentaron cada apertura. Estos suplementos se obtuvieron en lecturas independientes posteriores; los IDs y el conjunto de 29 incidencias coinciden con la captura principal. Los registros automáticos pueden seguir cambiando tras esta fotografía.

Se compararon los hashes del código realmente instalado de incidents/evaluate.js, diagnostics/overview.js y monitoring/service.js con el release R7 conservado. La clasificación de evidencia se recalculó **localmente con la función pura incidentObservations del código verificado**, sin ejecutar su evaluador SQL de escritura.

No hubo consultas a DVR, API de diagnóstico ni escrituras en Ubuntu/PostgreSQL. No se modificaron intervalos, reglas, Windows ni incidencias. No se exportaron credenciales, tokens, direcciones IP de dispositivos ni cuerpos de respuestas.

## Informe por sucursal

| Sucursal | DVR / modelo / firmware | Canales con pérdida confirmada ahora | Canales no verificables ahora |
|---|---|---|---|
| 06 | DVR sucursal 06 / DS-7108HGHI-F1/N / V4.30.120 | 04 | 02 |
| 07 | DVR sucursal 07 / DS-7104HGHI-F1 / V3.4.88 | — | 01, 02, 03, 04 |
| 09 | DVR sucursal 09 / DS-7104HGHI-F1 / V4.30.101 | 02, 03, 04 | — |
| 12 | DVR sucursal 12 / DVR-108G-M1 / V4.83.613 | 02, 04, 07, 08 | — |
| 13 | DVR sucursal 13 / DS-7104HGHI-F1 / V3.4.891 | 04 | — |
| 14 | DVR sucursal 14 / DS-7108HGHI-M1 / V4.70.170 | 06 | — |
| 19 | DVR sucursal 19 / DS-7104HGHI-F1 / V3.4.84 | — | 03 |
| 25 | DVR sucursal 25 / DS-7108HGHI-F1 / V3.4.83 | 05, 06, 07, 08 | — |
| 26 | DVR sucursal 26 / DS-7116HGHI-K1 / V4.30.301 | 08 | — |
| 33 | DVR sucursal 33 / DS-7104HGHI-F1 / V3.4.88 | 04 | — |
| 35 | DVR sucursal 35 / DS-7104HGHI-F1 / V3.4.89 | 04 | — |
| 56 | DVR sucursal 56 / DS-7104HGHI-M1 / V4.71.400 | — | 01, 02 |
| 59 | DVR sucursal 59 / DS-7104HGHI-F1 / V3.4.1 | — | 02, 03, 04 |
| 64 | DVR sucursal 64 / DS-7104HGHI-M1/T / V4.83.600 | 04 | — |

## Informe por canal

Todas las fechas están en Paraguay. “Última lectura” es el diagnóstico padre guardado; no es video en vivo. “Última falla” es la última pérdida de señal registrada de esa incidencia, no la última visita del programador. El estado actual desconocido **no** se convierte en Normal ni en cero incidencias.

| Sucursal | Canal | Incidencia | Última lectura / check | Clasificación actual | Última falla confirmada | Evidencia |
|---|---|---:|---|---|---|---|
| 06 | 02 | 226 | 27/11/26, 08:24:26 (#1147572) | No verificable | 21/11/26, 12:28:58 | PAL; sin estado de señal |
| 06 | 04 | 21 | 27/11/26, 08:24:26 (#1147572) | Perdida confirmada | 27/11/26, 08:24:26 | NO VIDEO |
| 07 | 01 | 65 | 27/11/26, 08:35:02 (#1148142) | No verificable | 23/11/26, 14:37:35 | PAL; sin estado de señal |
| 07 | 02 | 64 | 27/11/26, 08:35:02 (#1148142) | No verificable | 23/11/26, 15:07:37 | PAL; sin estado de señal |
| 07 | 03 | 196 | 27/11/26, 08:35:02 (#1148142) | No verificable | 23/11/26, 14:37:35 | PAL; sin estado de señal |
| 07 | 04 | 66 | 27/11/26, 08:35:02 (#1148142) | No verificable | 23/11/26, 14:37:35 | PAL; sin estado de señal |
| 09 | 02 | 274 | 27/11/26, 08:26:45 (#1147721) | Perdida confirmada | 27/11/26, 08:26:45 | NO VIDEO |
| 09 | 03 | 231 | 27/11/26, 08:26:45 (#1147721) | Perdida confirmada | 27/11/26, 08:26:45 | NO VIDEO |
| 09 | 04 | 232 | 27/11/26, 08:26:45 (#1147721) | Perdida confirmada | 27/11/26, 08:26:45 | NO VIDEO |
| 12 | 02 | 10 | 27/11/26, 08:34:22 (#1148078) | Perdida confirmada | 27/11/26, 08:34:22 | NO VIDEO |
| 12 | 04 | 11 | 27/11/26, 08:34:22 (#1148078) | Perdida confirmada | 27/11/26, 08:34:22 | NO VIDEO |
| 12 | 07 | 12 | 27/11/26, 08:34:22 (#1148078) | Perdida confirmada | 27/11/26, 08:34:22 | NO VIDEO |
| 12 | 08 | 13 | 27/11/26, 08:34:22 (#1148078) | Perdida confirmada | 27/11/26, 08:34:22 | NO VIDEO |
| 13 | 04 | 14 | 27/11/26, 08:24:12 (#1147530) | Perdida confirmada | 27/11/26, 08:24:12 | NO VIDEO |
| 14 | 06 | 15 | 27/11/26, 08:26:41 (#1147709) | Perdida confirmada | 27/11/26, 08:26:41 | NO VIDEO |
| 19 | 03 | 277 | 27/11/26, 08:32:19 (#1147927) | No verificable | 26/11/26, 18:46:28 | PAL; sin estado de señal |
| 25 | 05 | 42 | 27/11/26, 08:33:07 (#1147974) | Perdida confirmada | 27/11/26, 08:33:07 | NO VIDEO |
| 25 | 06 | 43 | 27/11/26, 08:33:07 (#1147974) | Perdida confirmada | 27/11/26, 08:33:07 | NO VIDEO |
| 25 | 07 | 44 | 27/11/26, 08:33:07 (#1147974) | Perdida confirmada | 27/11/26, 08:33:07 | NO VIDEO |
| 25 | 08 | 45 | 27/11/26, 08:33:07 (#1147974) | Perdida confirmada | 27/11/26, 08:33:07 | NO VIDEO |
| 26 | 08 | 3 | 27/11/26, 08:34:59 (#1148122) | Perdida confirmada | 27/11/26, 08:34:59 | NO VIDEO |
| 33 | 04 | 51 | 27/11/26, 08:24:22 (#1147558) | Perdida confirmada | 27/11/26, 08:24:22 | NO VIDEO |
| 35 | 04 | 52 | 27/11/26, 08:36:47 (#1148243) | Perdida confirmada | 27/11/26, 08:36:47 | NO VIDEO |
| 56 | 01 | 241 | 27/11/26, 08:24:35 (#1147590) | No verificable | 25/11/26, 14:51:52 | Timeout / respuesta incompleta |
| 56 | 02 | 242 | 27/11/26, 08:24:35 (#1147590) | No verificable | 25/11/26, 14:51:52 | Timeout / respuesta incompleta |
| 59 | 02 | 115 | 27/11/26, 08:26:23 (#1147686) | No verificable | 22/11/26, 07:03:04 | PAL; sin estado de señal |
| 59 | 03 | 116 | 27/11/26, 08:26:23 (#1147686) | No verificable | 22/11/26, 06:03:00 | PAL; sin estado de señal |
| 59 | 04 | 117 | 27/11/26, 08:26:23 (#1147686) | No verificable | 14/11/26, 19:51:17 | PAL; sin estado de señal |
| 64 | 04 | 18 | 27/11/26, 08:34:39 (#1148103) | Perdida confirmada | 27/11/26, 08:34:39 | NO VIDEO |

POR-CANAL.csv añade DVR, modelo, firmware, apertura, rachas y recomendación individual. ANALISIS.json conserva los motivos, comprobaciones de frescura, coincidencia de destino y trazabilidad de cada caso.

## Por qué no se cerraron

### Pérdida confirmada: 18 canales

Los DVR siguen entregando no_video / NO VIDEO con comunicación autenticada, sin bloqueo de los datos de canales. Las reglas conservan failure_streak=2, success_streak=0. La incidencia permanece abierta correctamente. Esta evidencia no permite atribuir alimentación, cableado, cámara averiada ni un canal libre: no se declara libre un canal sin evidencia explícita.

### PAL ambiguo: 9 canales

- 06: canal 02.
- 07: canales 01–04.
- 19: canal 03.
- 59: canales 02–04.

Sus últimas consultas son recientes y los DVR autentican correctamente. El endpoint legacy informa res_desc=PAL, habilitación true y formato PAL, pero carece de flags de señal comprobada. **Canal habilitado y resolución configurada no demuestran imagen.** El adaptador conserva state=unverified / reason=resolution_not_validated.

No existen lecturas positivas almacenadas de estos canales desde la apertura actual. Por eso no se inicia recuperación. La evidencia desconocida pone las rachas de falla y éxito a 0, pero no cierra una incidencia histórica sin prueba. Varias últimas pérdidas confirmadas son antiguas; no se debe describir todo el tiempo transcurrido desde entonces como pérdida continua comprobada.

En particular, **sucursal 07 sí autentica con su DVR en la última consulta**; la incertidumbre actual es la señal de sus cuatro canales. Su intervalo de cinco minutos está funcionando. Bajar el intervalo no aporta los flags que faltan ni transforma PAL en prueba de recuperación.

### Sucursal 56: canales 01–02

La última consulta no consiguió comunicación autenticada y terminó en timeout. La anterior sí autenticó, pero conservó los dos canales como unverified con res_desc=960*1080(1080PLite)P30. Los ocho últimos padres muestran alternancia de respuestas válidas, incompletas y timeouts. No se demuestra una desconexión continua ni su causa física.

La última pérdida de señal confirmada es del 25/11. Desde entonces no hay una lectura positiva de canal en el historial consultado. La recuperación necesita tanto comunicación suficiente como evidencia explícita de señal; un HDD normal, un DVR accesible o una resolución Lite no bastan.

## Comprobación de cierre, cursores e historial

- Los 1120 padres recientes tienen incident_evaluations: **cero evaluaciones faltantes**.
- Para las 29 incidencias, el último check de regla y de cursor coincide con el padre automático más reciente. Las firmas de destino actuales coinciden; también coinciden con las firmas de las aperturas. No hay evidencia de un resultado aplicado a otro DVR/destino.
- Todas las últimas consultas están dentro de la ventana de frescura usada por la proyección: max(120 s, 2 × intervalo + 30 s). No hay casos cuya única explicación sea una pantalla alimentada por un último check general antiguo. Una consulta reciente puede contener un estado de señal desconocido.
- Los manuales no se usan como segunda confirmación automática. La lectura manual positiva de sucursal 09 del 17/11 es anterior a las aperturas actuales de esos canales; no acredita su recuperación posterior.

### Únicas señales positivas desde las aperturas actuales

Solo se encontraron dos, ambas en **sucursal 64 / canal 04 / incidencia 18**:

| Lectura positiva | Check padre | Evento registrado | Siguiente lectura |
|---|---:|---|---|
| 15/11 11:12:35,693 | 288757 | recovery_pending | 15/11 11:27:36,723: no_video |
| 17/11 12:15:57,312 | 438961 | recovery_pending | 17/11 12:30:58,172: no_video |

Las dos lecturas fueron autenticadas, evaluadas y guardadas. Cada una estuvo rodeada por pérdidas de señal; no fueron consecutivas. La recuperación pendiente se interrumpió correctamente y no correspondía cerrar. Actualmente ese canal vuelve a tener pérdida confirmada.

## Posibles falsas alertas y corrección recomendada

No se acreditó una falsa apertura ni una recuperación actual ignorada. Los **11 casos no verificables** son candidatos a confusión visual o a alertas históricas que ya no reflejan una falla actual demostrable. No pueden llamarse falsos positivos confirmados ni resolverse por suposición.

La mejora prioritaria propuesta es **presentación/proyección**, sin alterar estados, severidad, fechas o historial almacenados:

1. Separar en Alertas **18 pérdidas vigentes confirmadas** de **11 incidencias abiertas con verificación actual pendiente**. Mantener ambos grupos accesibles; no ocultar ni eliminar el segundo.
2. Mostrar “Falla detectada anteriormente; señal actual no verificable”, última pérdida confirmada, última consulta y motivo. Mantener rojo para evidencia de pérdida actual y una indicación diferenciada para la incertidumbre.
3. Conservar la resolución únicamente tras dos lecturas automáticas positivas independientes, del mismo destino y sin una observación desconocida/fallida entre ellas. No usar caché, segmentos de grabación ni habilitación como confirmaciones de señal.
4. Para PAL/Lite, preparar una validación de compatibilidad que aproveche respuestas y reevaluaciones ya programadas. No generalizar el piloto ChanStatusList ni mapear una resolución a señal sin evidencia específica del modelo. La presente auditoría no consultó endpoints nuevos.
5. Para 56, revisar la comunicación intermitente mediante los registros y el área de Infraestructura; no aumentar reintentos ni cambiar timeouts durante esta lectura.

Pruebas recomendadas antes de implementar una futura mejora: pérdida→desconocido conserva incidencia; dos señales positivas resuelven; señal→desconocido→señal no resuelve; manual positivo no suplanta la confirmación automática; cambio de destino reinicia confirmación; canal PAL habilitado no se muestra normal; historial y recovery_pending de 64 se conservan.

**Estado final:** informe de solo lectura, sin correcciones aplicadas ni incidencias cerradas. No hace falta una migración para la propuesta visual; cualquier cambio requerirá validación y autorización posteriores.

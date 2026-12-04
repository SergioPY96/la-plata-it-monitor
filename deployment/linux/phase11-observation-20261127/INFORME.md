# Fase 1.1: observación parcial previa al cierre de 24 horas

**No es el informe de 24 horas completas.** El servidor y Windows confirman que aún no llegó el cierre. Ventana solicitada: **26/11/2026 18:06:59 → 27/11/2026 18:06:59**, Paraguay (UTC-03). Corte real: **27/11/26, 07:52:58**, equivalente a 13,767 horas. Queda sin observar el tramo desde ese corte hasta las 18:06:59 del 27/11; no se inventan sus resultados.

## Conclusión provisional

El motor se comporta estable en el tramo disponible: 14.260 trabajos terminados, sin abandonados ni duplicados, colas pequeñas y conexiones contenidas. La corrección de sucursal 28 funciona de forma sostenida. Hay una **degradación de verificación de grabaciones en DVR08**, que no debe confundirse con una falla confirmada de grabación ni con un error del despachador.

**Corresponde preparar únicamente el diseño y las pruebas aisladas de un piloto pequeño de sondas ligeras. No corresponde habilitar todavía los 60 segundos ni declarar aprobadas las 24 horas.** Antes de decidir un piloto real: cerrar la ventana, revisar su muestra final y analizar los timeouts del DVR08. No se cambió ningún intervalo durante esta auditoría.

## Alcance y evidencia

- Lectura por SSH con host validado, sin archivos remotos creados. SQL en transacciones READ ONLY, statement_timeout 15 s, lock_timeout 1 s y paralelismo de consulta deshabilitado. Sin consultas a DVR ni diagnósticos manuales.
- Release activo: 20261126T210558Z-ba71ac20, revisión 36, 6.5.42-monitoring-phase1.1, esquema 020.
- EVIDENCIA.json conserva 57 muestras y agregados SQL; SUPLEMENTO.json usa exactamente el mismo corte. ANALISIS.json y METRICAS.csv son derivados reproducibles.
- HTTPS y programador activos, guardián ok. SHA-256 del service.js instalado: c2f421e62b221eb7ab5caa8f52d998a50d03d8157be6fc82b455482f583eb145; coincide con el paquete R7 desplegado. No se asumió que un scheduler.js inexistente fuera el programador: el módulo real es monitoring/service.js.
- Configuración actual igual a la auditoría anterior: **60 DVR a 900 s y 3 a 300 s (07, 17, 35)**. Relojes independientes a 300 s; grabaciones en 08 y 65 a 3.600 s. No se modificó configuración.

## Retraso y duración: magnitudes distintas

El retraso registrado es **scheduled_at → started_at**, incluyendo espera hasta reclamo y preparación posterior. La ejecución es **started_at → finished_at** del trabajo: incluye diagnóstico y procesamiento/persistencia; no es exclusivamente tiempo TCP/HTTP. El campo latency_ms del check es otra medida técnica persistida, utilizada solo para comparar con el mismo campo anterior. No se atribuyen los percentiles de ejecución a solicitudes HTTP individuales.

| Tipo | Trabajos | Retraso p50 s | p95 s | p99 s | Máximo s | Ejecución media s | Ejecución p95 s |
|---|---:|---:|---:|---:|---:|---:|---:|
| Reloj | 10.383 | 0,346 | 1,035 | 2,33 | 28,24 | 0,215 | 0,355 |
| General ISAPI y TCP | 3.849 | 0,961 | 1,041 | 1,989 | 7,608 | 0,389 | 0,683 |
| Grabaciones | 28 | 0,779 | 1,734 | 1,752 | 1,758 | 5,552 | 16,48 |

El tiempo medio reclamo → inicio fue 38,6 ms (reloj), 36,7 ms (general/TCP) y 46,6 ms (grabaciones). La mayor espera fue reloj de sucursal 09: programado 06:25:01,529, iniciado 06:25:29,769, **28,240 s de retraso**, pero solo **0,437 s de ejecución**. Coincide con el reinicio de servicios descrito abajo; no se presenta como consulta de 28 segundos.

## Cola, vencimientos, duplicados y recuperación

- Los 14.260 trabajos de monitoring_executions terminaron. Cero outcome=error, abandonados, not_started, reason=interrupted, database_unavailable o lease_expired en ese tramo.
- Cero tokens de ejecución duplicados y cero tokens con varios resultados padre. El PK evita reclamar el mismo token dos veces; además se comprobó la ausencia de resultados padre duplicados. Esto no prueba identidad de todo trabajo lógico sin token.
- Máximo pendiente en fotografías: 1; máxima antigüedad de agendas vencidas muestreadas: 0,306 s. Cero leases actuales vencidos en las 57 muestras y en la fotografía SQL final.
- Las muestras son cada 15 minutos: no permiten excluir picos breves entre fotografías. Los percentiles y máximos de retraso, en cambio, provienen de todas las trazas reclamadas del tramo.
- **No hubo casos de recuperación de leases interrumpidos que analizar.** El mecanismo está implementado y fue probado en laboratorio; no se afirma una recuperación real de un trabajo abandonado en esta ventana. No se provocaron fallos para demostrarla.
- completed significa que se guardó un check, no que el DVR esté sano. Hubo errores/estados desconocidos de dispositivos dentro de trabajos terminados; se detallan abajo.

## Reinicio externo observado

El journal registra parada controlada del monitor el **27/11 06:25:00**, parada de PostgreSQL 06:25:00–06:25:02, PostgreSQL iniciado 06:25:04 y monitor iniciado **06:25:18**. El servidor no reinició: uptime desde 09/11 11:24:21. No se determinó quién ordenó esos reinicios ni su motivo; no se atribuyen al actualizador o a un crash.

El monitor reanudó sus ciclos y el mayor retraso coincide temporalmente con ese evento. NRestarts=0 corresponde al control de reinicios automáticos del servicio actual; **no significa que no hubo una parada externa**. No hay lecturas del monitor durante aproximadamente esos 19 segundos. El muestreo de 15 minutos no captura necesariamente esa indisponibilidad breve.

## PostgreSQL y recursos

- Conexiones de la base en las 57 muestras: **3–4**. Fotografía final con visibilidad de administrador: 3 conexiones, cero idle in transaction, max_connections=100. No se aumentó ese parámetro.
- El rol del recolector no ve todos los estados de conexiones ajenas: sus valores active e idle_in_transaction permanecen null. No se interpretaron como cero. La fotografía privilegiada actual no reconstruye esos estados históricos.
- Logs PostgreSQL UTC legibles cubren el tramo y no contienen coincidencias de exceso de conexiones, statement timeout, deadlock, FATAL o PANIC en el filtro. No se exportaron textos SQL ni registros completos. Cero errores del recolector y cero failed en journal del guardián, con 651 finalizaciones registradas. No equivale a garantizar que todo posible error se registró en esos archivos.
- Backend actual: **45,8 MiB**, pico **49,1 MiB desde su reinicio**, 11 tareas; límites 512 MiB, 25 % de un núcleo y 128 tareas. CPU acumulada del proceso actual: 41,7 s desde 06:25; no es consumo de 24 horas.
- Host: carga 0,56 / 0,32 / 0,24 y aproximadamente 3,00 GiB disponibles, fotografía puntual. El observador instalado **no mide CPU/RAM/I/O históricamente**: no se pueden presentar sus promedios o p95 diarios ni reconstruir todos sus picos. No se incorporó telemetría adicional durante esta lectura.

## Sucursal 28 y calidad de lecturas

164 trabajos horarios de sucursal 28 en el tramo: **164 con consulta real, respuesta autenticada y state=verified; 0 omitidos; 0 sin evidencia sobre consulta real**. Cada lectura registra dos solicitudes; no se cuentan como dos confirmaciones independientes. Primera: 26/11/26, 18:12:01; última: 27/11/26, 07:48:11. Separación máxima: 302,352 s.

El mismo tramo anterior tuvo 165 omisiones de cooldown en sucursal 28 y ninguna lectura válida de reloj. Esto confirma mejora funcional del bloqueo que se autorrenovaba, sin cambiar credenciales ni consultar manualmente el equipo.

En el conjunto actual hubo 19 lecturas horarias no verificables: 1 en sucursal 54 y 18 en 56. Todas fueron intentos reales; no se clasifican como reloj correcto por tener trabajo completed. En el análisis anterior comparable hubo 165 cooldown y 10.023 checks horarios verified; ahora hay cero cooldown y 10.364 verified.

## Comparación comparable antes/después

Antes: **24/11 18:06:59 → 25/11 07:52:58,941**. Después: **26/11 18:06:59 → 27/11 07:52:58,941**. Misma duración, horas locales, 63 DVR e intervalos; se conservaron agrupaciones por dispositivo/tipo. Los conteos de la base antigua coinciden con el archivo original de auditoría para ese recorte. No se comparó una media parcial nueva contra un total de 24 horas.

| Check | Cantidad antes / después | latency_ms media antes / después | p95 antes / después ms |
|---|---:|---:|---:|
| automatic_clock | 10.395 / 10.383 | 182,027 / 135,776 | 253 / 241 |
| automatic_isapi | 3.789 / 3.794 | 327,299 / 308,112 | 1.217,8 / 567,7 |
| automatic_recordings | 28 / 28 | 3.825,179 / 5.450,321 | 8.776,65 / 16.339,6 |
| automatic_tcp | 55 / 55 | 6,636 / 8,091 | 7 / 16,9 |

Estos cambios son descriptivos: condiciones de red, carga, compatibilidad y estado de cada DVR pueden variar. No prueban que toda reducción de latencia se deba a Fase 1.1. El diagnóstico general de la tabla excluye TCP; las trazas diagnostic de arriba lo incluyen. No se promediaron p95 individuales para producir un p95 global.

| Check | Separación máxima entre comienzos antes s | Después s |
|---|---:|---:|
| automatic_clock | 344,353 | 328,165 |
| automatic_isapi | 1.911,962 | 906,871 |
| automatic_recordings | 3.601,815 | 3.601,804 |
| automatic_tcp | 902,941 | 901,965 |

El valor anterior de 1.911,962 s es **separación entre diagnósticos**, no retraso del scheduler. Antes no existía monitoring_executions: no hay una medida directa comparable de scheduled_at → started_at para aquella ventana. Tampoco hay serie antigua comparable de conexiones ni recursos.

## Advertencia: grabaciones de sucursal 08

En el mismo recorte, el DVR08 pasó de **1 timeout/14 trabajos** a **11 timeouts/14**; además hubo 2 invalid_response y solo 1 categoría normal. DVR65 conserva 14/14 categoría normal; su media pasa de 1.792 a 1.848 ms, p95 de 2.034 a 2.129 ms. La degradación está concentrada en 08, no en una cola de grabaciones atrasada: su agenda permanece alrededor de una hora y el retraso de despacho es pequeño.

No se determinó aún si la causa es el DVR, la red, una búsqueda específica o una regresión. No se atribuye al cambio sin evidencia adicional. Un timeout deja la grabación **no verificable**, no demuestra pérdida real de grabaciones. Conviene investigar los resultados guardados y sus operaciones antes de autorizar más carga. Esta auditoría no ejecutó búsquedas adicionales.

## Cierre pendiente y criterio para el piloto

1. Después de las **18:06:59 del 27/11**, comprobar STATE.json con completed=true/closedAt, informe final y temporizador propio deshabilitado. Ahora sigue activo y no debe estar deshabilitado antes del cierre.
2. Analizar todas las trazas del intervalo cerrado y las muestras finales. Conservar errores y huecos si aparecen; no sumar contadores acumulativos entre muestras.
3. Confirmar que la recuperación del DVR28 persiste y explicar la degradación de grabaciones de 08. Mantener las comprobaciones horarias y grabaciones independientes.
4. Preparar en aislamiento un piloto de **1–3 DVR**, con segunda confirmación fresca, límites de red/concurrencia, deduplicación y reversión. Diseñar antes de activar.
5. El Fase 1.1 actual admite hasta dos intentos por tick, pero conserva **next_dispatch_at + 1 segundo en PostgreSQL** por claim y dos cupos. No se debe anunciar una capacidad real de 7.200/h solo por tener un bucle de dos iteraciones. La admisión predeterminada sigue siendo como máximo nominal 3.600/h.
6. Carga nominal actual: 1.038 trabajos/h; añadir 63 sondas por minuto sería 4.818/h. Sustituir el general por uno por minuto manteniendo relojes y demás tareas sería 4.542/h. Ambas proyecciones superan esa admisión; tampoco incluyen reintentos rápidos. La preparación del futuro piloto requiere diseñar carril ligero/presupuesto y demostrar capacidad, sin aumentar concurrencia por intuición.

**Estado final de esta evaluación: parcial, favorable para robustez del motor, con una advertencia funcional en DVR08; sin aprobación de 24 horas ni activación de 60 segundos.** Ubuntu, PostgreSQL, Windows, intervalos, DVR e incidencias permanecieron sin modificaciones de esta auditoría. Los únicos archivos creados son evidencias y análisis locales.

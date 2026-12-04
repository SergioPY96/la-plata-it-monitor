# Revisión real del piloto 01/03 — 02/12/2026

**Resultado principal: el piloto fue revertido automáticamente antes de las 24 horas. Ambos DVR están otra vez a 15 minutos y el backend continúa monitoreando. Esta auditoría no provocó esa reversión ni modificó el sistema.**

Corte SQL: **2/12/26, 08:57:57 Paraguay** (2026-12-02T11:57:57.254564+00:00), rol lp_monitor_pilot_backup, no superusuario, transacción REPEATABLE READ READ ONLY. Las métricas provienen de PostgreSQL, el registro completo del observador, systemd y cgroups; no se ejecutaron consultas nuevas a DVR.

## Cronología y estado actual

- Inicio real: **1/12/26, 09:30:00.767** Paraguay, 01/12/2026.
- Final nominal autorizado: **2/12/26, 09:30:00.767** Paraguay, 02/12/2026.
- Cierre anticipado registrado: **1/12/26, 19:57:02.115** Paraguay, 01/12/2026. Duración: **10 h 27 min 1,348 s**.
- Estado durable: completed_restored; motivo rollback_required / latency_11. Reversión individual registrada como restored para ambos IDs, sin conflictos. observationComplete=false: no significa una ventana de 24 horas superada.
- PostgreSQL confirma interval_seconds=900 en ID 5 (sucursal 01) e ID 11 (03), habilitaciones activas y últimos resultados completed.
- El timer del observador está inactive/dead, enabled, con último tick el 01/12 a las 19:57. El runner original detiene su propio timer al completar la reversión. El servicio oneshot terminó con éxito. **No se detuvo en esta auditoría.**
- Backend active/running, NRestarts=0, mismo PID 2947065 desde el 01/12 a las 08:43:44. Guardián activo y ok. PostgreSQL inició a las 1/12/26, 06:33:05, antes de comenzar el piloto; no hay reinicio de ese proceso dentro del período revisado.

## Comprobaciones realizadas

Tramo realmente ejecutado a cinco minutos, 01/12 09:30–19:57:

| Sucursal / DVR ID | Diagnóstico general | Reloj independiente | Separación media de diagnósticos | Máxima separación | Timeouts generales |
|---|---:|---:|---:|---:|---:|
| 01 / 5 | 125 | 125 | 300.310 s | 301.318 s | 0 |
| 03 / 11 | 126 | 125 | 300.310 s | 301.291 s | 0 |

Los 251 diagnósticos generales y 250 comprobaciones horarias de ese tramo finalizaron y efectuaron consultas reales. No hay intentos omitidos, desconocidos, trabajos sin finalizar, abandonados o con outcome=error para estos dos equipos en ese tramo. La cadencia real está ligeramente por encima de 300 segundos; no se presenta como un cron exacto sin deriva. Ninguna separación entre diagnósticos del piloto superó 330 segundos.

Después de la reversión y hasta el corte SQL:

| Sucursal | Generales después del cierre | Relojes después del cierre | Generales totales desde inicio | Relojes totales desde inicio | Intervalo general actual |
|---|---:|---:|---:|---:|---:|
| 01 | 52 | 156 | 177 | 281 | 900 s |
| 03 | 52 | 156 | 178 | 281 | 900 s |

Los diagnósticos posteriores también finalizaron con consulta real, autenticación y HDD normal informados, sin timeouts. La separación general media posterior fue aproximadamente 900,934 segundos. Los relojes siguieron su agenda independiente; no hubo cambio de su intervalo. Las comprobaciones de grabación no formaban parte de este piloto y no se acreditan aquí.

## Equipos que respondieron y limitaciones del diagnóstico

Ambos DVR respondieron y autenticaron en **todas** las comprobaciones generales del piloto: 125/125 y 126/126. El HDD informó estado puntual normal. No se confirmó falta de comunicación ni error HDD para estos dos equipos.

Eso no equivale a diagnóstico íntegro normal: los checks generales tienen advertencias por cobertura parcial de canales. El desglose se mantuvo igual en todas las comprobaciones del tramo de cinco minutos:

- Sucursal 01: canales 01–02 con señal; **03–08 no verificables** en sus 125 observaciones por canal.
- Sucursal 03: canales 02–04 con señal; **01 no verificable** en sus 126 observaciones por canal.
- Ningún canal de estos dos DVR informó no_video durante ese tramo. No verificable no se interpreta como pérdida confirmada ni como recuperación.
- El HDD normal no demuestra que exista grabación por canal ni descarta cualquier evento histórico de almacenamiento fuera de estas verificaciones.

Los últimos generales almacenados al corte son 02/12 2/12/26, 08:45:32 (01) y 2/12/26, 08:47:27 (03), con el mismo desglose de señal conocido/no verificable.

## Incidencias

Para los IDs 5 y 11: **0 incidencias nuevas, 0 recuperaciones automáticas y 0 incidencias abiertas** en los datos consultados. La consulta cubre incidencias que se abrieron o permanecieron abiertas/recuperaron desde el inicio, y sus eventos. No se modificaron estados ni se eliminaron registros.

La ausencia de incidencias no certifica normalidad de los siete canales no verificables. Tampoco acredita una prueba de apertura/recuperación bajo una falla real, porque ese escenario no se presentó en este tramo.

## Latencia y retraso: métricas distintas

| Sucursal | Duración total de ejecución p95, tracing | Latencia del check p95, criterio del observador | Retraso del programador p95 |
|---|---:|---:|---:|
| 01 | 506.21 ms | 397.80 ms | 428.24 ms |
| 03 | 525.70 ms | 441.50 ms | 406.74 ms |

El retraso se mide desde la hora programada hasta el inicio real; no es el tiempo que tarda el DVR en responder. La duración total de la ejecución y la latencia propia del check también tienen puntos de medición distintos. No se comparan entre sí como si fueran la misma variable.

Referencia almacenada: p95 de check de 01=1133,75 ms y de 03=555,50 ms, durante la ventana previa de 24 horas. La consulta de las 24 horas inmediatamente anteriores al inicio confirma esos mismos valores. Durante el piloto completo hasta su cierre: 01=397.80 ms, 03=441.50 ms. Las ventanas tienen duraciones distintas: estos resultados descriptivos no sustituyen una comparación controlada por horario/caché.

## Causa comprobada de la reversión

El límite protegido de 03 es min(2000 ms, 555,50×1,25)=**694,375 ms**. Se aplica al p95 móvil de las últimas dos horas, con mínimo de 20 checks, no al p95 de todo el piloto.

Se observaron **24 checks** en la última ventana móvil y un p95 de **1018,05 ms**, confirmado por una consulta SQL independiente. Las evaluaciones de las **19:47:02, 19:52:02 y 19:57:02 del 01/12** excedieron ese límite con IDs de checks nuevos. A la tercera, el observador solicitó rollback_required, motivo latency_11, y restauró ambos intervalos mediante sus versiones protegidas.

Dos valores altos presentes en esa ventana fueron **1149 ms a las 18:26:34** y **2290 ms a las 19:46:39**, ambos con category=normal. Los checks nuevos de las 19:51 y 19:56 midieron 141 y 166 ms y también respondieron. Por eso **no son tres timeouts ni tres respuestas lentas consecutivas**: son tres evaluaciones de ventanas solapadas que conservan los valores altos anteriores. No se utilizaron respuestas ISAPI en caché como nuevas lecturas, pero la estadística móvil comparte observaciones entre evaluaciones, por diseño.

El p95 total del piloto de 03 puede ser inferior al baseline y, a la vez, una ventana local exceder el límite; no es una contradicción. La condición programada se cumplió y la protección actuó. El origen de los dos valores altos (DVR, red, endpoint, renovación de caché u otra causa) **no queda demostrado por estos datos agregados**.

## Estabilidad y recursos observados

Se leyeron las 628 muestras de observación, sin truncar el archivo completo: 0 líneas inválidas, sin errores de recopilación registrados ni huecos >90 s. Máxima separación de muestras: 61.095 s. La muestra inicial sin ejecuciones se etiquetó incompleta; no se inventaron percentiles. No debe confundirse ese calentamiento con pérdida de cobertura posterior.

- Pico del p95 global de retraso en las ventanas del observador: 2.353 s, límite 5 s.
- Mayor retraso individual registrado por esas ventanas: 5.310 s, límite suave 30 s.
- Trabajos pendientes máximos: 1, límite 10.
- Conexiones PostgreSQL observadas: 2–4, límite 8; snapshot actual 3.
- RAM backend observada: 44.97–53.03 MiB; límite del piloto 384 MiB.
- CPU backend máxima entre muestras: 1.98% de un núcleo; límite 15%.
- Duplicados: 0 en el observador y 0 padres duplicados en la consulta global de checks desde el inicio.
- Leases vencidos sin recuperar: 0 observados y 0 actuales.
- Guardián, HTTPS y SQL permanecieron true en las muestras del observador. La cadencia horaria no superó 301,584 s de antigüedad en esas muestras, límite 450 s.
- Cgroups actual no registra OOM/oom_kill; no se midió una carga nueva.

Estas son muestras periódicas, no un perfil continuo de CPU/RAM que descarte picos entre ellas. **No hay evidencia de saturación en las métricas revisadas**, pero no se atribuye automáticamente la latencia a un recurso o al propio DVR.

Tras la reversión el observador dejó de recopilar, conforme a su estado de cierre. La continuidad posterior se acredita por checks/tracing/estado actual de servicios; no existe en este archivo una observación de recursos minuto a minuto durante las 13 horas posteriores.

## Comparación con objetivos y recomendación

| Objetivo | Resultado |
|---|---|
| Diagnóstico general cada cinco minutos | Cumplido durante 10 h 27 min: separaciones medias 300,310 s. |
| Consultas reales, sin duplicados ni omisiones | Cumplido en el tramo observado para ambos DVR. |
| Relojes y carga general protegidos | Sin degradación detectada por los límites revisados. |
| Sin superar criterios de rendimiento | **No cumplido:** límite móvil de latencia de 03 superado en tres evaluaciones. |
| Reversión individual protegida ante degradación | **Ejecutada automáticamente**, ambos a 900 s, sin conflictos registrados. |
| Ventana completa de 24 horas a cinco minutos | **No cumplida.** Estado observationComplete=false. |
| Validar detección/recuperación de fallas reales | No demostrable: no hubo incidencias nuevas/recuperadas en esos dos equipos. |

El motor y la reversión funcionaron según los controles, pero **no corresponde aprobar todavía una ampliación ni afirmar que el piloto sigue a cinco minutos**. Ambos DVR continúan operando a quince minutos. Recomiendo revisar por separado la causa de los valores altos y la comparabilidad del umbral de una baseline de 24 h frente a ventanas móviles de 24 checks; no elevar umbrales ni reactivar el piloto sin una propuesta validada y nueva autorización.

## Alcance de las operaciones de esta auditoría

Acceso SSH autenticado por el método previamente autorizado; se ejecutó únicamente código de lectura y SQL bajo rol de backup no superusuario y transacciones READ ONLY. No se invocó runner --once/--activate/--check, endpoints administrativos, consultas ISAPI, systemctl start/stop/restart ni escritura de configuración o datos. Se cerró la conexión y el intermediario de autenticación al terminar la recolección.

La primera recolección tuvo una limitación del parser local de salida SQL: algunos agregados JSON de varias líneas no se incorporaron al resultado. La transacción fue de lectura y concluyó sin errores; se repitió la consulta tras corregir el decodificador para aceptar JSON multilínea. El informe usa la segunda recolección completa, con sus diez secciones verificadas. No se alteraron consultas ni registros para lograr otro resultado.

Evidencia: EVIDENCIA.json, SUPLEMENTO.json, CADENCIAS.csv, RESULTADO.json y recibos originales de SSH. Los scripts audit.py y supplement.py se ejecutaron desde memoria por SSH, sin instalarse en Ubuntu. No se almacenaron contraseñas, tokens administrativos ni cuerpos de respuestas DVR en el informe.

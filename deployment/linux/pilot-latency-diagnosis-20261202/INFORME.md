# Diagnóstico de la reversión del piloto 01/03

Fecha: 02/12/2026. Todos los horarios de este informe están expresados en Paraguay (UTC−03:00).

**Conclusión: el observador aplicó correctamente la política configurada. Hubo dos picos reales de duración en operaciones de almacenamiento del DVR 03, pero no se demostró una degradación sostenida ni saturación del servidor. El criterio contó tres ventanas móviles desfavorables que conservaban esos mismos picos; no fueron tres respuestas lentas consecutivas. Conviene revisar ese criterio antes de repetir el piloto, sin debilitar las comprobaciones de seguridad. No se cambió ningún límite ni intervalo.**

## Alcance y evidencia

Se analizaron el plan efectivamente instalado, las 628 muestras del observador, su estado durable, las métricas y el código del mecanismo de decisión. Se completó una extracción SQL de lectura de 552 diagnósticos generales históricos de los DVR ID 5 y 11, con tiempos de operaciones y métricas de caché. La cuenta SQL utilizada fue no superusuario, con transacción de solo lectura. No se ejecutaron nuevas consultas a DVR, acciones del runner, cambios SQL, reinicios ni instalaciones. La sesión de autenticación se cerró al terminar.

El corte histórico es el **02/12 a las 08:57:57.254564**. La extracción complementaria se realizó a las 09:09:58.857109, manteniendo ese corte. No se atribuye a esta auditoría información posterior. Los antecedentes completos de servicios, recursos y resultados están en `../pilot-readonly-review-20261202/`.

El piloto comenzó el **01/12 a las 09:30:00.767** y se cerró automáticamente a las **19:57:02.115**: duró **10 h 27 min 1,348 s**, no 24 horas. Estado registrado: `completed_restored`, motivo `rollback_required / latency_11`, sin conflictos de reversión. Al corte, ambos DVR seguían habilitados a **900 segundos (15 minutos)**. Esta investigación no produjo esa reversión.

## De dónde provienen los 694 ms

La función `evaluate` de `../five-minute-pilot-0103-20261128/decision.cjs` calcula por dispositivo:

```text
límite = min(2000 ms, p95 de referencia × 1,25)
```

El instalador `../pilot-operational-20261130/install-observer.py` refrescó las referencias antes de instalar el observador. Por eso debe usarse el PLAN efectivamente instalado, conservado en `EVIDENCIA.json` de la revisión anterior, y no las referencias del borrador inicial de noviembre.

| Sucursal / ID | Comprobaciones de referencia | p95 de referencia | Límite efectivo |
|---|---:|---:|---:|
| 01 / 5 | 96 | 1133,75 ms | 1417,1875 ms |
| 03 / 11 | 95 | 555,50 ms | **694,375 ms** |

La referencia corresponde al **30/11 08:44:49.238517–01/12 08:44:49.238517**. Son diagnósticos generales finalizados. Se reprodujeron ambos percentiles desde las filas históricas. El pequeño residuo decimal de punto flotante no explica la reversión.

**694 ms es un límite relativo de la política del piloto**. No representa el máximo de capacidad de Ubuntu, un timeout de red, un indicador de falla HDD ni el intervalo del diagnóstico. Las referencias y, por tanto, los límites de ambas sucursales son distintos.

## Cómo se calculó el p95

La consulta de `ops.cjs` utiliza las últimas dos horas desde el inicio del piloto, seleccionando diagnósticos `automatic_isapi`, iniciados dentro de la ventana y finalizados antes del corte de cada muestra. Calcula `percentile_cont(0.95)` sobre `checks.latency_ms`. Exige al menos 20 comprobaciones antes de evaluar ese criterio.

En la última ventana de 03 había 24 valores ordenados, en milisegundos:

```text
127 129 133 141 143 147 149 150 156 159 160 161
166 170 170 187 194 206 212 255 270 276 1149 2290
```

El índice continuo es `(24−1)×0,95 = 21,85`, contando desde cero. Se interpola entre el valor 22 (276 ms) y el 23 (1149 ms):

```text
p95 = 276 + 0,85 × (1149−276) = 1018,05 ms
```

El cálculo coincide con PostgreSQL. **No hay un error aritmético del percentil.** Dos de 24 lecturas superaban el límite relativo (8,33 %); las otras 22 tardaban como máximo 276 ms. Cambiar a percentil por rango más cercano daría 1149 ms, por lo que tampoco resolvería la sensibilidad.

## Las tres evaluaciones que provocaron la reversión

| Fecha 01/12, Paraguay | Último check nuevo | Latencia de ese check | Muestras / p95 móvil | Confirmaciones | Decisión |
|---|---|---:|---|---:|---|
| 19:47:02.092 | 1471496 | **2290 ms** | 24 / 1018,05 ms | 1 | Observar |
| 19:52:02.177 | 1471740 | **141 ms** | 24 / 1018,05 ms | 2 | Observar |
| 19:57:02.115 | 1471962 | **166 ms** | 24 / 1018,05 ms | 3 | Revertir: `latency_11` |

El observador no incrementó las confirmaciones cada minuto reutilizando el mismo identificador: hubo tres checks nuevos. Sin embargo, el indicador que confirmó fue el p95 móvil, no la lentitud del nuevo check. Las ventanas conservaron los dos picos anteriores y el mismo p95, aunque las dos nuevas consultas ya fueran rápidas. **Tres ventanas solapadas no constituyen tres episodios lentos independientes.**

La reversión de ambos DVR responde al alcance conjunto del piloto. La causa registrada fue únicamente `latency_11`; no una falla de latencia del ID 5.

## Dónde ocurrió la lentitud

Las operaciones de los dos picos que permanecían en la ventana fueron:

| Inicio del check, 01/12 | ID | Latencia del check | Operación de canales | Operación Storage | Retraso del scheduler |
|---|---|---:|---:|---:|---:|
| 18:26:34.383 | 1467223 | 1149 ms | 46 ms | **1057 ms** | 327,742 ms |
| 19:46:39.370 | 1471496 | 2290 ms | 61 ms | **2092 ms** | 442,395 ms |

Rutas: `/ISAPI/System/Video/inputs/channels` y `/ISAPI/ContentMgmt/Storage`. Ambas operaciones finalizaron con categoría normal. En los dos casos la caché estaba caliente: identidad reutilizada, ruta preferida y eventos incompatibles omitidos. Hubo dos operaciones lógicas y cuatro intercambios HTTP informados, sin incremento de consultas por renovación de identidad o compatibilidad.

La siguiente comprobación tardó 141 ms, con Storage de 48 ms; la posterior, 166 ms, también con Storage de 48 ms. El tercer check de 03 que superó 694,375 ms durante todo el piloto ocurrió a las 10:41:07.215, duró 1200 ms y concentró 1109 ms en canales. Ya estaba fuera de la ventana que disparó la reversión.

**Límite de atribución:** el tiempo de cada operación lógica incluye el transporte protegido y sus precondiciones, autorizaciones SQL, acceso a credenciales, intercambio Digest, respuesta y procesamiento. No hay desglose independiente suficiente para atribuir los 1057/2092 ms exclusivamente a red, conexión, disco físico o procesamiento interno del DVR. Una respuesta Storage lenta con estado normal no demuestra una falla de HDD.

Tampoco debe confundirse el retraso del scheduler con la duración del check. `checks.latency_ms` mide el tramo propio del diagnóstico; la trazabilidad del worker incluye un tramo más amplio. En esos dos checks, la duración total trazada fue 1225,837 y 2450,946 ms respectivamente, separada de los retrasos de cola indicados.

## Comparación de ambas sucursales

| Sucursal | Etapa | Cantidad | Media | p50 | p95 | Máximo | Timeouts |
|---|---|---:|---:|---:|---:|---:|---:|
| 01 | Referencia, 24 h | 96 | 279,98 ms | 142 ms | 1133,75 ms | 4040 ms | 1 |
| 01 | Piloto, 10 h 27 min | 125 | 214,17 ms | 139 ms | 397,80 ms | 2193 ms | 0 |
| 01 | Después de revertir, hasta el corte | 52 | 299,81 ms | 159 ms | 1170,70 ms | 2641 ms | 0 |
| 03 | Referencia, 24 h | 95 | 263,20 ms | 175 ms | 555,50 ms | 2325 ms | 0 |
| 03 | Piloto, 10 h 27 min | 126 | 231,09 ms | 160 ms | 441,50 ms | 2290 ms | 0 |
| 03 | Después de revertir, hasta el corte | 52 | 222,40 ms | 163 ms | 447,90 ms | 1231 ms | 0 |

El p95 global de 03 durante el piloto fue aproximadamente 20,5 % menor que su referencia. En la referencia ya existían lecturas de 2325 y 2227 ms. Eso no elimina el empeoramiento puntual de las últimas dos horas, pero impide afirmar que 2290 ms sea un comportamiento nuevo o una regresión sostenida causada por los cinco minutos.

Cambiar la frecuencia también modifica la proporción de caché caliente/fría. Comparando únicamente el perfil completamente caliente:

| Sucursal | Referencia: cantidad / p95 | Piloto: cantidad / p95 |
|---|---|---|
| 01 | 70 / 358,85 ms | 115 / 394,80 ms |
| 03 | 67 / 605,50 ms | 114 / 417,20 ms |

La comparación por perfil tampoco demuestra deterioro sostenido de 03. No se mezclan estos subconjuntos con renovaciones de identidad para presentar una mejora causal concluyente.

En las mismas horas del día anterior, 03 tuvo 41 checks y p95 de 518 ms, frente a 126 y 441,50 ms durante el piloto. En las dos horas finales, el día anterior tuvo solo ocho muestras y p95 de 553,05 ms, frente a 24 y 1018,05 ms. Hay un empeoramiento de cola de distribución en ese tramo, pero las poblaciones son pequeñas, de distinto tamaño y no completamente controladas por caché ni red.

El mayor p95 móvil de 01 fue 1030,90 ms, parecido al pico de 03 (1018,05 ms), pero inferior a su propio límite de 1417,1875 ms. La diferencia en la decisión también depende de las referencias individuales; no procede asignar a 03 el límite de 01 sin justificarlo.

## Estabilidad observada

Durante el tramo activo hubo 125 y 126 diagnósticos generales, sin timeouts ni omisiones, con consultas reales y comunicación autenticada. La separación media fue 300,310 s; los máximos fueron 301,318 s y 301,291 s. No se produjo acumulación que rompiera la cadencia de cinco minutos.

Las 628 muestras tuvieron una separación máxima de 61,095 s, sin errores de recopilación ni huecos superiores a 90 s. Se observaron como máximos: una tarea pendiente, cuatro conexiones PostgreSQL, unos 53,03 MiB de memoria del backend y aproximadamente 1,98 % de un núcleo de CPU. El retraso global máximo informado fue 5309,802 ms; no es duración ISAPI. No se detectaron duplicados ni leases vencidos. HTTPS, PostgreSQL y guardián permanecieron satisfactorios en las muestras. Los indicadores de recursos muestreados no excluyen picos breves entre muestras.

No hubo incidencias nuevas ni recuperadas en estos dos dispositivos. Persistieron canales no verificables: seis en 01 y uno en 03. Ese estado parcial no es una falla de transporte ni se convierte en señal normal por esta evaluación.

## Reproducción y simulaciones aisladas

`node deployment/linux/pilot-latency-diagnosis-20261202/analyze.cjs` reproduce sin red ni SQL:

- Las **628 decisiones** registradas, usando la función original y el plan instalado.
- Las **1256 ventanas por dispositivo**, reconstruyendo cantidad, último identificador y p95 desde las filas históricas.
- Los percentiles de referencia y la interpolación exacta de 1018,05 ms.
- La coincidencia SHA-256 del código de decisión con el manifiesto del artefacto del observador r3.

Para la reproducción de decisiones se utilizan fixtures locales con banderas de alcance y seguridad verdaderas. No son nuevas atestaciones ni sustituyen las verificaciones reales del servidor. Las evidencias operativas de seguridad siguen siendo las muestras originales.

Simulaciones sobre copias de parámetros, sin cambiar archivos operativos:

| Variante | Resultado en el tramo realmente observado |
|---|---|
| Factor 1,25 y ventana 2 h, originales | Reproduce la reversión a las 19:57:02.115 |
| Factor 1,50, misma ventana | También revierte a la misma hora |
| Factor 2,00, misma ventana | No dispara antes del cierre real |
| Factor 1,25, ventana 4 h | No dispara antes del cierre real |

**Estas variantes no validan una configuración nueva ni una operación de 24 horas.** Después de la reversión no existe evidencia de cómo habría evolucionado el piloto manteniendo cinco minutos. Los datos posteriores a 15 minutos no pueden usarse como si ese escenario hubiera continuado.

## Recomendaciones, sin aplicar cambios

1. Separar advertencia de degradación relativa de una condición de reversión por rendimiento sostenido. Mantener intactas las paradas críticas por seguridad, integridad, HTTPS, guardián o pérdida de control del scheduler.
2. Revisar la confirmación del p95: exigir evidencia nueva de lentitud o bloques nuevos suficientes, evitando tratar la permanencia de los mismos valores extremos como tres confirmaciones independientes. Conservar todos los picos reales en las métricas; no descartarlos para aprobar el piloto.
3. Calibrar referencia, tamaño de muestra, tolerancia relativa y límite absoluto por dispositivo y perfil de consulta. Con 24 muestras, el p95 depende fuertemente de dos observaciones. Aumentar ventana o muestra estabiliza la estimación, pero retrasa la detección; debe ensayarse ese compromiso antes de fijar valores.
4. Mantener indicadores independientes de cadencia, errores, timeouts, cola y conexiones para decidir si existe una degradación con impacto operativo. Un pico de dos segundos sin retraso del siguiente ciclo requiere una interpretación distinta de una cola creciente.
5. Añadir, en una futura implementación autorizada, tiempos de fases sobre las mismas consultas: espera de pool/autorización, conexión, Digest, recepción y procesamiento. No serían consultas nuevas al DVR ni deben registrar secretos.
6. Evaluar reversión individual ante un problema local de rendimiento y reversión conjunta ante problemas globales. Cualquier cambio debe conservar `If-Match`, detección de conflictos administrativos y recuperación tras reinicio.
7. Repetir simulaciones con picos aislados, degradación sostenida, caída masiva, cachés frías y recuperaciones antes de proponer otra activación. No hay evidencia para aumentar concurrencia ni ampliar el piloto globalmente.

**Dictamen:** revisar el criterio de reversión está justificado. No está justificado afirmar que el servidor se saturó, que el disco falló o que el cálculo del p95 es erróneo. La causa profunda de las dos operaciones Storage lentas sigue sin demostrarse. Ambos DVR permanecen a 15 minutos; no se reactivó el piloto ni se modificaron Ubuntu, PostgreSQL, Windows, intervalos, límites o incidencias.

## Archivos de esta investigación

- `TIMINGS.json`: extracción histórica limitada a tiempos y metadatos técnicos autorizados, sin cuerpos XML ni credenciales.
- `collect.py`: consulta de lectura empleada para obtenerla.
- `analyze.cjs`: reconstrucción y simulaciones locales reproducibles.
- `ANALISIS.json`, `EVALUACIONES.csv`, `COMPARACION.csv`: resultados detallados.
- Recibos de extracción y cierre de autenticación, con sus hashes en `SHA256SUMS.txt`.

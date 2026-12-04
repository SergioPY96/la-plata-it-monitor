# Auditoría de diagnóstico DVR cada cinco minutos después de Fase 1.1

**28/11/2026, Paraguay. Investigación de solo lectura.** Se accedió directamente por SSH, con comprobación estricta del host y autenticación interactiva sin guardar contraseñas. No se ejecutaron diagnósticos ni consultas a DVR; no se cambió Ubuntu, PostgreSQL, Windows, intervalos o incidencias. Solo se crearon evidencias y simulaciones locales.

**Dictamen:** existe margen para preparar un piloto progresivo a cinco minutos conservando los dos cupos. **No está aprobada una aplicación global hoy:** falta el comprobante nativo vigente exigido por el código y hay equipos con timeouts que deben tratarse por separado. Fase 1.1 mejora robustez y trazabilidad; no demuestra que haya desaparecido la causa de latencia del piloto anterior.

## 1. Lectura actual y procedencia

Ventana analizada: **27/11/2026 08:56:02,893 → 28/11/2026 08:56:02,893**, Paraguay, 24 horas completas. Captura inicial a las 08:56:02; suplemento a las 08:57:42, con la misma ventana fija. Las fotografías de recursos/configuración son del instante de cada captura, no una serie continua diaria.

- Release real: `20261126T210558Z-ba71ac20`, revisión **36**, **`6.5.42-monitoring-phase1.1`**, con esquema aditivo 020 y trazas `monitoring_executions` operativas.
- Se leyeron hashes instalados de seis módulos y se compararon con los archivos locales: **6/6 coinciden**. El programador real es `backend/src/monitoring/service.js`.
- Programador SHA-256: `c2f421e62b221eb7ab5caa8f52d998a50d03d8157be6fc82b455482f583eb145`.
- Configuración global SHA-256: `31d987b09de1b5dd890f3e10d8702e764119e380cf09a9afb848ce4ad6260719`.
- SQL mediante `psql -X`, transacciones **READ ONLY**, `ROLLBACK`, statement timeout 15 s, lock timeout 1 s y sin paralelismo de consulta. No se creó ningún archivo remoto ni se invocaron APIs administrativas.
- `EVIDENCIA.json` y `SUPLEMENTO.json`: cero errores de recolección y cero solicitudes a DVR. No contienen credenciales, cabeceras ni cuerpos ISAPI.

## 2. Intervalos de los 63 DVR

**63 registrados, activos y habilitados, con sus sucursales habilitadas. Control global activo.**

| Grupo | DVR | General configurado | Separación media observada por DVR | Separación máxima del grupo |
|---|---:|---:|---:|---:|
| Sucursales **07, 17 y 35** | 3 | **300 s / 5 min** | 300,305–300,357 s | 302,463 s |
| Los otros registrados, incluidos **01–05** | 60 | **900 s / 15 min** | 900,904–901,009 s | 905,012 s |

Detalle individual completo en [INTERVALOS.md](INTERVALOS.md) y [INTERVALOS.csv](INTERVALOS.csv): sucursal, ID, configuración, cantidad de checks, separaciones reales, latencia, errores y timeouts. No se asumió que el piloto 01–05 siguiera habilitado.

Las agendas horarias siguen a **300 s**. Grabaciones automáticas siguen habilitadas únicamente en **08 y 65**, a **3.600 s**; no se ampliaron ni redujeron. La computadora TCP conserva 900 s. El refresco visual de Windows sigue siendo independiente de los diagnósticos.

### Configuración individual

`monitoringInput` admite enteros de 60 a 86.400 s; por ello **300 s está permitido**. La operación individual exige autorización administrativa, confirmación `CONFIGURE_MONITORING` y validación del destino/credenciales cuando se habilita. No modifica relojes ni grabaciones.

En un equipo ya configurado, `configureDevice` conserva su próximo vencimiento y lease: el cambio no provoca inmediatamente una consulta. Los ciclos posteriores usan el intervalo nuevo. Permitir un valor no certifica capacidad para aplicarlo a todos.

### Configuración global

**El módulo global sí está instalado en este release**, a diferencia de las auditorías anteriores al despliegue de Fase 1.1. Admite **300, 600 y 900 s**, previsualización de alcance, confirmación, lotes de hasta cinco separados por un minuto, pausa por backlog y reversión con detección de conflictos.

No es una preferencia heredable por futuros registros: captura los DVR habilitados existentes de la operación. Un equipo nuevo conserva el valor predeterminado de 900 s hasta una configuración explícita. El alcance también puede incluir DVR configurados con TCP/ICMP compatibles; hoy los 63 auditados usan ISAPI.

**Bloqueo comprobado:** el proceso activo no tiene configurado `GLOBAL_INTERVAL_CAPACITY_FILE`. Por tanto `nativeIntervalCapacity()` devuelve false y `preview.capacity.can_apply` no puede autorizar el cambio global. No se llamó al POST de previsualización/aplicación ni se creó un recibo para eludir el control.

El comprobante exige, entre otros: Linux/Node 24/PostgreSQL 16, ≥65 DVR simulados, ≥1 h de ensayo aislado, dos cupos, código/host coincidentes, archivo y ancestros protegidos por root, antigüedad ≤24 h, cola final vacía, pendientes máximos ≤10, p95 de retraso ≤30 s y máximo ≤60 s. Fase 1.1 no elimina este requisito. Las simulaciones de este informe **no son ese comprobante**.

## 3. Qué ejecuta un diagnóstico general

Un trabajo `diagnostic` del DVR con método ISAPI llama una vez a `diagnosticService.run` → `runHikvisionDiagnostic`. Esa ejecución consulta y normaliza **comunicación autenticada, señal de los canales y HDD/almacenamiento**. **No son tres trabajos del programador ni una consulta por cámara.**

Dentro del mismo trabajo pueden existir varias solicitudes: ruta moderna/legacy de canales, alternativas de almacenamiento, identidad y eventos HDD según compatibilidad. La caché reutiliza identidad durante una hora y decisiones de compatibilidad durante seis; señal y HDD se consultan frescos. Una identidad almacenada no confirma autenticación de ese ciclo.

Si falla conexión/autenticación o una función no es compatible, pueden quedar componentes sin comprobar. Completar el trabajo o recibir HTTP200 no certifica cámaras/HDD normales. El DVR no se modifica.

| Función | Trabajo independiente | Concurrencia compartida |
|---|---|---|
| Comunicación + cámaras + HDD | **Un general**, con varias operaciones internas | Dos cupos globales y exclusión por DVR |
| Fecha/hora | Sí, cada cinco minutos | Los mismos dos cupos |
| Grabaciones | Sí, cada hora en 08/65 | Mismos cupos y además un carril único de grabaciones |
| TCP/ICMP de otros equipos | Sí, según su configuración | Los mismos cupos |
| Refresco de Windows | Lectura de resultados guardados, nominal 30 s | No genera trabajo ISAPI |

## 4. Despachador y comportamiento real

Fase 1.1 prepara hasta dos intentos de reclamo por tick, libera la reconciliación de inventario del lock global, registra la ejecución, recupera leases y rearma a cinco segundos los trabajos que no llegaron a guardar un check. Estos cinco segundos **no son una confirmación rápida de falla de DVR**.

Se conserva el heartbeat de un segundo y **PostgreSQL mantiene `next_dispatch_at = now()+1 s` por reclamo**. El techo nominal continúa en **3.600 inicios/h**, no 7.200. Dos cupos son capacidad simultánea, no dos procesos worker nuevos. `FOR UPDATE`, `SKIP LOCKED`, tokens y leases evitan duplicar el reclamo; un DVR no tiene dos tareas automáticas simultáneas.

### Todas las trazas reclamadas de las 24 horas

| Trabajo | Terminados | Retraso p95 | Retraso máximo | Ejecución media | Ejecución p95 | Ejecución máxima |
|---|---:|---:|---:|---:|---:|---:|
| General ISAPI + TCP | 6.712 | **1,030 s** | 5,029 s | 0,414 s | 0,929 s | 12,708 s |
| Reloj | 18.130 | **0,432 s** | 5,458 s | 0,255 s | 0,382 s | 6,880 s |
| Grabaciones | 48 | **1,781 s** | 2,691 s | 4,870 s | 13,040 s | 21,868 s |

**Retraso:** horario programado → inicio real. **Ejecución:** inicio → fin del trabajo, incluyendo consultas y procesamiento/persistencia. La latencia del check es otra medida: los 6.616 generales ISAPI tienen media 331,05 ms y p95 876,25 ms. No se confunde un timeout HTTP de cuatro segundos con cuatro segundos de espera de cola.

- **24.890 trabajos terminados**, sin pendientes terminales, abandonados, errores del despachador ni leases recuperados por expiración en la ventana. No hubo una recuperación real de lease que permita medir su eficacia en este tramo.
- Cero tokens duplicados y cero resultados padre duplicados. Concurrencia máxima de ejecuciones registrada: **2**.
- Fotografía posterior: cero pendientes vencidos elegibles, cero leases vencidos y un trabajo en curso. No es una serie histórica continua de longitud de cola; las demoras de las trazas sí cubren los trabajos reclamados de todo el día.
- **110 checks generales con status error, 97 por timeout**. Que un trabajo termine no significa que el dispositivo haya respondido correctamente.
- Grabaciones: 24 timeouts, todos del 08; el 65 no tuvo timeouts. No se infiere fallo físico de grabación ni se aumenta su presupuesto.

### Recursos y guardián

Backend activo/habilitado, mismo PID en ambas lecturas; guardián y timer de respaldo activos. En journal del guardián: 1.138 finalizaciones y ninguna coincidencia de fallo en el filtro de esta ventana. Los logs PostgreSQL legibles no registran las categorías filtradas de exceso de conexiones, timeout SQL, deadlock, FATAL/PANIC en el tramo. No se exportaron textos SQL ni mensajes completos.

Fotografía: unas **3 conexiones** a la base, ninguna idle in transaction; `max_connections=100` intacto. El conteo incluye la conexión de auditoría. RAM del backend ~64,5 MiB, pico ~87,9 MiB desde el arranque; límite 512 MiB, 128 tareas, cuota **25% de un núcleo**. Host con ~2,99 GiB disponibles y carga 0,18/0,14/0,17. Hay ~224 KiB de swap ocupado; una fotografía no demuestra tendencia.

La suma de duraciones reales ocupa **4,42% de los dos cupos** durante la ventana. **No es consumo CPU** y no incluye trabajo previo al inicio trazado. No hay serie continua de CPU/RAM/I/O de 24 horas; no se inventan p95 de recursos. La muestra de CPU entre lecturas dura menos de un segundo y no se usa para certificar capacidad.

La observación original de Fase 1.1 ya figura cerrada automáticamente a **27/11 18:07:00,694**, Paraguay, con `completed=true`; su timer está inactivo/deshabilitado. Sus 98 muestras pertenecen a **26/11 18:06:59 → 27/11 18:06:59**, no a toda la ventana reciente de este informe. No se sumaron sus contadores como si fueran incrementos.

## 5. Capacidad estimada a cinco minutos

Se conservan relojes a 300 s, grabaciones solo de 08/65 a 3.600 s y TCP a 900 s.

| Escenario | General/h | Reloj/h | Grabaciones/h | TCP/h | Total/h | Techo de admisión utilizado |
|---|---:|---:|---:|---:|---:|---:|
| Actual, 63 DVR | 276 | 756 | 2 | 4 | **1.038** | 28,83% |
| Piloto únicamente 01 y 03 a 5 min | 292 | 756 | 2 | 4 | **1.054** | 29,28% |
| Hipótesis 01–05 a 5 min | 316 | 756 | 2 | 4 | **1.078** | 29,94% |
| Los 63 generales a 5 min | 756 | 756 | 2 | 4 | **1.518** | **42,17%** |
| Futuro 65 generales a 5 min | 780 | 780 | 2 | 4 | **1.566** | 43,50% |

Los 63 añadirían **480 trabajos/h, +46,24%** sobre la carga nominal total actual. El general de cada DVR que pase de 15 a 5 triplica su frecuencia; no triplica todo el tráfico del servidor porque relojes y grabaciones no cambian.

El general guarda actualmente unas **2,30 operaciones internas en `attempts` por diagnóstico**. El transporte registra aproximadamente **4,50 solicitudes físicas ISAPI por general**, contando Digest. La categoría de trazas diagnostic también incluye 96 sondas TCP: se descontaron antes de calcular esta media HTTP. Los nombres `http_requests` del suplemento no deben interpretarse sin esa corrección.

Proyección con las medias observadas: ~**2.764 intercambios ISAPI/h actuales → 4.926/h** para 63 generales a cinco minutos; las operaciones internas contabilizadas pasan de ~1.399 a ~2.503/h. Son estimaciones, no solicitudes ejecutadas por esta auditoría. `attempts` puede agrupar búsquedas internas de un componente; el contador físico es distinto. No se midieron bytes de respuesta ni tráfico de otros clientes, y una renovación fría o un firmware nuevo puede cambiar estos costes.

### Once simulaciones aisladas de 24 horas virtuales

`analyze.cjs` no importa el backend, abre conexiones ni ejecuta diagnósticos. Usa medias guardadas por dispositivo +200 ms hipotéticos de preparación y una duración p95 cada veinte trabajos; conserva admisión de un segundo, dos cupos, exclusión por DVR y un carril de grabaciones. Los tiempos están cuantizados a un segundo: los p95 de retraso cero en escenarios normales son del modelo, **no una predicción de cola real cero**.

| Escenario | Ocupación modelada de cupos | Pendientes máximos | Reloj p95 / máximo de retraso | Máxima separación general |
|---|---:|---:|---:|---:|
| Actual | 6,33% | 2 | 0 / 1,90 s | 900 s |
| Piloto 01/03 | 6,43% | 2 | 0 / 1,90 s | 900 s en el conjunto mixto |
| Los 63 a 5 min | **10,15%** | 2 | 0 / 1,90 s | 300 s |
| Los 65 a 5 min | 10,46% | 2 | 0 / 0,92 s | 300 s |
| 10 lentos a sus plazos +5 sin respuesta | **66,18%** | 31 | 0 / 71,38 s | 304 s tras el arranque distribuido |
| Todos con respuesta de 4 s o su duración observada si es mayor | **83,94%** | 12 | 23 / 29 s | 328 s |
| Todos agotan 20/10/45 s | **95,01%** | 97 | **757 / 761 s** | **1.059 s** |
| Arranque sincronizado | 10,15% | 129 | 0 / 126 s | 304 s después del drenaje inicial |
| Interrupción SQL sintética de 60 s | 10,15% | 26 | 0 / 57 s | 357 s |
| Dos búsquedas manuales ocupan cupos 120 s | 10,15% | 48 | 0 / 47 s | 438 s; reloj máximo 451 s |

El escenario manual modela rearme de `busy` a cinco segundos: evita perder un ciclo completo como antes, pero **no elimina el impacto**. Hubo 114 reintentos de tareas, no de autenticación ISAPI. La interrupción SQL solo conserva vencimientos durante una pausa; no reproduce todas las transacciones/reconexiones PostgreSQL. Todas las simulaciones respetaron dos cupos, un trabajo por DVR y un carril de grabaciones, sin duplicados.

El escenario de plazos completos terminó con 89 agendas pendientes y frecuencias incumplidas: **rechaza una garantía de cinco minutos durante fallas masivas prolongadas**. Que la utilización realizada sea 95% no representa demanda satisfecha: el rearme desde el reclamo reduce la cantidad ejecutada cuando hay saturación. No se recomienda elevar concurrencia para forzar cumplimiento.

El presupuesto no incluye habilitar grabaciones en los otros 61 DVR ni sumar todos los equipos futuros. Esas incorporaciones requieren otra evaluación. La simulación no certifica CPU, cgroups, I/O, firmware, Digest ni un arranque en frío real.

## 6. Piloto anterior: qué se solucionó y qué sigue pendiente

El piloto 01–05 **sí se ejecutó** el 16/11: aplicación a las 11:08:03,927; supervisor en reversión a las 11:36:25,837 y restauración de los cinco intervalos a 900 s a las **11:36:30,063**. La auditoría actual confirmó de nuevo sus registros administrativos y `WATCH-STATUS=reverted`.

Las tres muestras finales tuvieron p95 **2.217, 2.119,4 y 2.119,4 ms**, superiores al umbral conservador de 2.000 ms; cero pendientes/vencidos y separación horaria ~301,295 s. **La causa demostrada de reversión fue el criterio de latencia, no saturación del servidor.** No completó 24 horas.

Fase 1.1 corrige cooldown autoextendido, reduce secciones críticas, comparte/limita conexiones, reintenta trabajos sin check y añade trazas de reclamo/inicio/fin. La lectura reciente ya no muestra saltos generales de 31 min 52 s: máximo 905,012 s para los DVR de 900 s. Pero es otra ventana y otras condiciones; no demuestra causalidad exclusiva ni que todo problema de red desapareció.

Estado reciente de la cohorte anterior:

| Sucursal | Checks generales | p95 del check | Timeouts | Resultado para un nuevo piloto |
|---|---:|---:|---:|---|
| 01 | 96 | 468,5 ms | 0 | Candidato |
| **02** | 95 | **4.042 ms** | **6** | Investigar antes de incluir |
| 03 | 95 | 484,6 ms | 0 | Candidato |
| 04 | 96 | 449 ms | 0 | Siguiente lote candidato |
| 05 | 96 | 451,25 ms | 0 | Siguiente lote candidato |

El 02 sigue por encima del umbral previo **incluso a 15 minutos**. También hay timeouts generales en 06, 27, 28, 44, 47 y 56; 47 tuvo 21/96 y 56 64/96, con 77 errores totales en 56. No se atribuyen al despachador sin prueba, ni se abre tráfico adicional para investigarlos. Grabaciones 08 mantiene su problema separado. **No relajar umbrales ni incluir todos los equipos problemáticos para declarar éxito.**

## 7. Tiempo de detección, confirmación y recuperación

Para la regla ordinaria de dos observaciones válidas consecutivas, con intervalo I y una falla persistente:

| General | Primera observación tras la falla | Confirmación/apertura | Recuperación con dos éxitos nuevos |
|---|---|---|---|
| Cada 15 min | 0–15 min | **15–30 min** | **15–30 min** desde recuperación verificable |
| Cada 5 min | 0–5 min | **5–10 min** | **5–10 min** desde recuperación verificable |

Añadir retraso del programador, tiempo de lectura/persistencia y el siguiente refresco satisfactorio de Windows (nominal hasta 30 s). Con fase de falla aleatoria, confirmación típica ~22,5 min frente a ~7,5 min. **No son SLA ni el máximo bajo saturación.** No hay segunda lectura automática prioritaria a 20 s tras una falla guardada.

Esto aplica a pérdida de comunicación confirmable, pérdida de señal explícita y estado HDD confirmado. Autenticación rechazada, canal PAL ambiguo, timeout de un componente o incompatibilidad pueden dejar evidencia desconocida y romper confirmaciones; reducir el intervalo no hace verificable un endpoint que no aporta señal. Un DVR sin comunicación no prueba por sí solo corte eléctrico.

Los eventos HDD explícitos tienen su propia regla: un evento de fallo auténtico puede abrir evidencia inmediatamente al recuperarse en una consulta; su recuperación exige evidencia del evento y estados normales, no solo dos `HDD=ok`. Las grabaciones conservan su umbral, política de movimiento y ciclo horario; **no pasan a detectarse en cinco minutos** al cambiar el general. El detector experimental desarrollado el 28/11 sigue separado y no está desplegado.

## 8. Propuesta de piloto y reversión — sin aplicar

1. Preparar validación nativa aislada con el código instalado exacto, 65 DVR simulados, estados lentos/desconectados y calentamiento/renovación de caché. Para usar el mecanismo global, completar su comprobante protegido y vigente por el procedimiento autorizado; no fabricar un JSON ni omitir el gate.
2. Con autorización posterior, guardar mapa completo de intervalos y vencimientos, versión/hashes y recursos. Comenzar **solo 01 y 03**, manteniendo 07/17/35 y el resto como están. Aumento nominal: **16 trabajos/h**. No incluir 02 hasta explicar sus timeouts actuales.
3. Distribuir vencimientos sin adelantar a todos al mismo instante. Conservar relojes a cinco minutos y grabaciones a una hora. No ejecutar pruebas manuales largas simultáneas durante la observación.
4. Observar al menos **24 h completas por lote**, preferiblemente 48 h, con métricas existentes por DVR/tipo/caché fría-caliente; identificar mantenimiento y períodos sin evidencia. El supervisor propuesto no está instalado ni habilitado por esta auditoría.
5. Si cumple, proponer 04/05 y luego lotes de hasta cinco, excluyendo o investigando equipos problemáticos. Cada ampliación necesita revisión y autorización; no activar automáticamente los 63.

| Criterio propuesto | Continuar | Detener ampliación / revertir último lote |
|---|---|---|
| Integridad/seguridad | Guardián, HTTPS y PostgreSQL sanos; ningún duplicado o check perdido | Cualquier fallo crítico, duplicado o lease vencido sin recuperación |
| Retraso general | p95 ≤5 s, máximo ≤30 s, sin crecimiento sostenido | >30 s o pendientes elegibles >10 en tres muestras de un minuto; investigar cualquier pico >60 s |
| Relojes | Conservar 300 s; separación p95 ≤330 s y máximo ≤360 s | Gap >450 s atribuible al programador o deterioro sostenido |
| Duración por DVR | Conservar criterio previo: p95 ≤2.000 ms y no >25% sobre una base comparable | Tres muestras suficientes que incumplan; no cambiar automáticamente el umbral para aprobar |
| Errores | Sin incremento sostenido por DVR/cohorte, diferenciando red de cola | Aumento >0,5 puntos porcentuales o >2× cuando la base ya sea ≥0,5%, con evidencia suficiente y atribución revisada |
| Grabaciones | Mismos intervalos, límites y cobertura; sin degradación por carga | Nuevos retrasos o errores vinculados al piloto; el timeout conocido de 08 no se oculta como normal |
| Recursos | Sin presión de cuota CPU, memoria <75% de 512 MiB, disponible >1 GiB, sin swap creciente | Cuota sostenidamente saturada, OOM, presión I/O o rechazo de conexiones |
| Incidencias | Dos lecturas frescas donde corresponda; recuperación e historial intactos | Falsa apertura, cierre sin evidencia o cambios de reglas |

Los percentiles de cada DVR deben incluir sus errores/timeouts y una muestra mínima acordada (propuesta: 20 checks por DVR antes de emitir un percentil de aceptación); las alarmas críticas no esperan esa muestra. Un promedio conjunto favorable no compensa un DVR degradado.

**Reversión propuesta:** guardar los valores previos del lote, restaurar únicamente esos valores mediante el mecanismo administrativo existente, verificar conflictos con cambios de otros administradores y redistribuir vencimientos sin abortar innecesariamente trabajos en curso. No cambiar reloj/grabaciones, credenciales, incidencias ni historial. Si se usa la operación global, su reversión integrada conserva modificaciones individuales posteriores; los conflictos se revisan, no se fuerzan.

**Conclusión:** es razonable avanzar a la preparación de un piloto pequeño y medido de cinco minutos. No es necesario subir la concurrencia ni reinstalar infraestructura. **No corresponde cambiar globalmente los 63 hoy**: falta validación nativa vigente y siguen limitaciones de dispositivos, del piloto anterior y de fallas masivas. Esta auditoría no aplica ningún cambio.

## Evidencias y reproducción local

- `EVIDENCIA.json(.gz)`, `SUPLEMENTO.json(.gz)` y comprobantes `TRANSFERENCIA*.json`: lecturas directas del servidor.
- `INTERVALOS.md`, `INTERVALOS.csv`, `ANALISIS.json`: inventario y cálculos completos.
- `SIMULACION.log`, `analyze.cjs`: once escenarios, invariantes de concurrencia y supuestos. Ejecutar localmente `node deployment/linux/five-minute-phase11-audit-20261128/analyze.cjs` no contacta al servidor.
- `collect.py`, `supplement.py` y lanzadores: código de recolección ejecutado por entrada estándar/en RAM, sin instalación remota. El suplemento tiene la ventana fija de esta auditoría; no confundirlo con un monitor permanente.
- `SHA256SUMS.txt`: integridad de los archivos locales. Ningún comprobante concede permisos de despliegue.

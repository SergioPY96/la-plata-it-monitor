# Diagnóstico general cada cinco minutos: auditoría de capacidad

**Fecha: 16/11/2026. Recomendación: ampliar por lotes, sin activar el cambio global todavía.**

Hay margen de capacidad en las condiciones observadas, con dos trabajos simultáneos. La reducción de consultas ISAPI es real. Sin embargo, el piloto 01–05 nunca llegó a ejecutarse y se identificaron dos riesgos: invalidación anticipada de las cachés de seis horas y competencia de las búsquedas manuales largas con el programador. Esta auditoría no constituye una autorización de cambio de intervalos ni una atestación nativa de carga.

## Alcance y restricciones cumplidas

SSH directo autorizado a Ubuntu, consultas a `laplata_monitor_pilot` bajo transacciones explícitas `READ ONLY`, límite de 20 segundos por sentencia y 2 segundos de espera por bloqueos; consultas suplementarias con límites menores. No se leyeron otras bases. Se consultaron unidades, hashes, contadores y journal del monitor; no se exportaron mensajes completos ni secretos.

No se crearon archivos en Ubuntu, no se ejecutaron diagnósticos contra DVR, no se modificaron configuraciones, intervalos, código operativo, PostgreSQL, servicios ni políticas. No se instalaron paquetes, no se ejecutaron migraciones y no hubo push. Las simulaciones y archivos del informe se generaron únicamente en Windows. Se cerró SSH y se invalidó la caché sudo al finalizar.

Fotografía principal: **16/11/2026 09:47:18 de Paraguay**. Comprobación final de conservación: **09:59:02**, mismo día. Todas las fechas de las tablas siguientes corresponden a Paraguay (`America/Asuncion`); los datos originales conservan UTC.

## 1. Ventanas y versiones comparadas

| Ventana completa | Inicio Paraguay | Fin Paraguay | DVR con diagnósticos |
| --- | --- | --- | ---: |
| Antes de la caché | 12/11 15:19:04 | 13/11 15:19:04 | 48 |
| Primeras 24 h de caché | 13/11 15:19:04 | 14/11 15:19:04 | 63, incorporados progresivamente |
| Últimas 24 h disponibles | 15/11 09:47:18 | 16/11 09:47:18 | 63 |

La caché se desplegó el 13/11/2026 a las 15:19:04.665. El backend actual es `6.5.42-clock-local-15m`, revisión 26, release `20261114T134106Z-75815080`; incorpora la optimización ISAPI. **Los hashes de los módulos de caché coinciden con los validados para `6.5.42-isapi-cache`.** Hubo actualizaciones posteriores de otras funciones, por lo que no se atribuye toda diferencia entre ventanas a la caché.

## 2. Consultas, tiempos y fallos reales

La unidad es el **intento lógico ISAPI** de `checks.details.attempts`, no paquetes ni intercambios HTTP Digest. Una consulta lógica puede requerir desafío y respuesta Digest. Las comprobaciones horarias usan otro contrato: que su arreglo `attempts` esté ausente no significa cero solicitudes. Cada lectura horaria implica una consulta fresca al reloj, cuando sus precondiciones lo permiten.

| Diagnóstico general automático | Antes, 24 h | Primeras 24 h | Últimas 24 h |
| --- | ---: | ---: | ---: |
| Diagnósticos | 5.153 | 6.073 | 6.619 |
| Intentos lógicos | 25.737 | 16.162 | 17.770 |
| Intentos / diagnóstico | 4,99 | 2,66 | 2,68 |
| Media | 373,53 ms | 304,72 ms | 246,58 ms |
| p95 | 1.265,40 ms | 1.160,20 ms | 567,10 ms |
| p99 | 2.356,96 ms | 4.034 ms | 2.238 ms |
| Errores / tasa | 7 / 0,136% | 99 / 1,630% | 4 / 0,060% |
| Timeouts | 6 | 96 | 4 |
| Máximo | 4.394 ms | 4.094 ms | 4.053 ms |

La subida inicial de errores no se oculta: hubo problemas de comunicación distribuidos entre equipos, con mayor concentración en 41 y 32. Las ventanas tienen distinto inventario y condiciones de red; estos datos no demuestran que la caché haya causado ni resuelto esas desconexiones. En las últimas 24 horas, los cuatro errores generales fueron timeouts: uno en 62 y tres en 56.

**Comparación por los mismos 48 DVR**, ponderando cada equipo por igual: 4,998 → 2,695 intentos por diagnóstico, **46,09% menos**. La media de las duraciones medias por DVR pasa de 368,83 a 307,37 ms. La media de sus p95 pasa de 1.089,46 a 822,78 ms; esta última cifra es una media de percentiles individuales, no el p95 conjunto. Se reduce el sesgo por incorporar equipos diferentes, pero no se convierte la observación en un experimento de red controlado.

Separación exacta de las últimas 24 horas:

| Estado de identidad | Diagnósticos | Intentos | Intentos / diagnóstico | Media | p95 | Errores |
| --- | ---: | ---: | ---: | ---: | ---: | ---: |
| Caché caliente seleccionada | 5.106 | 10.209 | 2,00 | 205,20 ms | 406,75 ms | 3 |
| Fría, vencida o invalidada | 1.513 | 7.561 | 5,00 | 386,21 ms | 1.291,40 ms | 1 |

La separación por **cada DVR y cada ventana**, incluyendo caché fría/caliente, está en [COHORTES.csv](COHORTES.csv). Las comparaciones globales anteriores se acompañan de esa desagregación; no se presenta el contraste entre equipos rápidos y lentos como efecto de caché.

### Renovaciones: hallazgo confirmado

- Identidad de una hora: **1.507 renovaciones observadas en 63 DVR** en la ventana reciente; 1.290 durante las primeras 24 horas. Se exige cambio del timestamp original después del TTL, no se cuenta todo fallo de caché como vencimiento.
- Rutas de canales e incompatibilidad de eventos HDD, previstas a seis horas: **no se observaron renovaciones efectivas a seis horas**. Hubo 1.449 intervalos entre sondeos para cada clase; 1.447 estuvieron cerca de una hora, mediana **3.603,815 segundos**, y ninguno cerca de seis horas.
- En **1.507 renovaciones**, la identidad era semánticamente idéntica a la anterior, pero se perdieron la ruta preferida y la omisión controlada del endpoint HDD incompatible.

**Causa reproducida:** `index.js` compara identidades mediante `JSON.stringify(saved.identity.value) !== JSON.stringify(info.value.identity)`. PostgreSQL `jsonb` devuelve las mismas claves en otro orden. Al renovar la identidad, la comparación de cadenas interpreta ese orden como un cambio de equipo e invalida las otras cachés.

Se comprobó el orden devuelto por PostgreSQL mediante un `SELECT` de valores exclusivamente ficticios y se reprodujo con el adaptador local sin conexiones: en 24 horas virtuales de un DVR a cinco minutos, la variante en memoria realizó 608 operaciones y cuatro sondeos de ruta; el orden de persistencia JSONB provocó 648 operaciones y 24 sondeos. La primera reevaluación pasó de minuto 360 a minuto 60. [CACHE-REPRODUCCION.json](CACHE-REPRODUCCION.json) conserva el caso y las solicitudes simuladas.

Es una **pérdida de eficiencia**, no evidencia de estados físicos antiguos reutilizados. No se corrigió código durante esta auditoría. La propuesta posterior es comparar los campos de identidad de manera independiente del orden, con prueba de persistencia/renovación real; no ampliar los TTL ni omitir consultas de señal o HDD.

### Seguridad de la evidencia

Los tres diagnósticos calientes que terminaron en timeout conservan `identity_hit=true` como selección inicial, pero eliminan identidad y autenticación del resultado final. No son respuestas sanas de caché. **Cero resultados autenticados satisfactorios utilizaron identidad fuera de TTL** y ninguna omisión de eventos se presentó como búsqueda completa sin fallas. Señal y HDD permanecen consultas frescas. El contador preliminar de edades inválidas incluía esos fallos; se verificaron individualmente antes de interpretar la métrica.

## 3. Inventario y piloto 01–05

Se consultó el inventario actual, sin asumir su tamaño anterior: **63 DVR registrados y habilitados**, uno por cada sucursal con DVR. Pendientes de registro: **46 y 55**; no se comprobó ni supuso que sus equipos estuvieran disponibles.

| Función | Intervalo real | Responsable | Alcance / finalidad |
| --- | --- | --- | --- |
| Diagnóstico general ISAPI: comunicación, señal y HDD/eventos compatibles | 5 min | Ubuntu, programador compartido | Sucursales **07, 17 y 35**. |
| Mismo diagnóstico general | 15 min | Ubuntu, mismo programador | Otros **60 DVR** habilitados. |
| Fecha/hora local | 5 min | Ubuntu, trabajo independiente dentro del mismo programador | Los 63 DVR; conserva doble confirmación. |
| Grabaciones automáticas | 60 min | Ubuntu, mismo programador, un trabajo de grabaciones automático a la vez | Solo **08 y 65**. |
| TCP | 15 min | Ubuntu, mismo programador | Computadora de sucursal 65. |
| ICMP automático | Sin equipos activos observados | Ubuntu, arquitectura disponible | No se identificaron trabajos ICMP en estas ventanas. |
| Actualización visual | 30 s, sin cambio | Windows | Consulta datos guardados; no ejecuta ISAPI por refrescar la pantalla. |

El detalle de las 65 sucursales, ID, intervalo, comprobaciones, media/p95 y errores está en [INVENTARIO.md](INVENTARIO.md).

**El piloto 01–05 no llegó a ejecutarse.** Cada uno conserva 900 segundos y tuvo 96 diagnósticos en la ventana reciente; las separaciones medias fueron 900,97–901,08 s y los máximos 901,96–902,86 s. En todo el historial disponible de esos DVR, desde el 09/11 (01 desde el 11/11), no hay separaciones de 270–360 s ni registros administrativos de general a 300 s. Los relojes a cinco minutos no acreditan un piloto del diagnóstico general.

El módulo de configuración global por lotes existente en el árbol local **no está instalado en el release Ubuntu** (`global-interval.js` ausente). Se revisó el `service.js` realmente ejecutado, no se supuso que el borrador local ya operase en el servidor. Cualquier futura interfaz global requerirá su validación y despliegue específico; esta auditoría no los realiza.

## 4. Programador, alertas y recursos

El servidor conserva dos cupos globales, inicio de trabajos separado al menos un segundo, heartbeat de un segundo y bloqueo por dispositivo. Diagnóstico general, reloj, grabaciones y TCP comparten esos cupos. Los trabajos de grabaciones automáticos tienen además un único carril. Los vencimientos se rearman desde el reclamo: no se genera una cola ilimitada de ciclos pasados.

Límites de código: general 20 s, reloj 10 s y grabaciones automáticas 45 s; el transporte normalmente agota cada petición en 4 s. Leases generales/horarios de 60 s y grabaciones de 120 s. Grabaciones automáticas: máximo 64 búsquedas, cuatro páginas y cuatro búsquedas por canal; no se confundieron los valores manuales con los automáticos.

Datos de las últimas 24 horas:

| Trabajo | Terminados | Media | p95 | Errores / no verificables |
| --- | ---: | ---: | ---: | --- |
| General | 6.619 | 246,58 ms | 567,10 ms | 4 errores, todos timeout. |
| Reloj | 18.121 | 98,03 ms | 184 ms | 11 no verificables por timeout. |
| Grabaciones | 48 | 2.262 ms | 3.800,15 ms | 0 errores; los 48 resultados parciales/advertencia no equivalen a fallas físicas. |
| TCP | 96 | 24,33 ms | 8,25 ms | 1 error; un valor aislado largo explica que la media supere al p95. |

Grabaciones realizaron 326 búsquedas y 48 consultas de hora: 374 operaciones lógicas; máximo 13 búsquedas por trabajo. No hubo verificaciones manuales registradas en esa ventana.

- Máximo observado de comprobaciones automáticas concurrentes: **2**, sin períodos con más de dos comprobaciones guardadas en ejecución. Esto no mide por sí solo toda la preparación SQL anterior a insertar un check.
- Ocho fotografías durante 70 segundos: **cero pendientes, cero leases vencidos** y cero retraso horario en esos instantes. No existe una serie histórica de cola suficiente para afirmar esos ceros durante las 24 horas completas.
- La separación máxima real entre lecturas horarias fue **303,382 s** y no hubo separaciones mayores a 450 s. La cadencia es una aproximación del retraso; no es una medición directa de tiempo histórico en cola.
- La suma de duración de checks ocupó unos **2,04% de los dos cupos** en la ventana. No es consumo CPU ni incluye toda la preparación y persistencia SQL.
- Se verificaron aperturas y recuperaciones reales con dos comprobaciones fuente: conexión en 56; señal en 43, 24 y 08; reloj en 56 y 35. Hubo cuatro recuperaciones de señal, una de conexión y dos horarias en la ventana. **Cero incidencias automáticas activas duplicadas**. La evidencia está en `SUPLEMENTO.json`.

Ubuntu sigue con backend activo y habilitado, `NRestarts=0`. El guardián registró 1.151 finalizaciones satisfactorias en 24 h y ningún fallo en el journal resumido. El temporizador de respaldos permanece activo. La versión, las 19 migraciones, el control global y todos los intervalos coinciden al inicio y al final de la revisión (`FINAL.json`).

Recursos: dos vCPU; memoria disponible aproximada 2,88 GiB; backend 49,8 MiB, pico 55,6 MiB y 11 tareas. Límites del servicio: **25% de un núcleo**, 512 MiB y 128 tareas. No confundir ese 25% con el 25% de las dos CPU. Su CPU acumulada desde el último arranque equivale a 0,73% de un núcleo; la muestra adicional de diez segundos dio 1,04%. No hay una serie de CPU/RAM de 24 h que permita calcular su p95. Carga del host 0,23/0,20/0,18; sin uso de swap; unos 63,4 GiB libres.

Base piloto de unos 278 MiB, dos conexiones en la fotografía, cero deadlocks acumulados. El contador de temporales es acumulativo, sin ventana fiable; no se atribuye íntegramente al monitor ni a esta auditoría.

## 5. Proyección para 65 DVR

Se preservan relojes a 300 s y grabaciones a 3.600 s. TCP conserva 900 s. La proyección de consultas usa la **conducta actual** de la caché: dos operaciones frescas por general y tres adicionales por equipo/hora; no supone que la caché de seis horas ya funcione correctamente.

| Escenario nominal | General/h | Reloj/h | Grabaciones/h | TCP/h | Trabajos/h | Operaciones ISAPI/h estimadas |
| --- | ---: | ---: | ---: | ---: | ---: | ---: |
| Actual, 63 DVR | 276 | 756 | 2 | 4 | **1.038** | 1.513 |
| 65 DVR, manteniendo tres a 5 min y el resto a 15 | 284 | 780 | 2 | 4 | **1.070** | 1.559 |
| 65 DVR + piloto 01–05 a 5 min | 324 | 780 | 2 | 4 | **1.110** | 1.639 |
| 65 DVR, todos a 5 min | 780 | 780 | 2 | 4 | **1.566** | 2.551 |
| Lo anterior, con grabaciones horarias en 65 DVR | 780 | 780 | 65 | 4 | **1.629** | 3.041 |

El piloto de cinco DVR sobre el inventario actual de 63 añadiría **40 trabajos/h**, de 1.038 a 1.078. La fila de 1.110 contempla además dos DVR nuevos hipotéticos. Ninguna fila autoriza registrar o contactar esos equipos.

La activación general con 65 DVR aumenta el despacho nominal un **50,9%** frente al estado actual. Usa 43,5% del máximo teórico de un inicio/s. La utilización de los dos cupos estimada con medias sería 3,8%; con **p95 + 200 ms de preparación hipotética y margen ×1,5**, 18,9%. Con grabaciones en todos, 24,1%. Son presupuestos de tiempo de trabajo, no una predicción de CPU.

La extrapolación de grabaciones a 65 se apoya solo en dos modelos observados: **no demuestra** el coste de los otros 63. Si cada trabajo agotara sus 64 búsquedas, habría hasta 4.225 consultas lógicas/h de grabaciones incluyendo hora, en lugar de las 506/h extrapoladas desde la muestra. Digest y tamaños de respuesta añaden coste no medido por este contador.

Los checks nominales pasarían de unos 24.912 a 37.584 por día. Por el tamaño medio de fila guardada, el orden de magnitud sube de 36,9 a 54,1 MB/día **sin** índices, TOAST externo, WAL, incidencias, bloat ni respaldos. No se declara una cuota ni una previsión exacta de disco; deben observarse crecimiento y retención antes de ampliar grabaciones masivamente.

## 6. Simulaciones aisladas y concurrencia

Se ejecutaron **19 escenarios de 24 horas virtuales**, sin PostgreSQL ni red. Se muestrearon 512 cuantiles empíricos por tipo de trabajo, agregando 200 ms hipotéticos de preparación. El modelo respeta despacho a un segundo, dos cupos como máximo, bloqueo por DVR, grabaciones automáticas seriales y rearme desde el inicio real. Los resultados completos y supuestos están en [SIMULACION.json](SIMULACION.json).

| Escenario, dos cupos | Ocupación modelada | p95 retraso reloj | Retraso máximo de trabajos | Cola máxima | Gaps de reloj >450 s |
| --- | ---: | ---: | ---: | ---: | ---: |
| 63 actuales | 5,0% | 0 s | 2 s | 2 | 0 |
| 65, todos generales a 5 min | 8,2% | 0 s | 1 s | 2 | 0 |
| Además grabaciones horarias en 65, distribuidas | 10,4% | 0 s | 2 s | 2 | 0 |
| 10 DVR lentos al límite + 5 desconectados | 70,3% | 41 s | 113 s | 78 | 0 |
| Los 65 sin respuesta, timeout de petición de 4 s | 83,9% | 42 s | 46 s | 19 | 0 |
| Todos consumen plazos completos de 20/10/45 s | 95,9% | 1.269 s | 1.415 s | 133 | 3.661 |
| Inicio sincronizado de los 195 trabajos | 10,4% | 0 s | 201 s | 195 | 0 |

Los ceros de p95 son del modelo con reloj virtual y fases distribuidas, no una garantía de latencia cero real. Con saturación, el rearme reduce el número ejecutado respecto de lo deseado: que la cola finalmente drene no significa cumplir todos los intervalos. El escenario de plazos máximos **rechaza** capacidad para mantener cinco minutos bajo una falla generalizada. No se recomienda aumentar tráfico para intentar compensarla.

**Mantener dos trabajos simultáneos.** Con uno, los mismos diez lentos/cinco desconectados llevan el p95 horario a 358 s y producen 9.757 gaps mayores a 450 s, rompiendo las secuencias de confirmación. No se justifica subir a tres/cuatro: el servicio y los locks limitan a dos, la carga normal es baja y más concurrencia aumentaría el impacto sobre DVR y PostgreSQL sin resolver las causas detectadas.

### Búsquedas manuales: riesgo separado

Dos búsquedas manuales largas en dispositivos distintos pueden ocupar los dos locks globales hasta 120 s. El programador controla leases automáticos, pero el lock compartido se adquiere después del reclamo; si devuelve `busy`, el vencimiento ya fue adelantado y **no hay reintento inmediato** de esa lectura.

En la simulación de una sola coincidencia de dos búsquedas manuales de 120 s, se saltaron 26 trabajos generales y 26 horarios, produciendo 26 gaps de reloj >450 s, aunque la cola terminara vacía. El código confirma el orden reclamo → lock → resultado busy. Esto es un escenario simulado: **no ocurrió una búsqueda manual en la ventana real auditada**, por lo que no se atribuye a él una falla real actual.

Para el piloto debe evitarse ejecutar dos búsquedas largas a la vez. Cualquier solución permanente de reserva de capacidad o reprogramación limitada de `busy` debe ser un cambio separado, probado sin debilitar locks ni doble confirmación. No se implementó ahora.

Las seis pruebas existentes de caché, incluido el ensayo de 65 DVR durante 24 horas virtuales, pasaron. Ese ensayo conserva señal/HDD frescos y fallas/recuperaciones simuladas, pero guarda caché en memoria: **no cubría el defecto de orden JSONB**. La reproducción nueva confirma el defecto; que esa reproducción pase significa que el hallazgo es reproducible, no que haya quedado corregido.

Estos modelos no ensayan los cgroups, el I/O real, la preparación SQL completa, autenticación Digest ni firmware nuevo. No se ejecutó carga nativa sobre el servidor compartido ni se generó una atestación de capacidad aprobada a partir de simulaciones.

## 7. Criterios de aceptación, rechazo y reversión propuestos

Antes de una futura aplicación: autorización administrativa y confirmación del alcance, guardar el mapa de intervalos actual, comprobar inventario/destinos/credenciales y distribuir los vencimientos. No cambiar la frecuencia horaria, grabaciones ni TCP junto al intervalo general.

| Condición, evaluada durante al menos 24 h por lote | Aceptación propuesta | Rechazo / no ampliar |
| --- | --- | --- |
| Cola y retraso medidos continuamente | p95 ≤30 s, máximo ≤60 s, pendientes ≤10 y sin crecimiento sostenido | Límites excedidos durante tres muestras consecutivas de un minuto, o pendiente que no drena. |
| Concurrencia | Máximo dos, un trabajo automático de grabaciones y sin leases vencidos | Cualquier duplicado o lease vencido sin liberar. |
| Reloj | Intervalo 300 s; p95 de separación ≤330 s, máximo ≤360 s, sin gaps >450 s atribuibles al programador | Gaps >450 s o pérdida de doble confirmación por carga/`busy`. Un timeout de DVR se clasifica aparte. |
| General | p95 por DVR no aumenta >25% sostenido respecto de su propia base y se cumple el intervalo | Degradación atribuible a carga; no confundir un cambio de población con regresión. |
| Errores | Sin aumento sostenido >0,5 puntos porcentuales por cohorte o >2× cuando la base sea ≥0,5% | Incremento asociado al cambio tras excluir problemas de red documentados. |
| Grabaciones | Conservan 60 min, límites, evidencia e historial; p95 por DVR ≤1,25× su base | Retrasos de trabajo >60 s o interrupciones asociadas al lote. No confundir búsqueda parcial o ausencia por movimiento con falla física. |
| Recursos | Previsión conservadora ≤50% de los cupos; CPU <60% de su cuota efectiva y memoria <75% de 512 MiB; sin presión de swap/I/O | Cuota saturada, OOM, presión sostenida o caída de salud/guardián. |
| Alertas | Dos lecturas frescas, recuperaciones verificadas y cero duplicados | Fallas físicas basadas en caché, cierres sin evidencia o duplicados. |

Son **criterios propuestos**, no ajustes aplicados al servidor. Actualmente falta una serie continua de cola/CPU para evaluarlos retroactivamente todos. La muestra actual y el modelo favorecen el piloto, pero no sustituyen esa observación posterior ni una prueba nativa aislada si el mecanismo de aplicación exige atestación.

Reversión futura: restaurar exclusivamente los intervalos del último lote a sus valores previos, comprobando que ningún administrador los haya cambiado mientras tanto; repartir otra vez sus vencimientos y esperar los trabajos en curso sin abortarlos innecesariamente. Conservar relojes/grabaciones, autorizaciones e historial. Verificar drenaje, salud y alertas. Detener la ampliación ante una falla crítica; no cerrar incidencias ni reducir controles para cumplir umbrales.

## 8. Recomendación y siguientes pasos

1. **No activar globalmente hoy. Mantener dos cupos.** La auditoría no cambió nada en producción.
2. Preparar en una tarea posterior la corrección semántica de identidad y probar persistencia, reinicio y vencimientos de una/seis horas. Es una mejora de eficiencia; el presupuesto de este informe ya contempla el coste actual sin corregirla.
3. Con autorización posterior, iniciar el **piloto real 01–05**, cinco equipos, guardando sus intervalos de 900 s; añadiría solo 40 trabajos/h. Evitar búsquedas manuales largas simultáneas y observar 24 h completas con los criterios anteriores.
4. Si pasa, ampliar en lotes de cinco o diez DVR con vencimientos distribuidos, revisando cada lote antes del siguiente. Las sucursales 46 y 55 requieren incorporación y autorización propias; no quedan habilitadas por este plan.
5. No ampliar a la vez grabaciones de 2 a 65 ni otros tipos de equipos: ese cambio tendría otra carga y necesitaría nueva evaluación. Si crecen timeouts o gaps horarios, revertir el último lote, no aumentar automáticamente la concurrencia.

**Dictamen:** el servidor tiene margen para avanzar progresivamente hacia generales a cinco minutos. La decisión adecuada es **hacerlo por lotes**, no un cambio simultáneo de los 65 ni una subida de concurrencia. El piloto, la corrección de invalidación anticipada y la contención de colisiones manuales permitirán aprobar una ampliación con evidencia más fuerte. No se declara aprobada una capacidad nativa que no se haya medido.

## Evidencia y reproducción

- `EVIDENCIA.json` / `.json.gz`: tres ventanas completas, cohortes, renovaciones, inventario, auditorías y recursos.
- `SUPLEMENTO.json`: percentiles exactos frío/caliente, invalidaciones, orden JSONB ficticio, evidencia de incidencias, historial completo del piloto y muestra CPU.
- `COLA.json`: ocho muestras de consulta; `FINAL.json`: configuración y versión conservadas al cerrar.
- `CALCULOS.json`, `COHORTES.csv`, `INVENTARIO.md`: resultados derivados y desglose por DVR.
- `SIMULACION.json`, `simulate.log`, `CACHE-REPRODUCCION.json`, `cache-tests.log`: simulaciones y pruebas sin red.
- `collect.py`, `supplement.py`: colectores de solo lectura por entrada estándar, no instalados en Ubuntu. El suplemento debe sustituir `__A__`/`__Z__` por los límites UTC de la ventana auditada, no ejecutarse como está.
- `SHA256.json`: integridad local del informe y sus evidencias. Los archivos comprimidos/base64 son transporte de datos técnicos, no cifrado ni credenciales.

Para recalcular y repetir únicamente las simulaciones locales:

```powershell
node deployment/linux/monitoring-5m-audit-20261116/analyze.cjs
node deployment/linux/monitoring-5m-audit-20261116/simulate.cjs
node deployment/linux/monitoring-5m-audit-20261116/reproduce-cache.cjs
node --test backend/test/isapi-cache.test.js backend/test/isapi-cache-load.test.js
```

Estos comandos no aplican intervalos ni contactan DVR. No se deben ejecutar suites de integración apuntando a PostgreSQL operativo para repetir esta auditoría.

# Propuesta de motor casi en tiempo real — 25/11/2026

Estado: investigación terminada; implementación y despliegue pendientes de autorización. No se cambió código operativo, intervalos, datos, servicios ni configuraciones de dispositivos.

## Resultado y decisión recomendada

Es razonable ensayar detección de fallas individuales de comunicación y señal en aproximadamente 1–2 minutos mediante lecturas masivas cada 60 segundos y segunda lectura fresca a los 20 segundos. Primero deben corregirse el bloqueo horario de sucursal 28, la pérdida de ciclos al reclamar y la observabilidad del presupuesto PostgreSQL. Aumentar únicamente la concurrencia no resuelve estos problemas.

La propuesta mantiene dos operaciones de red simultáneas y una por DVR. Cambia la admisión y separación de tareas, no los límites de ejecución simultánea. En el modelo favorable, la apertura p95/p99 es 70,61/72,44 segundos; con diez DVR lentos es 80,84/82,89 segundos. No constituyen un SLA medido en producción.

No se puede prometer ese plazo universalmente: la simulación de caída simultánea de 63 DVR llega a 145,34 segundos p99 para abrir y 175,34 segundos incluyendo la actualización nominal de Windows, incluso suponiendo una conexión fallida acotada a 1,5 segundos. Con el timeout conservador de cuatro segundos, Windows alcanza 354,72 segundos p99. Tampoco hay evidencia suficiente para conocer señal en los 69 canales actualmente no verificables.

## Evidencia, alcance y reproducibilidad

Se leyeron completos [INFORME previo](../monitoring-frequency-audit-20261125/INFORME.md) y [CADENCIAS.csv](../monitoring-frequency-audit-20261125/CADENCIAS.csv). Sus tamaños, líneas y SHA-256 están en [LECTURA-BASE.json](LECTURA-BASE.json). La ventana original fue 24/11 09:00:33,885–25/11 09:00:33,885, Paraguay.

Se complementó mediante dos auditorías SSH autorizadas, de solo lectura: [CONTEXTO.json](CONTEXTO.json), 25/11 09:25 Paraguay, y [CAUSAS-LOG.json](CAUSAS-LOG.json), 09:29. SQL con transacciones READ ONLY, límites de sentencia/locks y ROLLBACK. No se creó ningún archivo remoto, no se llamó a la API de diagnóstico ni a ningún DVR. Los recolectores limitan las categorías y hashes que exportan; no incluyen credenciales ni SQL de aplicaciones. Los archivos comprimidos y comprobantes TRANSFERENCIA conservan la evidencia de recepción.

Inventario confirmado: **65 sucursales, 63 DVR activos y habilitados, 304 canales**. Últimos estados guardados: **235 canales con estado de señal verificable y 69 desconocidos**, en lugar de los 72 desconocidos del corte anterior. Esta diferencia corresponde a nuevas lecturas existentes, no a una reclasificación realizada por esta auditoría. Son 58 DVR con al menos un canal verificable; cinco no permiten afirmar la señal de ningún canal en ese corte. La [matriz de compatibilidad](COMPATIBILIDAD.csv) contiene 29 combinaciones modelo/firmware, en once familias. No se hicieron nuevas consultas para completarla.

## Arquitectura actual y límite de 3.600 trabajos/hora

La fuente autoritativa es el programador recuperado de producción en `../monitoring-frequency-audit-20261125/collected-code/backend/src/monitoring/service.js`, SHA-256 `d5df2f293a82e09f542e1eb71f4386908a36d491653e63c9d74610b04bb405f1`. No debe confundirse con la versión local: `global-interval.js` no está instalado en Ubuntu. Los hashes de los demás módulos relevantes fueron contrastados de nuevo.

Existen dos restricciones lógicas independientes:

1. El heartbeat es de 1.000 ms y cada `dispatch()` reclama un único trabajo (`const job=await claim()`).
2. PostgreSQL impone además `monitoring_control.next_dispatch_at = now() + 1 segundo` al reclamar.

Por tanto, el techo nominal es un inicio por segundo, **3.600/hora**, aunque haya dos cupos libres. Dos leases globales permiten dos ejecuciones asíncronas en el mismo proceso Node; no son dos procesos worker independientes. Locks por DVR impiden superposición; grabaciones tienen además exclusión global de una ejecución. General, reloj, grabaciones y sondas TCP/ICMP comparten los dos cupos.

El claim mantiene un lock de la fila global de control y realiza sincronización de agendas e inserciones sobre el inventario. No es solamente sacar un elemento de una cola: demoras SQL y locks afectan a todos. El vencimiento siguiente se adelanta al reclamar, antes de completar la ejecución. Un resultado busy o un error anterior a insertar el check puede consumir un ciclo entero sin dejar una comprobación. Una cola pequeña no demuestra que se estén cumpliendo las frecuencias.

Presupuestos actuales: general 20 s, reloj 10 s, grabaciones automáticas 45 s; leases 60/60/120 s; timeout HTTP individual 4 s. Negociación Digest y rutas alternativas pertenecen a una sola observación, no a dos confirmaciones. El entrypoint protegido usa un `pg.Pool` compartido con máximo **4 conexiones**, dato distinto del valor genérico local. No abrir nuevas piscinas o procesos sin presupuestar el rol, guardián, administración y tareas de mantenimiento. No se midió aquí el límite efectivo de conexiones del rol.

Actualmente hay 60 DVR a 900 s y tres a 300 s (07, 17 y 35). Se ejecutaron 6.603 generales, 18.114 relojes, 48 grabaciones y 96 sondas TCP: 24.861 trabajos padre/24 h. El general combina comunicación autenticada, señal y HDD; identidad y rutas se benefician de las cachés de 1/6 horas. Windows solo relee datos guardados cada 30 s y no crea evidencia de salud.

## Saltos de hasta 31 min 52 s y piloto anterior

Se observaron seis saltos entre generales en 13, 33, 44, 53, 54 y 57: 1.864,868–1.911,962 segundos alrededor de 03:05 Paraguay. Son separaciones de checks guardados, no tiempos medidos de cola.

La nueva lectura acotada del log PostgreSQL encontró **cuatro statement timeouts, 18 FATAL por exceso de conexiones y cuatro FATAL no clasificados**, entre 03:04 y 03:05. Es evidencia real de presión/fallo de acceso SQL en esa ventana. El control registró bloqueo/recuperación a 03:05:51,480/51,938; los 0,458 s entre esas entradas no representan toda la duración del incidente SQL. La interacción con el adelanto de agenda al claim explica un mecanismo capaz de perder un ciclo. Sin historial de claims ni atribución de PID/conexión no se puede demostrar la causa exacta de cada uno de los seis saltos.

El backup terminó a 02:44, antes de esos fallos: no hay base para atribuirle esa saturación. El backend permanece activo desde 23/11 11:31:58, NRestarts=0. Antes de un piloto se debe instrumentar espera del pool, conexiones por consumidor, claim→inicio→COMMIT y resultados not_started; no basta aumentar max_connections.

El piloto 01–05 del 16/11 duró unos 28 minutos, 11:08:03,927–11:36:30,063 Paraguay. Revirtió por tres muestras de p95 superiores al umbral de 2.000 ms: 2.217, 2.119,4 y 2.119,4 ms. Había cero pendientes/vencidos, CPU baja y relojes ~301,295 s. No prueba saturación de CPU ni aprobó una ventana de 24 h. Los cinco siguen a 900 s. Ese criterio debe conservarse o revisarse expresamente con mediciones por modelo y muestras suficientes, nunca relajarse automáticamente para aprobar.

## Sucursal 28: causa reproducida y solución propuesta

Dispositivo 36: 288 intentos horarios/24 h con `authentication_cooldown`, sin consulta real a `/ISAPI/System/time`. La última lectura válida es **18/11/2026 04:08:46,636 Paraguay** (`2026-11-18T07:08:46.636Z`). Un rechazo real posterior consta el 19/11 08:33:20,400 Paraguay; no se afirma que sea el comienzo original del problema.

`diagnostics/service.js` consulta cualquier check de ese equipo con `details.category=authentication` en los últimos quince minutos. Los intentos omitidos se guardan con la misma categoría cada cinco minutos y vuelven a satisfacer la consulta. El cooldown puede renovarse indefinidamente por sus propias omisiones, aunque los generales autentiquen bien. En el corte nuevo no hay otro DVR con este cooldown.

El resultado está guardado como **unverifiable/unknown**, no como lectura satisfactoria. Sin embargo, el check y `checked_at` avanzan con el intento y `clock-store` sustituye los detalles actuales. Es necesario separar intento, solicitud HTTP real y última lectura válida; una fecha reciente de intento no acredita un reloj leído recientemente.

Propuesta, todavía no implementada:

- Circuito de autenticación por destino y revisión de credenciales, alimentado únicamente por rechazos reales del transporte. Plazo absoluto; las omisiones nunca lo extienden.
- Un éxito autenticado nuevo del mismo vínculo puede retirar el bloqueo de autenticación, sin convertirlo en evidencia de reloj correcto. Tras vencer, permitir una sola prueba half-open y acotar reintentos.
- Campos distintos: `last_attempt_at`, `last_http_attempt_at`, `last_valid_observed_at` y `last_valid_check_id`. Conservar el dato válido previo con su antigüedad y vínculo; no presentarlo como estado actual.
- Omisión: desconocido, cero solicitudes, ninguna confirmación positiva. Revocación, cambio de destino o fallo de seguridad mantienen la parada.
- Resolver incidencias horarias solo tras dos lecturas nuevas válidas, manteniendo el intervalo de cinco minutos. No cerrar retrospectivamente por retirar un cooldown.

Las pruebas aisladas reproducen la autoextensión y contrastan el plazo absoluto. No se corrigió producción ni se consultó el reloj del DVR.

## Diseño propuesto: tareas independientes, recursos compartidos

```mermaid
flowchart TD
  A[Agendas persistentes por equipo y componente] --> B[Admisión y prioridades con vencimientos]
  E[Eventos compatibles opcionales] --> B
  B --> C[Dos cupos globales; un lock por DVR]
  C --> D[Lecturas frescas y normalización]
  D --> F[Evidencia inmutable y cursores por componente]
  F --> G[Incidencias: confirmación y recuperación]
  G --> H[API de datos guardados y Windows cada 30 s]
  D -->|Segunda lectura a 20 s| B
```

| Componente | Cadencia candidata | Lectura y propósito | Límite de interpretación |
|---|---|---|---|
| Señal y comunicación autenticada | 60 s | Una lectura masiva compatible de canales por DVR; aprovechar esa respuesta fresca para comunicación | HTTP 200 solo no prueba señal; campos explícitos por canal |
| Disponibilidad TCP | 60 s cuando falte evidencia autenticada reciente | Fallback para equipo inaccesible o ISAPI no disponible | Puerto abierto no acredita credenciales, HDD ni video; sin comunicación no implica apagado |
| HDD | 300 s | Estado fresco; eventos de almacenamiento según capacidad | status=ok no resuelve por sí solo un error de escritura confirmado |
| Fecha/hora | 300 s, sin cambio | Lectura fresca y evaluación local Paraguay | Nunca usar identidad o reloj cacheado como nueva confirmación |
| Grabaciones | Conservar 3.600 s, inicialmente solo 08/65 | Ventana y políticas actuales; búsquedas acotadas | Movimiento/eventos sin segmentos no prueban falla |
| Identidad/inventario | Caché 3.600 s y cambios reales | Modelo, firmware y capacidad, separados de salud | No cuenta como nueva comprobación de salud |
| Compatibilidad de rutas/eventos | Caché 6 h, invalidación justificada | Recordar endpoint útil/incompatible y reevaluar | No cachear resultados de señal, HDD ni reloj |
| Windows | Conservar 30 s | Consulta datos confirmados tras COMMIT | Red/cliente oculto/autorización pueden demorar visualización |

No conservar un general redundante que vuelva a consultar los mismos sensores mientras corren las tareas ligeras. Mantenerlo como fallback por equipo sin la nueva capacidad, con exclusión de ambos modos. El detalle general debe agregarse a partir de componentes y fechas independientes; un componente viejo o no ejecutado nunca se transforma en Normal por tener otros componentes recientes.

Procesar hasta los dos cupos libres por ciclo y despertar al terminar un trabajo o vencer la agenda, con token bucket global candidato de **2 inicios/s, ráfaga 2**. No son dos nuevas conexiones simultáneas adicionales. Admisión y concurrencia son límites diferentes. Mantener un máximo de una tarea pesada y envejecimiento de mantenimiento: priorizar relojes atrasados >15 s, HDD >30 s y grabaciones >60 s, sin bloquear permanentemente sondas ligeras.

Persistir trabajo planificado, intento, comienzo, final y causa de no inicio. Reintento busy/not_started de 2–5 s con backoff acotado en lugar de perder 900 s; no reejecutar indefinidamente una tarea inválida. Reclamación SQL corta, sincronización de inventario fuera del camino caliente, fencing por lease/época, idempotencia de resultado y unicidad del trabajo pendiente por dispositivo/componente/ciclo. Expiración tras reinicio no debe duplicar evidencias ni incidencias. Medir espera del pool y mantener presupuesto compartido, sin conexión PostgreSQL retenida durante I/O al DVR.

Las grabaciones necesitan checkpoints de página y liberación del cupo/lock entre unidades acotadas para no retener un DVR durante 45 s. Esto conserva presupuesto total y autorización, no aumenta páginas ni descarga video. Las reglas/cursor de incidencias deben separarse por componente: el cursor actual compartido entre TCP/general no permite intercalar arbitrariamente nuevas clases de check sin riesgo de reiniciar o mezclar rachas.

### Segunda confirmación y recuperación

Primera falla verificable → programar una segunda lectura independiente a 20 s, con ventana deseada 15–30 s. Reservar una sola tarea por equipo/componente y agrupar los canales afectados en la lectura masiva. Si otra tarea fresca compatible satisface esa lectura en plazo, consumirla una sola vez y cancelar la redundante.

Dos evidencias nuevas de la misma falla abren; dos éxitos nuevos recuperan. Desconocido interrumpe la racha; cambios de destino/credencial invalidan el vínculo. Una recuperación breve antes de la segunda lectura queda como observación transitoria. IDs de evidencia, respuestas cacheadas, retransmisiones Digest y duplicados de un evento no cuentan dos veces. Una respuesta fresca puede aportar hechos distintos a varios componentes, pero nunca dos votos para uno solo.

Presupuesto candidato para confirmaciones: 0,5 inicios/s, ráfaga 2, dentro del techo global. Jitter, deduplicación, prioridad con envejecimiento y control por DVR evitan tormentas. Ante caída masiva, suspender consultas pesadas inútiles y conservar última lectura válida; una sonda de red sigue siendo independiente de HDD/video. Backoff superior a 60 s reduce tráfico pero incumple deliberadamente el objetivo de recuperación en dos minutos: debe mostrarse como modo degradado, no esconderse. No declarar todos los equipos desconectados solo porque cayó un gateway.

## Eventos persistentes ISAPI: alternativa condicionada

Hikvision documenta `GET /ISAPI/Event/notification/alertStream` como conexión persistente de recepción y reconexión ante pérdida de heartbeat/red. Es una alternativa a evaluar por modelo/firmware, no evidencia de que estos 63 DVR la soporten. [Guía oficial de integración](https://www.hikvisioneurope.com/eu/portal/portal/Technology%20Partner%20Program/02-Solutioins%20of%20Hikvision%20product%20integration/Face%20Recognition%20NVR%20Integration%20Solution.pdf).

Otra guía oficial describe heartbeats que pueden usar `videoloss/inactive`; por ello un mensaje genérico de ese tipo **no acredita recuperación de una cámara**. Hay que validar semántica, canal y perfil y contrastar con una lectura fresca. [Guía oficial ISAPI](https://enpinfo.hikvision.com/unzip/20210507165058_24612_doc/pdf.pdf). Las referencias PDF se localizaron en el índice oficial; su descarga completa no estuvo disponible de forma consistente durante esta investigación.

La taxonomía de capacidades SDK incluye `diskError`, `diskFull`, `badVideo` y `recordingFailure`; no demuestra que cada modelo exporte esas alarmas por ISAPI ni que conserve su historial. [Capacidades oficiales de eventos](https://open.hikvision.com/hardware/XMLs/DEVICE_ABILITY_INFO_EVENT.html).

Actualmente **ninguna combinación de la matriz está validada para alertStream**. No se abrió un stream. El transporte finito actual (timeout y cuerpo acotado) no sirve sin adaptación para mantener multipart indefinidamente. Un futuro lector necesita parser incremental acotado, descarte de imágenes/binarios, campos mínimos permitidos, heartbeat separado, cancelación por revocación y buffers limitados. No configurar enlaces, hosts de notificación ni acciones del DVR.

Comenzar con un único stream autorizado; reconexión con jitter 5/15/30/60/120 s, control global y por equipo, interrupción ante rechazo real de autenticación. Conservar por separado fecha declarada por el DVR y recepción del servidor. Evento histórico/repetido o heartbeat no es evidencia física nueva. Un evento compatible puede disparar la lectura fresca de confirmación. No mantener conexiones SQL durante la vida del stream; 63 conexiones permanentes agotarían el pool actual. Mantener el sondeo como respaldo y no ampliar automáticamente.

## Grabaciones: cómo reducir demora sin falsos positivos

En la auditoría, solo 08 y 65 tienen monitoreo automático: doce canales, todos por movimiento, cada hora, buscando hasta 24 h. Los demás 61 no están habilitados para esa tarea; no significa que sean incompatibles. Se ejecutaron 268 búsquedas y 48 lecturas de hora en 24 h; promedio 6,58 operaciones lógicas por trabajo de grabaciones. Encontrar un segmento reciente no prueba continuidad de toda la ventana.

| Evidencia/política | Interpretación y acción candidata |
|---|---|
| Segmento reciente, tiempo fiable | Grabación comprobada para ese segmento/canal; no afirmar continuidad |
| Continua explícita | Ausencia solo si búsqueda completa/ventana suficiente y doble evidencia; evaluar sondeo 5–15 min en piloto separado |
| Movimiento | Sin segmentos puede ser ausencia de movimiento; informativo, sin incidente automático por esa causa |
| Eventos | Se necesita programación y evento disparador comprobados; no inferir que debería grabar permanentemente |
| Error explícito de grabación/HDD | Conservar reglas específicas de evidencia confirmada; disparar comprobación dirigida si es compatible |
| Búsqueda incompleta, reloj dudoso o función incompatible | No verificable; no sustituir por Normal ni recuperación |

Para menor demora se priorizan errores explícitos y consultas dirigidas por canal afectado, nunca recorrer cada minuto todas las búsquedas de todos los DVR. Si se mantiene gap_minutes=60, no puede prometerse detectar en un minuto una ausencia que exige una hora de evidencia. Verificar salud HDD y señal es útil, pero ninguna demuestra por sí sola escritura efectiva.

## Dimensionamiento y simulaciones

Modelo reproducible en [simulate.cjs](simulate.cjs), salida completa [SIMULACIONES.json](SIMULACIONES.json), [tabla](TABLA-SIMULACIONES.md) y [CSV](SIMULACIONES.csv). Trece escenarios de cuatro horas, calentamiento 30 min, resolución 100 ms, semilla fija; muestras guardadas por DVR, sobrecoste simulado de 50 ms de preparación y 50 ms de finalización. Se excluyen omisiones de reloj como muestras válidas de lectura. Cero solicitudes reales, cero SQL y cero workers activados.

Máximo dos operaciones de red, una por DVR; un carril pesado. Las diez fallas de señal tienen fase distribuida, con segunda lectura a 20 s; la caída masiva usa 63 fallas. Percentiles interpolados sobre diez/63 eventos no equivalen a una estimación estadística confiable del p99 de producción. Las duraciones de futuras sondas (20 ms sanas, 1,5 s fallidas), segmentación de grabaciones y apertura de conexiones acotada a 1,5 s son hipótesis, no mediciones nativas. El escenario conservador conserva cuatro segundos. No se ha aprobado reducir ningún timeout.

Resultados destacados:

| Escenario | Apertura p50 / p95 / p99 s | Windows p99 s | Pendientes finales |
|---|---:|---:|---:|
| Tareas separadas, despacho actual 1/s | 138 / 194,76 / 199,51 | 229,51 | 53 |
| 63 DVR, admisión 2/s y dos cupos | 47,80 / 70,61 / 72,44 | 102,44 | 0 |
| Diez DVR lentos | 57,50 / 80,84 / 82,89 | 112,89 | 0 |
| Caída masiva, conexión acotada 1,5 s | 85,30 / 141,04 / 145,34 | 175,34 | 0 |
| Caída masiva, timeout 4 s | 164,50 / 312,56 / 324,72 | 354,72 | 0 |
| 65 DVR +130 equipos a 300 s | 51,10 / 74,24 / 76,29 | 106,29 | 0 |
| 65 DVR +130 equipos a 60 s | 82,70 / 144,03 / 151,77 | 181,77 | 126 |
| 65 DVR +650 equipos a 300 s, admisión 2/s | 150,05 / 233,76 / 243,87 | 273,87 | 328 |

Subir solo la admisión a 8/s, manteniendo dos cupos, mejora el escenario sano de 650 equipos, pero vuelve a fallar ante desconexiones simultáneas. Es un estudio de sensibilidad, no una recomendación aprobada. Los transitorios de ocho segundos no abrieron incidencias en el modelo. Fragmentar búsquedas pesadas redujo pendientes máximos de 26 a 5 y retrasos del reloj, sin ampliar consultas. No se modeló el rendimiento completo de PostgreSQL, TLS/WinHTTP ni el guardián.

### Capacidad de despacho y solicitudes

Para 63 DVR: 3.780 lecturas masivas de video/h +756 HDD +756 relojes +63 identidades +2 trabajos de grabaciones +4 TCP existentes = **5.361 trabajos/h**. Para 65: **5.531/h**. Separar siempre otro TCP por cada DVR agregaría 3.780/h innecesarios en el caso sano; se aprovecha comunicación autenticada de la lectura fresca de video. El fallback agrega trabajo durante fallos y debe presupuestarse.

Son trabajos, no paquetes HTTP: grabaciones realizan varias búsquedas y Digest varios intercambios. Añadir ~10–30 operaciones/h de reevaluación de rutas como hipótesis y confirmar contadores reales por modelo. Incidencias/reintentos se agregan a la demanda, no se ocultan dentro de la línea base.

Admisión 2/s permite 7.200/h; con 20% de reserva, carga permanente máxima objetivo **5.760/h**. 63/65 caben nominalmente con margen limitado; 130 equipos adicionales cada cinco minutos suman 1.560/h y superan esa reserva aunque el modelo sano todavía complete el trabajo. No se autoriza su incorporación con este presupuesto. 650 añaden 7.800/h y exceden incluso el techo. Elegir PC/teléfonos a 5–15 min y priorizar gateways/routers solo con admisión de capacidad y autorización de destinos verificadas. Nunca habilitar las 65 sucursales en bloque.

### CPU, RAM, red y almacenamiento

No hay una serie histórica de CPU/RAM con la que dar p95/p99 reales. En la auditoría: dos vCPU, 3,82 GiB RAM; backend 56,23 MiB y pico 58,98 MiB, límite 512 MiB/128 tareas/25% de un núcleo. La muestra de CPU 0,17% de un núcleo durante tres segundos no prueba capacidad diaria.

Sensibilidad a 5/20/50 ms CPU por trabajo: 0,74/2,98/7,45% de un núcleo para 5.361/h, sin coste SQL externo, TLS o GC. Se debe medir en Ubuntu bajo el cgroup real antes de fijar admisión. RAM propuesta: cola acotada 1.000×2 KiB (~2 MiB en bruto), dos buffers de 256 KiB y margen de GC; presupuesto de diseño 128–192 MiB, aceptación <384 MiB. Son estimaciones, no mediciones de incremento. Streams futuros 63×256 KiB sumarían ~16 MiB de buffers en bruto, más sockets/TLS/objetos sin medir.

Con 2–16 KiB por respuesta más 1,5 KiB hipotéticos de cabeceras, la base equivale a **0,043–0,213 Mbps agregados**, antes de VPN/TCP/TLS/retransmisiones y páginas de grabaciones. Medir bytes reales antes del piloto; no confundir esas cifras con tráfico observado ni dividirlas uniformemente entre sedes lentas.

Video a 60 s produciría 90.720 observaciones padre/día; persistir además un check redundante por cada uno de los 304 canales agregaría 437.760 filas/día. Diseñar evidencia masiva inmutable y proyecciones por canal sin duplicar payloads, conservando acceso histórico. Medir WAL, índices, backups y crecimiento con datos sintéticos; no borrar historial ni cambiar retención para hacer caber la propuesta. [DIMENSIONAMIENTO.json](DIMENSIONAMIENTO.json) conserva las fórmulas y supuestos.

## Plan de pruebas, piloto y aceptación

1. Autorizar primero corrección aislada de cooldown, fechas de lectura y trazabilidad de claims/pool. Conservar intervalos actuales. Reproducir rechazo real, omisión, éxito posterior, revocación y reinicio. Investigar origen de las conexiones rechazadas sin ampliar límites ciegamente.
2. Pruebas Ubuntu/PostgreSQL 16 aislado bajo perfil protegido: 63/65 DVR simulados, los 29 perfiles guardados, 69 canales desconocidos, Digest, rutas incompatibles, TLS/VPN, expiración de cachés de 1/6 h, deadlines, relojes cruzando medianoche y datos incompletos. No hacen falta consultas nuevas a equipos reales para esta fase.
3. Validar persistencia/fencing con dos instancias competidoras, crash después de claim y antes/después de COMMIT, pool saturado, DB no disponible, revocación, trabajos vencidos y fallos del guardián. Ninguna omisión cuenta como salud. Probar restore real en base aislada y rollback antes de producción.
4. Despachador primero con agendas actuales. Después piloto explícito pequeño representando modelos sanos/lentos y una sucursal parcial: cinco→quince→treinta→63, mínimo 72 h por cohorte. El modo anterior y nuevo son excluyentes. No activar streams ni extender cobertura de grabaciones en el mismo cambio. No provocar pérdidas físicas ni alterar DVR.
5. Medir por dispositivo/componente: planificado→claim→inicio→fin→COMMIT, bytes, GET/challenges, cola, rachas y UI. Mínimo 1.000 lecturas por cohorte y 100 fallos sintéticos independientes para latencias; no prometer p99 fiable con diez muestras.

Criterios candidatos, sujetos a aprobación antes del piloto:

- Fallas individuales de comunicación/señal verificable: apertura backend p95≤85 s, p99≤90 s; Windows conectado p95≤115 s, p99≤120 s. Confirmación iniciada con retraso p95≤5 s/p99≤10 s respecto de su vencimiento.
- Dos evidencias frescas, cero duplicados/falsas confirmaciones, mismos incidentes/historial; desconocidos conservados. Nunca resolver HDD confirmado solo por status=ok.
- Relojes sin saltos >360 s en operación sana (más estricto que ruptura de racha a 450 s); grabaciones dentro de cadencia/presupuesto existente; sin hambre de mantenimiento. Registrar degradación explícita ante caída masiva: no aprobar un SLA universal de 120 s mientras la simulación lo incumple.
- Dos cupos globales/uno por DVR; demanda permanente ≤80% del despacho; pendientes sin crecimiento sostenido y drenaje medido tras recuperación. CPU p95<15% de un núcleo, RAM<384 MiB; cero nuevos rechazos/statement timeouts SQL atribuibles al cambio. Conservar criterio del piloto anterior hasta una revisión autorizada.
- Cero modificaciones de DVR o ampliación de destinos/permisos; guardián, HTTPS, atestaciones, nftables y autorizaciones vigentes. Validar cliente de producción y lector Dev sin ampliar sus privilegios.

La ventana de caída masiva es un criterio de rechazo de la promesa global, no motivo para aumentar automáticamente concurrencia, reducir timeout o suprimir controles. Si un objetivo uniforme de dos minutos es imprescindible, se necesitan pruebas nativas de transporte y compatibilidad/eventos antes de escoger otra arquitectura.

## Archivos que requeriría una implementación posterior

| Área | Rutas existentes / propuesta | Cambio previsto |
|---|---|---|
| Despacho | `backend/src/monitoring/service.js`, nuevo módulo de cola/admisión | Claims cortos, lotes hasta cupos libres, prioridades, fencing, reintento not_started |
| Control | `backend/src/monitoring/control.js`, `backend/src/routes/monitoring.js` | Activación por cohorte, presupuesto y reversión; autorización administrativa existente |
| Lecturas | `backend/src/diagnostics/service.js`, adaptador Hikvision y transporte protegido | Runners por componente, circuito auth real, conteo de solicitudes; sin cambiar configuraciones |
| Reloj | `backend/src/diagnostics/clock-store.js`, `clock.js` | Intento vs lectura válida, cooldown no renovable por omisión |
| Incidencias | `backend/src/incidents/evaluate.js`, `service.js` | Cursores independientes por componente, evidencia idempotente y doble confirmación |
| Grabaciones | `backend/src/monitoring/recording-service.js`, adaptador `recordings.js` | Checkpoint entre páginas y liberación de cupos, políticas independientes |
| Vista guardada | `backend/src/diagnostics/overview.js`, `backend/src/inventory/dvr-overview.js` | Agregación con fechas por componente y no verificable explícito |
| Persistencia | Migración aditiva futura, número por determinar | Ejecuciones/fencing/cursores/última lectura válida e índices; compatibilidad con rollback |
| Operación | Manifiestos, manager y pruebas Linux existentes | Atestar únicamente cambios autorizados; conservar guardián y límites |
| Validación | Tests backend/cliente y laboratorio nativo | Carga, duplicados, seguridad, cachés, restauración, UI y regresión |

No se creó ninguna migración, worker ni módulo operativo en esta etapa. La mejora de reloj puede evaluarse como parche independiente; el motor completo requerirá persistencia adicional revisada. No reemplazar el sistema de seguridad ni reutilizar la versión local del scheduler sin reconciliar el código instalado.

## Reversión propuesta

Antes del piloto: snapshot de intervalos/habilitaciones por equipo, versión/manifiesto/atestaciones y respaldo cifrado con restauración comprobada aisladamente. Conservar las excepciones 07/17/35 a cinco minutos.

Ante incumplimiento, revocar solo la nueva función/cohorte y su época, impedir nuevos claims, drenar tareas hasta el presupuesto de cierre y mantener un único programador activo. Restaurar artefacto anterior mediante el manager/guardián existente y los valores exactos del snapshot, no valores supuestos. Mantener migraciones aditivas compatibles; no hacer downmigration ni eliminar incidencias/historial. Restaurar un backup sobre la base operativa podría perder datos posteriores y no es la reversión rutinaria: solo bajo un plan de desastre expresamente autorizado.

## Validaciones realizadas y estado final

- Lectura y hash de la auditoría completa, código instalado e inventario actualizado mediante SQL READ ONLY.
- Trece simulaciones aisladas; dos cupos máximos y un lock por DVR, sin sockets, SQL ni cambios de intervalos.
- Diez pruebas de contratos aprobadas, cero fallos y cero omitidas: [CONTRATOS.log](CONTRATOS.log). Incluyen reproducción de cooldown, omisiones no exitosas, deduplicación, independencia de recuperaciones, heartbeat ambiguo y la función real existente de política de grabaciones. Las pruebas de arquitectura son modelos de diseño, no validación de una implementación inexistente.
- No se ejecutó la suite completa ni ensayos nativos de una modificación funcional, porque no se implementó ninguna. Esas validaciones siguen siendo obligatorias antes de desplegar.
- Producción Ubuntu/Windows, PostgreSQL, DVR, intervalos, reglas de incidencias y cliente permanecen sin cambios. No se activaron workers, streams ni sondeos adicionales. No se hizo push.

Recomendación: autorizar primero la corrección acotada de sucursal 28 y la observabilidad/robustez de claims y conexiones SQL; después implementar y ensayar la separación de componentes. El objetivo de 1–2 minutos es una hipótesis respaldada para casos individuales verificables, no una capacidad ya instalada ni una aprobación para desplegar globalmente.

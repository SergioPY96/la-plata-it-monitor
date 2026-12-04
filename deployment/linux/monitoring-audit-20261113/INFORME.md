# Auditoría de tareas automáticas — La Plata IT Monitor

Fecha: **13/11/2026, aproximadamente 09:35–09:39, Paraguay**. Ventana estadística principal: 12/11 09:35:30 a 13/11 09:35:30. Evidencia: `EVIDENCIA.json`.

Auditoría por SSH con lecturas de systemd, código instalado y PostgreSQL (`BEGIN READ ONLY`, límites de 15–20 segundos). Sin diagnósticos, pruebas de carga, solicitudes a DVR, cambios SQL, configuraciones, servicios ni intervalos. Solo se crearon este informe y su evidencia local. No se ejecutaron pruebas automatizadas que pudieran escribir en bases de datos. No se proponen cambios en esta entrega.

## Estado y alcance real

- Ubuntu tiene instalado **6.5.42-camera-observations**, backend activo desde el 12/11 a las 16:51:38. Programador persistente global habilitado.
- Hay **49 dispositivos registrados y habilitados**: 48 DVR y una computadora. DVR en sucursales **01–45, 61, 64 y 65**. Computadora en 65, TCP puerto 5900 según el inventario operativo ya documentado. No hay routers, gateways, teléfonos IP ni cámaras IP independientes registrados en esta consulta.
- Hay **244 posiciones de canal** en `dvr_channels`. No equivalen necesariamente a 244 cámaras físicas activas ni a 244 sondeos de red: las cámaras se consultan agrupadas a través de cada DVR.
- Grabaciones automáticas: únicamente DVR **08 y 65**, ambos por movimiento, intervalo **3600 segundos** y búsqueda de las últimas **24 horas**. El DVR 03 conserva configuración de grabaciones deshabilitada.
- El código local del programador, servicio de diagnósticos, reloj, adaptador principal y evaluador de incidencias coincide por SHA-256 con Ubuntu. **El parser/buscador de eventos HDD local difiere del instalado**: no se consideró una corrección local pendiente como funcionalidad desplegada.

## Tabla completa de tareas de la aplicación

| Función | Intervalo real/configurado | Responsable | Dispositivos o alcance | Finalidad y dependencia |
| --- | --- | --- | --- | --- |
| Conexión/autenticación DVR e identidad | 15 min; 07, 17 y 35 cada 5 min | Ubuntu | 48 DVR de 01–45, 61, 64, 65 | Parte del diagnóstico general ISAPI, no un trabajador separado |
| Señal de cámaras | Mismo intervalo del diagnóstico anterior | Ubuntu | Canales de esos 48 DVR | Consulta conjunta de canales; señal, pérdida y estados no verificables |
| HDD: estado, capacidad, espacio y fallas explícitas | Mismo intervalo del diagnóstico general | Ubuntu | Discos de esos 48 DVR | Consulta de almacenamiento con alternativas controladas; espacio libre cero no prueba una falla |
| Eventos históricos HDD | Mismo intervalo del diagnóstico general | Ubuntu | Intento en los mismos DVR | Una consulta histórica acotada; no existe suscripción continua a eventos en vivo |
| Fecha/hora y zona horaria | **5 min**, independiente del intervalo general | Ubuntu | 48 DVR habilitados | Un trabajo separado dentro del mismo programador; compara reloj y zona por separado |
| Grabaciones por canal | **60 min**, búsqueda de **24 h** | Ubuntu | Solo DVR 08 y 65, 12 canales en total | Trabajo separado en el mismo programador; no descarga video |
| Disponibilidad TCP | **15 min** | Ubuntu | Computadora de sucursal 65 | Una conexión TCP al servicio autorizado; no demuestra salud del sistema operativo |
| Disponibilidad ICMP | Implementada, sin equipos configurados | Ubuntu | Ninguno actualmente | Ping limitado, cuando un equipo tenga ese método autorizado |
| Evaluación de incidencias | Al terminar cada comprobación automática pertinente | Ubuntu | Dispositivo/canal comprobado | No tiene un barrido ni temporizador independiente |
| Notificaciones internas | Al registrar transiciones de incidencia | Ubuntu/PostgreSQL | Incidencias automáticas | Generación por evento, no una nueva consulta al dispositivo |
| Despachador y comprobación de seguridad | Cada **1 s** | Ubuntu | Cola de trabajos habilitados | Sincroniza control y seguridad; no significa consultar cada DVR por segundo |
| Resumen y verificaciones de Alertas | Cada **30 s** con ventana visible y autorización | Windows | Datos almacenados de toda la instalación | Dos GET: resumen y primera página de incidencias; sin ISAPI |
| Tarjetas de Alertas e historial visible | Cada **30 s**, también precarga al autorizar | Windows | Incidencias guardadas | Paginación de activas + lista filtrada; puede añadir eventos del detalle seleccionado |
| Panel general / Resumen | Cada **30 s** cuando está visible y la casilla automática está marcada | Windows | Indicadores, sucursales y equipo desplegado | GET a PostgreSQL por API; casilla permite pausar esta actualización visual |
| Cámaras en Sucursales | Cada **30 s**, con sucursal seleccionada y sección visible | Windows | DVR de la sucursal seleccionada | Lista de inventario + una vista guardada por DVR; máximo dos lecturas simultáneas |
| Campana y notificaciones | Cada **30 s** con aplicación visible y autorización | Windows | Notificaciones guardadas, filtros/página actual | GET; no crea incidencias ni marca automáticamente como leídas |
| Historial de grabaciones del DVR seleccionado | Cada **30 s** tras consultar configuración con grabaciones habilitadas | Windows | DVR seleccionado, primera página | GET del historial. No ejecuta búsqueda ISAPI. El temporizador comprueba visibilidad del documento, no necesariamente de la pestaña del detalle |
| Renovación de sesión administrativa | Según caducidad, con margen de 1 min y máximo de **12 min** | Windows nativo + Ubuntu | Usuario Windows/equipo autorizado | Recupera DPAPI y solicita una sesión corta; no modifica permisos ni habilita dispositivos |
| Salud/conexión central y listado simple de sucursales | Al abrir, guardar URL o actualizar manualmente | Windows | Backend configurado | No tienen un ping periódico propio de 30 segundos; el resto de módulos hace sus lecturas periódicas |
| Registro/detección, diagnóstico manual y búsqueda manual | Solo por acción explícita | Ubuntu, solicitado por Windows | Un dispositivo autorizado | Fuera del cronograma automático; comparten protecciones y bloqueos de acceso |

Los intervalos se cuentan desde la programación/reclamo del trabajo y pueden demorarse por cola, seguridad, autorización, conexión o reinicio. No son garantías de tiempo real.

## Qué se configura y qué está fijado en código

| Parámetro | Origen y límites |
| --- | --- |
| Habilitación global, por sucursal y dispositivo | Persistida en PostgreSQL; requiere administración explícita. El inicio de Windows no la activa |
| Diagnóstico general y TCP/ICMP | `device_monitoring.interval_seconds`, configurable por dispositivo: API acepta 60–86400 s; predeterminado 900 s. La sonda liviana admite internamente 30 s, pero la configuración pública impone 60 s |
| Grabaciones | `device_recording_monitoring`: habilitación, intervalo 900–86400 s, período 15 min/24 h/7 días, movimiento/continua/desconocida, umbral de ausencia y excepciones por canal |
| Reloj | `CLOCK_INTERVAL_SECONDS=300` en código; no existe intervalo de reloj independiente editable desde la interfaz. La tabla guarda vencimientos, resultados y estado |
| Despachador | Código: pulso 1000 ms, separación mínima de arranques 1000 ms, espera inicial de 10000 ms |
| Concurrencia | Código: 2 trabajos automáticos globales y 2 en el proceso; grabaciones limitadas a 1 trabajo global a la vez |
| Lecturas Windows | Predeterminados de código: 30000 ms. Algunos módulos permiten inyección para pruebas, lo que no constituye una opción administrativa. Resumen tiene casilla de actualización automática |
| Recuperación de lecturas | Alertas y otros módulos aplican espera creciente hasta 120 s. No todos los módulos conservan datos del mismo modo: las tarjetas y el resumen de Alertas sí conservan la última respuesta válida |
| Autorización Windows | Renovación previa a la caducidad de sesión, máximo 12 min; fallos temporales nativos: 10, 30, 60 y después 300 s. Una autorización revocada no se reautoriza automáticamente |

## Frecuencia efectivamente observada en 24 horas

| Trabajo principal | Ejecuciones | Equipos distintos | Separación mediana observada | Duración media / p95 |
| --- | ---: | ---: | --- | --- |
| `automatic_clock` | 13.655 | 48 | 300,315 s | 105 / 185 ms |
| `automatic_isapi` | 5.015 | 48 | 900,932 s, mediana agregada | 374 / 1.266 ms |
| `automatic_recordings` | 48 | 2 | 3.600,798 s | 5.044 / 12.101 ms |
| `automatic_tcp` | 96 | 1 | 900,942 s | 7 / 8 ms |

En 07, 17 y 35, la mediana individual del diagnóstico general es de aproximadamente **300,32 s**. Sus máximos en la ventana rondan 902 s: hubo ejecuciones con el intervalo anterior de 15 minutos; no se presenta todo el día como si hubiera usado la configuración actual. El máximo agregado del reloj fue 603,46 s, el TCP 953,90 s y las grabaciones 3603,86 s. Son brechas observadas, no prueba de avería ni cumplimiento exacto del plazo nominal.

Total automático principal: **18.814 trabajos/24 h**, aproximadamente **784/h** y **13,1/min**. Con la configuración actual completamente estabilizada se esperan aproximadamente **798/h**: 216 diagnósticos DVR + 576 relojes + 4 TCP + 2 grabaciones. Las diferencias se explican, entre otros factores, por altas y cambios de intervalo durante la ventana.

La consulta puntual de vencimientos encontró **cero trabajos vencidos** de diagnóstico, reloj o grabaciones. Es una fotografía, no una demostración de que jamás exista cola.

## Consultas, registros y carga

Un trabajo de diagnóstico general realiza identificación/conectividad, canales modernos con alternativa legacy y almacenamiento con alternativas. En esta ventana hubo **24.991 intentos lógicos de endpoint**, aproximadamente 5 por diagnóstico. La ruta moderna de canales se recuperó con legacy; los 48 DVR tuvieron comprobaciones de señal guardadas. Las alternativas incompatibles no equivalen a una falla física.

El reloj añade aproximadamente una consulta lógica de hora por trabajo. Las 48 búsquedas de grabaciones guardaron **436 intentos lógicos**: 48 lecturas de reloj y **388 búsquedas** de segmentos, unas 8,1 búsquedas por trabajo. No sumar otra vez las búsquedas por canal: son desgloses de esas mismas operaciones. Cada consulta puede requerir más de un intercambio HTTP por autenticación Digest; los intentos abortados o no compatibles tampoco prueban tráfico transmitido. **No existe en esta auditoría una captura de paquetes o contador por destino que permita afirmar el número exacto de solicitudes HTTP físicas o bytes.**

Suma orientativa registrada: **39.082 operaciones lógicas ISAPI/24 h** (24.991 + 13.655 + 436), más 96 conexiones TCP. No incluye todas las operaciones manuales ni lecturas Windows. Equivale a unas 0,45 operaciones lógicas/s, distribuidas en el tiempo.

PostgreSQL contiene **69.601 filas de `checks`** creadas en la ventana, pero no son 69.601 diagnósticos: incluyen 25.048 detalles automáticos de canal, 24.991 detalles automáticos de endpoint general, 436 detalles de endpoint de grabación y 288 resultados por canal de grabación. También hubo 14 detecciones manuales, una verificación manual general y sus detalles. Los desgloses permiten conservar historial y fechas; no representan tareas separadas.

Estado de recursos: backend alrededor de **50,6 MiB** de memoria, límite 512 MiB, CPU limitada a 25% de un núcleo y máximo 128 tareas. CPU acumulada de proceso aproximadamente 416 segundos desde el arranque, equivalente a cerca de **0,69% de un núcleo** como media de ese período, no una medición instantánea ni del PostgreSQL. Host con unos **3,08 GiB disponibles**, sin presión visible de swap y carga observada 0,08 / 0,24 / 0,18. La base del piloto ocupa aproximadamente **105,7 MiB**. Estadísticas acumuladas de PostgreSQL: cero deadlocks; no se atribuye toda su actividad al monitoreo ni se confunden esos acumulados con la ventana de 24 horas.

Windows no deja en PostgreSQL un registro de cada GET ni tiene un único refresco compartido: sus módulos mantienen temporizadores independientes. Por cliente visible, el mínimo habitual de Alertas es 4 GET/30 s (resumen con primera página + tarjetas con página activa + lista histórica), más 1 de notificaciones y 1 del Panel si está visible. En Sucursales se añaden inventario y una vista por DVR seleccionado; el detalle puede añadir eventos o historial. Varias ventanas/equipos multiplican esas lecturas. La paginación y los reintentos alteran el total. No se abrió una sesión administrativa nueva para medirlo, porque emitirla escribiría en PostgreSQL.

## Persistencia y responsabilidades

| Datos/operación | Persistencia o efecto |
| --- | --- |
| Comprobaciones, fechas, duración, origen, intentos y resultados por componente/canal | `checks` y sus filas de detalle |
| Inventario, capacidades, último estado y señal observada | `devices`, `dvr_channels`; no se borran registros históricos |
| Vencimientos, reclamos, leases y resultados del programador | `device_monitoring`, `device_clock_monitoring`, `device_recording_monitoring`, control global |
| Políticas y evidencia de grabaciones | Expectativas por canal, evidencia de segmentos y firmas/perfiles horarios |
| Fallas, recuperación, doble confirmación e historial | `incidents`, `incident_events`, estados/cursor de reglas y evidencia HDD |
| Notificaciones y lectura | Tablas de notificaciones y auditoría. Marcar leído es una escritura administrativa explícita |
| Sesiones Windows | `admin_sessions` y auditoría de autorización guardan hashes/fechas; la renovación es una operación administrativa de sesión, no un diagnóstico |
| Refrescos de Panel, Alertas, campana, cámaras e historial | GET a datos guardados, renderizado Windows. No hacen ISAPI, no abren/cierran incidencias ni cambian horarios de monitoreo |

El backend sigue trabajando con Windows cerrado. Cerrar Windows elimina esos GET y sus renovaciones de sesión, sin pausar el monitoreo persistente de Ubuntu.

## Programador, exclusión y capacidad para 65 sucursales

Diagnóstico general, reloj, grabaciones y conectividad comparten **el mismo `createMonitoringService`**. Tienen vencimientos separados y selección por antigüedad; cámaras y HDD no tienen cron propio. Las grabaciones no son un demonio independiente.

La selección usa control transaccional global, `FOR UPDATE`/`SKIP LOCKED`, tokens de reclamo y leases persistidos: 60 s para diagnóstico/reloj y 120 s para grabaciones. Evita duplicar el mismo equipo entre instancias. Grabaciones tienen un cupo global adicional de uno. Bloqueos de diagnóstico por equipo y validaciones de autorización/credenciales/transporte también se aplican; las consultas manuales no son una cola paralela ilimitada.

Plazos: diagnóstico general hasta 20 s; transporte ordinario 4 s por solicitud; reloj rechaza una medición que supere 5 s como no fiable; grabaciones automáticas 45 s, 64 búsquedas globales por trabajo, 4 búsquedas por canal y 4 páginas por intervalo. **El límite de 4 es de consultas por canal, no de cuatro cámaras.** La detección de dispositivo usa métodos compatibles y consultas opcionales acotadas, pero es manual.

Proyección aritmética, no ensayo nuevo: 65 DVR con diagnóstico cada 15 min, reloj cada 5 min y grabaciones cada hora producirían **1.105 trabajos/h**; una computadora TCP a 15 min añade 4, total **1.109/h**. Mantener tres DVR a 5 min añade otros 24/h. El techo de separación es un inicio/s y hay dos trabajos simultáneos; el tiempo que ocupan esos cupos también limita la capacidad.

Usando las latencias medias registradas, el escenario homogéneo de 65 DVR consumiría aproximadamente **507 segundos-cupo/h**, cerca del 7% de los dos cupos disponibles, **antes de sumar el gasto adicional de autorización, seguridad, PostgreSQL y cierre del trabajo**. Es una aproximación optimista, no una medición de ocupación completa del trabajador. Esa extrapolación es favorable para respuestas similares a las actuales, pero no certifica una expansión real: canales, segmentos, firmware, latencia y fallos cambian el costo. Con respuestas lentas o timeouts, los límites de dos trabajos y una grabación pueden formar cola. Tampoco prueba permisos de red, credenciales o capacidad para sondear otros tipos de equipos todavía no registrados. No se hicieron sondeos masivos ni pruebas de carga.

El propio pulso de un segundo genera lecturas/transacciones PostgreSQL de sincronización, seguridad y reclamo aun cuando no haya un diagnóstico vencido. No hay un contador instrumentado de sentencias SQL por pulso/trabajo ni trazas de todas las lecturas Windows; no se inventa una cifra exacta de carga SQL total.

## Incidencias y recuperación

La regla general exige **dos comprobaciones automáticas consecutivas** de falla y dos satisfactorias para resolver; una consulta manual no sustituye la confirmación automática. Se preservan apertura, primera/última detección, recuperación y transiciones. La unicidad por dispositivo/problema/canal y los cursores evitan duplicados. Un resultado desconocido, error de autenticación, TLS, interrupción o cambio de destino no confirma una falla física ni una recuperación. Las lecturas desconocidas rompen las rachas; saltos de comprobaciones, cambios de política/destino o resultados interrumpidos también pueden reiniciarlas.

- Conectividad: ausencia de comunicación confirmada, sin atribuirla a un corte de luz o Internet sin evidencia.
- Señal: pérdida explícita de canal, independiente de sus grabaciones anteriores.
- HDD puntual: falla explícita del disco. Un formato inválido o espacio libre cero no bastan.
- Grabaciones: ausencia solo puede confirmar falla bajo una política continua validada y evidencia suficiente. Movimiento/desconocida no abre una falla por búsqueda vacía.
- Fecha/hora: fecha distinta a Paraguay o desfase estrictamente mayor de una hora. Zona diferente de UTC−03:00 se evalúa por separado. Dos lecturas válidas, compatibles en política/destino y separadas por no más de **450 s**; una brecha mayor reinicia la racha. Recuperación típica de reloj 5–10 min según cuándo se corrija, más latencia/cola. Con diagnóstico de 15 min, conexión/señal/HDD pueden necesitar aproximadamente 15–30 min.
- **Excepción importante HDD:** un evento histórico explícito y validado de fallo puede abrir directamente una incidencia crítica, con deduplicación por huella. La recuperación exige evidencia de recuperación compatible y verificaciones normales posteriores; `status=ok` aislado no cancela un evento activo. No es correcto afirmar que absolutamente todas las incidencias usan dos fallas de estado puntual.

En la ventana auditada, todos los intentos históricos HDD clasificados fueron incompatibles; no se confirmó un evento real de lectura/escritura por esa vía. El diagnóstico de estado del disco sí funciona. El formato local `metaId` pendiente difiere del desplegado; no se ha desplegado ni corregido nada durante esta auditoría.

En la primera fotografía SQL había **18 incidencias abiertas de señal** y ninguna abierta de los otros tipos; los registros resueltos permanecen en el historial. Esta cifra puede cambiar con el monitoreo existente.

## Mantenimiento automático independiente

| Tarea | Intervalo observado/configurado | Responsable | Alcance y finalidad |
| --- | --- | --- | --- |
| Guardián de seguridad/recursos | 60 s **después de terminar** la ejecución anterior; precisión 5 s | systemd Ubuntu | Integridad, permisos, recursos y controles del monitor; puede impedir operación insegura; no consulta DVR |
| Backup cifrado | Diario, 02:30; precisión 5 min + demora aleatoria hasta 10 min; persistente | systemd Ubuntu | Respaldo del piloto y mantenimiento acotado asociado. Último disparo 13/11 02:34:31; no es una garantía de inicio exacto a las 02:30 |
| Recuperación del backend | Ante fallo y arranque del servidor | systemd Ubuntu | Servicio independiente habilitado; conserva el control persistente y la espera de arranque del programador |
| Rotación/mantenimiento del sistema | Timers existentes de Ubuntu, separados | Ubuntu | Se observaron logrotate diario, sysstat cada 10 min y otros timers del sistema. No son monitores de sucursales ni se modificaron |

El guardián tiene su propio límite CPU 5%, memoria 96 MiB y 16 tareas; backup CPU 15%, memoria 192 MiB y 32 tareas según las unidades observadas. No se ejecutó respaldo ni restauración durante esta auditoría. No hay actualización automática de la aplicación Tauri configurada por este proyecto; publicar un cliente nuevo es un procedimiento explícito.

## Límites del informe

Las cifras de ejecución provienen de historial real, no de pruebas nuevas. Los GET de Windows se auditan por código y el cliente validado en la etapa anterior; no se inventó una medición de todas las computadoras de Soporte. No se inspeccionaron secretos ni se crearon sesiones administrativas para obtener estadísticas. Se preservaron configuración, inventario, historial, servicios y DVR. Los anexos siguientes permiten revisar el alcance dispositivo por dispositivo, sin recomendar ajustes todavía.

## Anexo: inventario y frecuencias por dispositivo

| Sucursal | ID | Tipo | Método general | Intervalo general | Mediana real general | Reloj | Grabaciones |
| --- | ---: | --- | --- | --- | --- | --- | --- |
| 01 | 5 | dvr | isapi | 15 min | 900.94 s | 5 min | Deshabilitadas |
| 02 | 10 | dvr | isapi | 15 min | 900.94 s | 5 min | Deshabilitadas |
| 03 | 11 | dvr | isapi | 15 min | 900.94 s | 5 min | Deshabilitadas |
| 04 | 12 | dvr | isapi | 15 min | 900.94 s | 5 min | Deshabilitadas |
| 05 | 13 | dvr | isapi | 15 min | 900.94 s | 5 min | Deshabilitadas |
| 06 | 27 | dvr | isapi | 15 min | 900.94 s | 5 min | Deshabilitadas |
| 07 | 14 | dvr | isapi | 5 min | 300.32 s | 5 min | Deshabilitadas |
| 08 | 6 | dvr | isapi | 15 min | 900.94 s | 5 min | 60 min; 24h; movimiento |
| 09 | 15 | dvr | isapi | 15 min | 900.94 s | 5 min | Deshabilitadas |
| 10 | 16 | dvr | isapi | 15 min | 900.94 s | 5 min | Deshabilitadas |
| 11 | 17 | dvr | isapi | 15 min | 900.94 s | 5 min | Deshabilitadas |
| 12 | 18 | dvr | isapi | 15 min | 900.94 s | 5 min | Deshabilitadas |
| 13 | 19 | dvr | isapi | 15 min | 900.94 s | 5 min | Deshabilitadas |
| 14 | 20 | dvr | isapi | 15 min | 900.94 s | 5 min | Deshabilitadas |
| 15 | 21 | dvr | isapi | 15 min | 900.94 s | 5 min | Deshabilitadas |
| 16 | 22 | dvr | isapi | 15 min | 900.94 s | 5 min | Deshabilitadas |
| 17 | 23 | dvr | isapi | 5 min | 300.32 s | 5 min | Deshabilitadas |
| 18 | 24 | dvr | isapi | 15 min | 900.94 s | 5 min | Deshabilitadas |
| 19 | 25 | dvr | isapi | 15 min | 900.94 s | 5 min | Deshabilitadas |
| 20 | 29 | dvr | isapi | 15 min | 900.94 s | 5 min | Deshabilitadas |
| 21 | 30 | dvr | isapi | 15 min | 900.94 s | 5 min | Deshabilitadas |
| 22 | 31 | dvr | isapi | 15 min | 900.94 s | 5 min | Deshabilitadas |
| 23 | 32 | dvr | isapi | 15 min | 900.95 s | 5 min | Deshabilitadas |
| 24 | 33 | dvr | isapi | 15 min | 900.94 s | 5 min | Deshabilitadas |
| 25 | 34 | dvr | isapi | 15 min | 900.94 s | 5 min | Deshabilitadas |
| 26 | 8 | dvr | isapi | 15 min | 900.94 s | 5 min | Deshabilitadas |
| 27 | 35 | dvr | isapi | 15 min | 900.94 s | 5 min | Deshabilitadas |
| 28 | 36 | dvr | isapi | 15 min | 900.94 s | 5 min | Deshabilitadas |
| 29 | 37 | dvr | isapi | 15 min | 900.94 s | 5 min | Deshabilitadas |
| 30 | 38 | dvr | isapi | 15 min | 900.94 s | 5 min | Deshabilitadas |
| 31 | 39 | dvr | isapi | 15 min | 900.94 s | 5 min | Deshabilitadas |
| 32 | 40 | dvr | isapi | 15 min | 900.94 s | 5 min | Deshabilitadas |
| 33 | 41 | dvr | isapi | 15 min | 900.94 s | 5 min | Deshabilitadas |
| 34 | 42 | dvr | isapi | 15 min | 900.94 s | 5 min | Deshabilitadas |
| 35 | 43 | dvr | isapi | 5 min | 300.32 s | 5 min | Deshabilitadas |
| 36 | 44 | dvr | isapi | 15 min | 900.95 s | 5 min | Deshabilitadas |
| 37 | 45 | dvr | isapi | 15 min | 900.94 s | 5 min | Deshabilitadas |
| 38 | 46 | dvr | isapi | 15 min | 900.94 s | 5 min | Deshabilitadas |
| 39 | 48 | dvr | isapi | 15 min | 900.94 s | 5 min | Deshabilitadas |
| 40 | 47 | dvr | isapi | 15 min | 900.95 s | 5 min | Deshabilitadas |
| 41 | 49 | dvr | isapi | 15 min | 900.94 s | 5 min | Deshabilitadas |
| 42 | 50 | dvr | isapi | 15 min | 900.94 s | 5 min | Deshabilitadas |
| 43 | 51 | dvr | isapi | 15 min | 900.94 s | 5 min | Deshabilitadas |
| 44 | 52 | dvr | isapi | 15 min | 900.94 s | 5 min | Deshabilitadas |
| 45 | 53 | dvr | isapi | 15 min | 900.95 s | 5 min | Deshabilitadas |
| 61 | 7 | dvr | isapi | 15 min | 900.94 s | 5 min | Deshabilitadas |
| 64 | 26 | dvr | isapi | 15 min | 900.94 s | 5 min | Deshabilitadas |
| 65 | 1 | dvr | isapi | 15 min | 900.94 s | 5 min | 60 min; 24h; movimiento |
| 65 | 4 | computer | tcp_connect | 15 min | 900.94 s | No aplica | Deshabilitadas |


const fs=require('fs'),path=require('path'),crypto=require('crypto');const read=f=>JSON.parse(fs.readFileSync(__dirname+'/'+f,'utf8').replace(/^\uFEFF/,''));const d=read('EVIDENCIA.json'),s=read('SUPLEMENTO.json'),a=read('ANALISIS.json'),sim=read('SIMULACION.json');const num=(x,n=2)=>Number(x).toFixed(n);const stats=values=>{const x=values.filter(Number.isFinite).sort((a,b)=>a-b);if(!x.length)return {n:0};const q=p=>{const r=(x.length-1)*p;return x[Math.floor(r)]+(x[Math.ceil(r)]-x[Math.floor(r)])*(r-Math.floor(r))};return {n:x.length,min:x[0],avg:x.reduce((n,v)=>n+v,0)/x.length,p50:q(.5),p95:q(.95),max:x.at(-1)}};const latest=new Map();for(const c of d.checks)if(c.type==='automatic_isapi')latest.set(c.device,c);const signal={},hdd={};for(const c of latest.values()){hdd[c.storage_state]=(hdd[c.storage_state]||0)+1;for(const ch of c.channels)signal[ch.state]=(signal[ch.state]||0)+1;}
const perDevice=a.inventory.map(dev=>({branch:dev.branch,device:dev.device,model:dev.model,firmware:dev.firmware,configured_general_seconds:dev.interval,enabled:dev.device_enabled&&dev.branch_enabled,clock_seconds:300,recording_enabled:!!dev.recording_enabled,recording_interval:dev.recording_interval,recording_period:dev.recording_period,recording_policy:dev.recording_mode,cadences:d.cadences.filter(c=>c.device===dev.device)}));
const transitions={};for(const p of ['connection','signal','clock','hdd','recording'])transitions[p]={open:stats(a.timing.filter(e=>e.problem===p&&e.event==='opened').map(e=>e.first_to_open_s)),recovery:stats(a.timing.filter(e=>e.problem===p&&e.event==='recovered').map(e=>e.pending_to_recovery_s)),events:a.incidentTransitions[p]||{}};
const gapRows=[];for(const c of perDevice){const seq=d.checks.filter(x=>x.type==='automatic_isapi'&&x.device===c.device);for(let i=1;i<seq.length;i++){const gap=(Date.parse(seq[i].start)-Date.parse(seq[i-1].start))/1000;if(gap>c.configured_general_seconds*1.5)gapRows.push({branch:c.branch,from:seq[i-1].start,to:seq[i].start,gap_seconds:gap});}}
const rawQueries=d.checks.filter(c=>c.type==='automatic_isapi').reduce((n,c)=>n+c.attempts.length,0);const perHourQueries=perDevice.reduce((n,dev)=>{const own=d.checks.filter(c=>c.device===dev.device&&c.type==='automatic_isapi');return n+(own.length?60*own.reduce((x,c)=>x+c.attempts.length,0)/own.length:0)},0);const channelRows=d.checks.filter(c=>c.type==='automatic_isapi').reduce((n,c)=>n+c.channels.length,0),recordingRows=d.checks.filter(c=>c.type==='automatic_recordings').reduce((n,c)=>n+c.channels.length,0);const rowInserts=d.checks.length+channelRows+rawQueries+recordingRows+d.groups.automatic_recordings.attempts;
const derived={window:{start:d.window_start,end:d.window_end,time_zone:'America/Asuncion'},intervalDistribution:a.intervalDistribution,perDevice,groups:a.kinds,transitions,latestSignals:signal,latestHdd:hdd,gapsOver150Percent:gapRows,rowsInsertedInferredFromCommittedChecks:rowInserts,logicalIsapiOperations:rawQueries+(d.groups.automatic_clock.checks-288)+d.groups.automatic_recordings.attempts,weightedProjectionGeneralQueriesPerHourAt60Seconds:perHourQueries,projectedQueriesPerHourWithExistingClockAndRecordings:perHourQueries+756+316/24,queueSnapshots:s.queue.map(x=>({at:x.at,pending:x.pending,max_lateness_seconds:x.max_lateness_seconds,leases:x.leases,expired:x.expired})),pilotReverted:s.pilot['WATCH-STATUS.json'],deployedSourceVerified:true};fs.writeFileSync(__dirname+'/RESULTADOS.json',JSON.stringify(derived,null,2));
fs.writeFileSync(__dirname+'/CADENCIAS.csv','sucursal,dispositivo,tipo,intervalo_configurado_s,comprobaciones,separacion_media_s,p95_separacion_s,max_separacion_s,duracion_media_ms,p95_duracion_ms,errores,timeouts\n'+perDevice.flatMap(dev=>dev.cadences.map(c=>[dev.branch,dev.device,c.type,c.type==='automatic_clock'?300:c.type==='automatic_recordings'?dev.recording_interval:dev.configured_general_seconds,c.checks,c.gaps_seconds.avg??'',c.gaps_seconds.p95??'',c.gaps_seconds.max??'',c.duration_ms.avg??'',c.duration_ms.p95??'',c.errors,c.timeouts].join(','))).join('\n'));
const generalKinds=Object.entries(a.kinds).map(([key,v])=>'| '+key+' | '+v.checks+' | '+num(v.duration_ms.avg)+' ms | '+num(v.duration_ms.p95)+' ms | '+num(v.duration_ms.max)+' ms |').join('\n');
const inventoryRows=perDevice.map(dev=>{const c=dev.cadences.find(x=>x.type==='automatic_isapi');return '| '+String(dev.branch).padStart(2,'0')+' | '+dev.device+' | '+dev.configured_general_seconds+' | '+(c?.checks??0)+' | '+num(c?.gaps_seconds.avg??NaN,3)+' | '+num(c?.gaps_seconds.p95??NaN,3)+' | '+num(c?.gaps_seconds.max??NaN,3)+' |'}).join('\n');
const report=`# Auditoría de frecuencia real DVR — 25/11/2026

## Conclusión

**Los 63 DVR no se comprueban cada minuto.** Hay 60 diagnósticos generales configurados a 900 s y tres a 300 s: sucursales **07, 17 y 35**. Comunicación autenticada, señal y HDD comparten ese diagnóstico. Los relojes tienen agenda independiente de 300 s. Grabaciones: únicamente **08 y 65**, cada 3.600 s y con período consultado de 24 horas.

No corresponde activar 60 s con el programador actual: exige **4.542 trabajos/hora**, conservando relojes, dos verificaciones horarias de grabaciones y cuatro sondeos TCP por hora; el despacho actual está limitado a **un inicio/segundo = 3.600/hora**, además de dos cupos compartidos. El límite se incumple incluso antes de agotar CPU o memoria.

## Alcance, fecha y evidencia

- Ventana exacta: **24/11/2026 09:00:33,885 → 25/11/2026 09:00:33,885, Paraguay**; 24 horas completas.
- Recopilación directa por SSH con identidad del host verificada mediante known_hosts. Contraseñas ingresadas en prompts SSH/sudo; no guardadas en archivos.
- Base: \`laplata_monitor_pilot\`, PostgreSQL 16.15. Todas las consultas se ejecutaron en transacciones **READ ONLY**, con límites de sentencia de 10–15 s y de espera por locks de 1 s, finalizadas mediante ROLLBACK. No hubo consultas a DVR ni API de diagnósticos.
- Despliegue real Ubuntu: **${d.deployment.stage}**, revisión ${d.deployment.revision}, ID \`${d.deployment.id}\`.
- [Evidencia principal](EVIDENCIA.json), [suplemento](SUPLEMENTO.json), [resultados calculados](RESULTADOS.json), [inventario](INVENTARIO.csv), [cadencias por dispositivo/tipo](CADENCIAS.csv).

La primera lectura de cola falló en el analizador local porque PostgreSQL devolvió un JSON compuesto con saltos de línea. Se corrigió únicamente el recolector de auditoría y se repitió esa sección. El suplemento contiene tres lecturas válidas; no se modificaron PostgreSQL ni el backend para obtenerlas. La evidencia original se conserva, incluido ese error.

## Código realmente instalado

Se verificaron hashes de 13 rutas de backend. Diez coincidieron con el proyecto local. El programador y su router difieren, y **\`backend/src/monitoring/global-interval.js\` no está instalado en Ubuntu**. Se recuperaron en lectura los dos archivos productivos diferentes y se conservaron en [collected-code](collected-code/), contrastando su contenido con los hashes del servidor.

La conclusión sobre intervalos y capacidad usa el **programador instalado**, no la implementación global pendiente del repositorio. La habilitación global persistente sí está activa, revisión 1. No se registraron cambios administrativos de intervalos en monitoring_audit durante la ventana auditada. La configuración individual es la fuente efectiva; el valor predeterminado para una nueva agenda es 900 s. Las sucursales y los dispositivos deben estar habilitados y activos; los retirados/reemplazados quedan fuera.

## Tabla de frecuencia, detección y confirmación

Los tiempos de detección siguientes se cuentan desde una falla física que ocurra entre sondeos; son rangos nominales condicionados a conexión, seguridad y agenda disponibles. La auditoría **no conoce el instante físico exacto** en que se desenchufó un DVR o una cámara. La columna confirmación se cuenta desde la primera evidencia, no desde el comienzo físico.

| Tipo | Configurado | Observado | Cobertura | Primera detección nominal | Confirmación / recuperación | ¿Cada minuto con el sistema actual? |
|---|---|---|---|---|---|---|
| Conectividad DVR | 15 min; 5 min en 07/17/35 | Habitualmente ~901 s / ~300,4 s; hubo máximos generales de 1.911,962 s | 63 DVR; se valida dentro del diagnóstico ISAPI | 0–15 min o 0–5 min, más ejecución/espera | Otra lectura normal: +15 o +5 min; recuperación también dos lecturas válidas | No para los 63; límite de despacho |
| Autenticación ISAPI | Mismo ciclo general | 6.603 ciclos; 6.443 con autenticación positiva | 63 programados; 62 positivos en la última observación individual de la ventana | Hasta el ciclo siguiente | Rechazar credenciales no confirma daño ni desconexión física | No hay tarea separada a 60 s |
| Señal de cámaras | Mismo ciclo general | 6.603 respuestas de diagnóstico general | 304 canales inventariados; último resultado: 209 con señal, 23 sin señal, 72 no verificables | 0–15 / 0–5 min cuando el endpoint aporta evidencia | Segunda pérdida confirmada: +15 / +5 min; dos éxitos para recuperar | No con el despacho actual; usar lecturas masivas por DVR, no por canal |
| Salud HDD | Mismo ciclo general | Lectura fresca en cada ciclo que consigue comunicación | Últimas observaciones: 62 HDD normales, 1 no verificable | 0–15 / 0–5 min para un estado HDD explícito | Dos fallas/éxitos; eventos HDD confirmados tienen reglas específicas | Mantenerlo separado de una futura sonda rápida; no ampliar sin validar |
| Grabaciones | 60 min; ventana histórica 24 h | Media 3.600,731 s; p95 3.601,328 s | Solo 08 (canales 01–08) y 65 (01–04), todos por movimiento | Consulta 0–60 min; ausencia por movimiento no prueba falla | Solo la política continua explícita y evidencia suficiente pueden confirmar ausencia tras dos lecturas; +60 min entre ellas | No recomendable para búsquedas pesadas |
| Fecha/hora | 300 s | Media 300,434 s; p95 301,310 s; máximo 344,353 s | 63 agendas; sucursal 28 no consultó realmente el reloj por cooldown | 0–5 min para una lectura verificable | Otra lectura: ~5 min; dos para recuperar; intervalos >450 s rompen continuidad | No hace falta reducirlo; conservar independencia |
| Visualización Windows | 30 s tras terminar cada consulta, con reintentos limitados | Confirmado por código r4 y validación de entrega del 24/11, no cronómetro en cada PC durante estas 24 h | Cliente abierto, visible, conectado y autorizado | Después del COMMIT, siguiente consulta satisfactoria: ~0–30 s + red/consulta | No confirma fallas; solo muestra resultados guardados | No es un sondeo ISAPI |

Un DVR a 15 minutos puede tardar nominalmente **15–30 minutos desde el comienzo físico de una falla hasta la apertura**, más consulta/cola; a cinco minutos, **5–10 minutos**. Recuperación: rango equivalente desde la reparación hasta dos lecturas normales. Errores, lecturas desconocidas, saltos de agenda o bloqueo de seguridad pueden alargarlo. No hay un SLA máximo garantizado por esos rangos.

Las diferencias de zona horaria son informativas: no generan por sí solas una incidencia. El reloj local abre crítica por fecha incorrecta o desfase >15 minutos, con dos observaciones verificables.

## Ejecución real de 24 horas

| Tipo de trabajo padre | Ejecutados | Duración media | p95 interpolado | Máximo |
|---|---:|---:|---:|---:|
${generalKinds}

Total: **24.861 trabajos padre**, todos terminados. No se suman como nuevos sondeos las filas auxiliares por canal o endpoint. La proyección a futuro debe considerar esas filas: se infieren **${rowInserts.toLocaleString('en-US')} inserciones en checks** asociadas a estos trabajos, incluidos 31.388 resultados generales por canal, 15.034 endpoints generales, 288 resultados por canal de grabación y 316 endpoints de grabaciones. Esta cantidad se deriva del contrato persistido y del código, no de un contador de INSERT de PostgreSQL.

General: 3.111 OK, 2.116 advertencias, 1.215 críticos y 161 errores. Las advertencias/parcialidad no equivalen a fallas físicas. Categorías de error general: **159 timeout y 2 no_connection**. Un timeout de un componente no debe considerarse automáticamente pérdida completa de comunicación: 6.443 ciclos conservaron autenticación positiva.

Relojes: **17.428 verificables**, 394 timeout, cuatro sin comunicación y **288 authentication_cooldown**, total 686 no verificables. Los 319 resultados warning dentro de los verificables son estados de reloj/política, no errores de transporte.

Grabaciones: 48 trabajos, 44 warning y cuatro error; categorías 43 normal, cuatro timeout y una respuesta inválida. Un warning puede indicar revisión parcial de intervalos antiguos aunque exista un segmento reciente comprobado. TCP: 96 resultados satisfactorios de un equipo independiente, cada 900 s; no son 96 comprobaciones de cada DVR.

### Intervalo real y saltos

- 07: 287 generales, media 300,547 s, p95 301,305 s, máximo 343,339 s.
- 17: 288 generales, media 300,393 s, p95 301,278 s, máximo 302,277 s.
- 35: 288 generales, media 300,393 s, p95 301,283 s, máximo 302,293 s.
- El piloto original **01–05 está a 900 s**, con 96 ciclos por DVR y medias ~901 s.
- Hubo seis separaciones generales mayores a 1,5 veces el intervalo: **13, 33, 44, 53, 54 y 57**, de 1.864,868 a 1.911,962 s, alrededor del 25/11 03:05 Paraguay. Son saltos entre comprobaciones guardadas, no una medición directa de espera en cola.
- La auditoría de control registró \`runtime_blocked/database_unavailable\` a las 03:05:51,480 y \`runtime_recovered\` a las 03:05:51,938: unos **0,458 s** entre registros. Coincide temporalmente con los ciclos ausentes, pero no prueba por sí solo la causa de cada salto. El reclamo adelanta next_due_at antes de ejecutar; un trabajo ocupado/error anterior a insertar check puede consumir un ciclo. Falta una traza histórica de claims para atribuir cada caso con certeza.

### Cola, recursos y estabilidad

Concurrencia máxima observada de checks padre: **2**. Los leases y locks limitan la ejecución entre procesos; las grabaciones usan además un solo carril. General, reloj, grabaciones y TCP/ICMP comparten cupos. No hay una cola separada rápida para confirmar fallas.

Tres fotografías de cola, tomadas 09:03:50–09:03:54 Paraguay: pendientes **1 → 0 → 0**, mayor retraso **0,198475 s**, cero leases vencidos y cero leases activos en esas fotografías. No existe aquí una serie histórica suficiente para afirmar esos valores durante todo el día.

Suma de duraciones guardadas: ~**3,40% de los dos cupos** en 24 h; no es CPU ni incluye todo el tiempo de preparación SQL, espera por lock y COMMIT.

Ubuntu: dos vCPU, ~3,82 GiB de RAM; ~2,95 GiB disponibles. Backend **56,23 MiB**, pico **58,98 MiB**, 11 tareas. Muestra de tres segundos: backend ~**0,17% de un núcleo**, host ~**1,50%**; carga 0,24 / 0,17 / 0,19. Son muestras actuales, no promedios ni p95 de 24 h. Los límites efectivos son 25% de un núcleo, 512 MiB y 128 tareas.

Backend activo/habilitado, NRestarts=0, arranque registrado el 23/11 11:31:58 Paraguay. Guard timer y backup timer activos/habilitados; guard service inactivo entre disparos es normal para oneshot. Journal del guardián: 1.130 finalizaciones satisfactorias; cero mensajes failed en la captura de 3.390 líneas, no truncada por el límite 5.000. El journal del backend no contiene líneas en la ventana; los fallos de DVR se consultaron en checks, no se deducen de un journal vacío.

Base: ~809 MiB, cuatro backends en la fotografía y cero deadlocks acumulados. Las estadísticas de temporales son acumulativas, no una medida de uso del monitor en estas 24 h. No hay telemetría histórica de CPU/RAM/cola con la que reconstruir sus percentiles diarios.

## Confirmación, recuperación y notificación

Conexión, señal y HDD consumen únicamente observaciones normalizadas, recientes y de comprobaciones automáticas válidas. Fallas desconocidas, autenticación y respuestas incompatibles no prueban daño. Una observación desconocida corta la racha; cambios de destino o discontinuidades también pueden reiniciarla. Las grabaciones tienen evaluación y cursor independientes. El reloj mantiene su propio estado y máximo de separación de 450 s.

No se encontró reintento rápido tras la primera falla: el siguiente intento sigue en el ciclo normal. Alternativas de endpoint y negociación Digest ocurren dentro de una comprobación y **no cuentan como segunda confirmación**. La interfaz cada 30 s tampoco crea evidencia nueva.

Transiciones reales en esta ventana:

| Tipo | Aperturas | Recuperaciones | Primera evidencia → apertura | Primera recuperación pendiente → resolución |
|---|---:|---:|---|---|
| Conexión | 7 | 7 | 300,298–302,291 s en 17; ~900,829–900,914 s en equipos a 15 min | 299,987–300,162 s en 17; ~899,721–901,038 s en los demás |
| Señal | 2 | 1 | 900,846 y 900,979 s | 902,025 s |
| Reloj | 5 | 7 | 299,761–301,656 s | 300,273–301,398 s |
| HDD | 0 | 0 | No medible en esta ventana | No medible en esta ventana |
| Grabaciones | 0 | 0 | No medible; no se provocaron fallas | No medible |

No hay incidencias automáticas activas duplicadas por clave dispositivo/tipo/canal. Un evento HDD explícito de lectura/escritura es una excepción a la simple doble lectura de status: puede abrir incidencia de inmediato al recuperarse como evento confirmado; el status=ok no basta para cerrar evidencia HDD activa sin recuperación real y lecturas normales.

Eventos y notificaciones comparten el mismo timestamp persistido. **Eso no prueba una latencia real de cero segundos**: el trigger copia la fecha del evento y ambos quedan visibles tras el COMMIT. Windows los obtiene en su próxima consulta satisfactoria (~30 s nominales). Si está cerrado, oculto, sin red o sin autorización, no existe garantía de aviso visual a 30 s; el backend conserva el historial y continúa independientemente. Los reintentos de UI pueden ampliarse a 60/120 s. No se midió el instante de aparición en cada PC ni se enviaron notificaciones externas.

### Hallazgo específico: reloj de sucursal 28

Sus **288 comprobaciones horarias** terminaron en \`authentication_cooldown\`, sin lectura real de hora, mientras los generales autenticaron correctamente durante la ventana. La consulta de protección busca cualquier check reciente con category=authentication, incluyendo los propios checks horarios de cooldown que vuelve a guardar. Esto **permite autoextender el bloqueo** cada cinco minutos. No demuestra una contraseña incorrecta vigente. Se recomienda investigar/corregir ese alcance en una etapa autorizada antes de aumentar frecuencias. No se modificó aquí.

## Grabaciones: cobertura y límites

- Solo **08 y 65** están habilitados: 24 ejecuciones cada uno. Los otros **61 DVR no tienen monitoreo automático de grabaciones activo**; eso no demuestra incompatibilidad del firmware ni grabación correcta.
- 08: canales **01–08**; 65: **01–04**. Los doce tienen política **motion**, gap_minutes=60; sin políticas continuas especiales por canal.
- Intervalo 3.600 s; período consultado **24 h**, empezando por intervalos recientes. Encontrar el segmento más reciente permite dejar intervalos antiguos sin recorrer: no acredita continuidad completa de las 24 h.
- Hubo **268 búsquedas** más **48 consultas de hora**, 316 operaciones lógicas. Los límites automáticos son 64 búsquedas por DVR, cuatro páginas, cuatro búsquedas por canal y 45 s totales; una sola grabación automática en curso. No se descargan videos.
- En 08: 158 observaciones recording_confirmed, una recording_found y 33 unverified. Cuatro búsquedas fallidas por timeout dejaron ocho canales no verificables cada vez; otra respuesta inválida afectó al canal 04. El canal 03 tuvo un segmento encontrado sin poder afirmar actualidad suficiente. No se clasificaron como fallas confirmadas por ausencia.
- En 65: las 96 observaciones de canal tuvieron recording_confirmed.
- Las últimas búsquedas individuales de ambos DVR encontraron segmentos recientes en sus doce canales. Esto no transforma en verificables los episodios anteriores ni garantiza grabación continua.
- Para política motion o unknown, ausencia de segmentos **no abre incidencia por sí sola**. Una política continuous explícita exige una ventana sin segmentos suficientemente cubierta o un segmento más reciente confirmado demasiado antiguo, y luego dos comprobaciones de falla. Con gap_minutes=60 e intervalo=60 min, no corresponde prometer detección en un minuto: el umbral y la confirmación pueden llevar horas. Error, reloj no fiable o búsqueda incompleta pueden mantener el estado no verificable indefinidamente.

## Piloto 01–05: resultado real

Se activó el 16/11 a las **11:08:03,927** Paraguay y el observador registró reversión a las **11:36:25,837**; la API terminó de restaurar cinco equipos a 900 s a las **11:36:30,063**, sin conflictos. Duró ~28 min; **no completó 24 horas**. Actualmente 01–05 siguen a 900 s.

Las tres últimas muestras con al menos veinte checks tuvieron p95 generales **2.217 ms, 2.119,4 ms y 2.119,4 ms**, sobre el límite conservador de 2.000 ms. En ellas: cero pendientes, cero leases vencidos, relojes ~301,295 s y CPU baja. La lógica del observador confirma que esa condición durante tres lecturas requiere revertir. Por lo tanto, **la causa evidenciada es el criterio de latencia del piloto, no una saturación CPU/cola demostrada**. No se volvió a activar ni se cambió su umbral.

## Viabilidad de 60 segundos

| Escenario | General/h | Reloj/h | Grabaciones/h + TCP/h conservados | Total/h | Techo del despacho |
|---|---:|---:|---:|---:|---:|
| Configuración actual de 63 DVR | 276 | 756 | 2 + 4 | 1.038 | 3.600 |
| 63 DVR generales cada 60 s | 3.780 | 756 | 2 + 4 | 4.542 | 3.600 |
| 65 DVR generales cada 60 s, sin ampliar grabaciones | 3.900 | 780 | 2 + 4 | 4.686 | 3.600 |

El mismo general ya reúne comunicación, autenticación, señal y HDD. Separar conectividad y señal en dos trabajos de 60 s **aumentaría** la demanda si no se cambia la arquitectura. Para 63 se requiere más de **1,262 trabajos/s** de admisión, más holgura y sin violar los dos cupos, la exclusión por equipo ni la autorización. Aumentar solo la concurrencia no elimina el límite de despacho de un segundo.

Modelo aislado con las duraciones guardadas, +200 ms de preparación, un despacho por segundo, dos cupos, bloqueo por equipo, un carril de grabaciones y rearme del próximo vencimiento al reclamar. No genera red ni SQL y **no es una prueba nativa de CPU ni de red**:

| Modelo de 24 h, tras 1 h de calentamiento | Separación general media / p95 / máximo | Pendientes máximos | p95 horario |
|---|---|---:|---:|
| Intervalos actuales | 821,26 / 900 / 901 s; media mezclada 5/15 min | 2 | 300 s |
| Todos a 60 s, duraciones reales muestreadas | 79,28 / 81 / 86 s | 27 | 321 s |
| 60 s + 10 DVR a 4 s + grabaciones a 45 s | 93,12 / 102 / 143 s | 52 | 343 s |

El programa actual rearma next_due_at al reclamar; no acumula infinitas copias de ciclos atrasados. Por eso puede verse una cola acotada mientras **no cumple la frecuencia solicitada**. El modelo no reproduce los seis saltos reales ni pretende atribuirlos a una causa; esos datos provienen de la evidencia del servidor.

### Impacto estimado

- General actual: 15.034 operaciones lógicas, **2,277 por trabajo** en promedio. Se mantienen cachés de identidad de una hora y de compatibilidad de seis horas; no se reutilizan señales/HDD como evidencia nueva. El intervalo real de una consulta a un endpoint incompatible puede ser seis horas aunque el canal/HDD se consulte por su ruta compatible en cada ciclo.
- Demanda objetivo si el programador se adaptara: con cachés sanas, 63 × 60 × dos lecturas frescas = **7.560 operaciones generales/h**, más ~63 consultas de identidad/h, ~10,5 reevaluaciones modernas/h y ~10,6 consultas históricas HDD/h: orden de **7.644 generales/h**. Sumando relojes y las grabaciones actuales, ~**8.413 operaciones/h**, unas **6,1 veces** las ~1.382/h observadas. El escalado alternativo por la mezcla completa medida de cada DVR da ~9.450/h, pero también escala invalidaciones y consultas cuya TTL es fija; no se presenta como pronóstico exacto. Ninguna cifra es throughput alcanzable con el límite de despacho actual. Se desconoce el tráfico en bytes por operación.
- Digest puede hacer uno o dos intercambios HTTP por operación lógica; no se confunden operaciones con conexiones, paquetes ni bytes. No se midieron bytes por sucursal y no se inventa un consumo en Mbps. Más handshakes, lecturas ISAPI y búsquedas pueden cargar DVR antiguos aun con Ubuntu ocioso.
- Manteniendo 304 canales, 60 s implica **437.760 filas de canal/día** y **90.720 generales/día**, además de endpoints, reloj y grabaciones: orden de **730–756 mil checks/día**, según cachés e invalidaciones, frente a ~71,9 mil inferidos actualmente. Deben evaluarse WAL, índices, retención y respaldos; no se convierte ese conteo a GB sin medir tamaño real por fila.
- Un escenario con muchos timeouts consume cupos aunque CPU sea baja. Las búsquedas deben conservar presupuesto, carril y agenda propios. Una confirmación rápida condicionada puede ahorrar espera respecto de acelerar todos los equipos, pero requiere trabajos fuente nuevos, sin usar caché de resultados ni confundir alternativas de endpoint con confirmaciones.

## Recomendaciones, sin implementación

1. **Mantener los intervalos actuales** mientras se revisan el cooldown horario de 28 y los seis ciclos generales ausentes. No aumentar concurrencia ni reducir la protección para ocultarlos.
2. Definir una futura sonda ligera de conectividad autorizada, distinta de autenticación/diagnóstico profundo. Un TCP abierto no prueba HDD, video ni grabación.
3. Diseñar una futura confirmación rápida y acotada tras una primera falla, con doble evidencia nueva, sin duplicar incidentes y manteniendo los controles de seguridad. Confirmar el presupuesto global antes de programarla.
4. Si se desea señal a 60 s, usar lectura masiva por DVR y probar primero capacidad/latencia con firmware reales representados por simuladores. El despacho requiere una revisión explícita; no basta cambiar interval_seconds a 60.
5. Mantener grabaciones pesadas independientes; definir primero qué política continua permite afirmar una interrupción. Ausencia por movimiento seguirá siendo informativa salvo evidencia adicional.
6. Repetir un piloto escalonado con criterios de p95 por DVR, ventanas suficientes y reversión. El piloto revertido no aprueba una ampliación global.

## Inventario completo: configuración y observación general

Todos los siguientes DVR están activos y habilitados. Unidades de separación: segundos. Los detalles de reloj/grabaciones y errores por tipo están en [CADENCIAS.csv](CADENCIAS.csv).

| Sucursal | ID | Configurado s | Checks generales | Media real s | p95 real s | Máximo real s |
|---|---:|---:|---:|---:|---:|---:|
${inventoryRows}

## Límites y preservación

No se conoce la hora física exacta de cada falla ni el instante en que cada Windows mostró una alerta. Los timestamps de notificación son copiados por diseño. No hay una serie de recursos/cola de 24 horas en esta evidencia; se separan fotografías actuales, estadísticas acumuladas, registros persistidos y simulaciones. Los saltos entre checks no son, por sí solos, tiempo de espera en cola.

**No se modificaron Ubuntu, PostgreSQL, Windows, intervalos, servicios, configuraciones de DVR ni reglas de incidencias. No se reiniciaron servicios ni se ejecutaron diagnósticos adicionales.** Solo se crearon informes, recolectores y evidencia en el proyecto local. No se guardaron contraseñas ni se realizó push.
`;
fs.writeFileSync(__dirname+'/INFORME.md',report);const files=['EVIDENCIA.json.gz','SUPLEMENTO.json.gz','RESULTADOS.json','CADENCIAS.csv','INVENTARIO.csv','SIMULACION.json','INFORME.md'];fs.writeFileSync(__dirname+'/SHA256.json',JSON.stringify(files.map(file=>({file,sha256:crypto.createHash('sha256').update(fs.readFileSync(__dirname+'/'+file)).digest('hex')})),null,2));console.log('Report and detailed inventory generated.');

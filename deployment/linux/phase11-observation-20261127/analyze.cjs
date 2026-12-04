const fs=require('fs'),path=require('path'),crypto=require('crypto');
const root=__dirname,d=require('./EVIDENCIA.json'),s=require('./SUPLEMENTO.json');
if(d.observedUntil!==s.cutoff)throw Error('inconsistent_window');
const old=require('../monitoring-frequency-audit-20261125/EVIDENCIA.json');
const samples=d.samples.filter(x=>x.metrics),max=a=>Math.max(...a.filter(Number.isFinite));
const time=t=>new Intl.DateTimeFormat('es-PY',{timeZone:'America/Asuncion',dateStyle:'short',timeStyle:'medium',hourCycle:'h23'}).format(new Date(t));
const n=v=>v==null?'No disponible':Number(v).toLocaleString('es-PY',{maximumFractionDigits:3});
const start=Date.parse(d.windowStart)-2*864e5,end=Date.parse(d.observedUntil)-2*864e5;
const beforeCadences={};
for(const type of ['automatic_clock','automatic_isapi','automatic_recordings','automatic_tcp']){
 const rows=old.checks.filter(x=>x.type===type&&Date.parse(x.start)>=start&&Date.parse(x.start)<end),gaps=[];
 for(const dev of new Set(rows.map(x=>x.device))){const a=rows.filter(x=>x.device===dev).sort((a,b)=>Date.parse(a.start)-Date.parse(b.start));for(let i=1;i<a.length;i++)gaps.push((Date.parse(a[i].start)-Date.parse(a[i-1].start))/1000);}
 const db=s.durations.before.find(x=>x.check_type===type);if(rows.length!==db.n)throw Error('baseline_count_not_comparable:'+type);
 beforeCadences[type]={checks:rows.length,maxGapSeconds:max(gaps)};
}
const a={complete:d.completeByTime&&d.observerState.completed===true,observedHours:(Date.parse(d.observedUntil)-Date.parse(d.windowStart))/36e5,
 sampleCount:samples.length,sampleErrors:d.samples.filter(x=>x.error).length,sampleMaxGapSeconds:max(samples.slice(1).map((x,i)=>(Date.parse(x.at)-Date.parse(samples[i].at))/1000)),
 pendingSampleMax:max(samples.map(x=>x.metrics.jobs.reduce((a,j)=>a+j.pending,0))),overdueAgendaMaxSeconds:max(samples.flatMap(x=>x.metrics.configured_due_agendas.map(y=>y.oldest_due_seconds))),
 duplicateSampleMax:max(samples.map(x=>x.metrics.duplicate_check_tokens)),expiredSampleMax:max(samples.map(x=>x.metrics.expired_current_leases)),
 connectionsSampleMin:Math.min(...samples.map(x=>x.metrics.connections.total)),connectionsSampleMax:max(samples.map(x=>x.metrics.connections.total)),
 totalJobs:d.jobs.reduce((a,j)=>a+j.total,0),beforeCadences,
 branch28:{total:d.branch28.length,verified:d.branch28.filter(x=>x.real_device_query===true&&x.state==='verified'&&x.authenticated_response==='true').length,omitted:d.branch28.filter(x=>x.real_device_query===false).length,unknown:d.branch28.filter(x=>x.real_device_query==null).length,maxGapSeconds:max(d.branch28.slice(1).map((x,i)=>(Date.parse(x.started_at)-Date.parse(d.branch28[i].started_at))/1000))},
 unchangedIntervals:d.intervals.every(x=>old.inventory.some(y=>y.device===x.device&&y.interval===x.interval_seconds)),
 futureMissingSeconds:(Date.parse(d.windowEnd)-Date.parse(d.observedUntil))/1000,
 recommendation:'Partial window only. Prepare isolated small-pilot design; do not activate 60-second probes. Complete 24-hour audit and investigate DVR08 recording timeouts first.'};
if(!a.unchangedIntervals||d.errors.length)throw Error('audit_integrity_requires_review');
fs.writeFileSync(root+'/ANALISIS.json',JSON.stringify(a,null,2)+'\n');
const names={clock:'Reloj',diagnostic:'General ISAPI y TCP',recordings:'Grabaciones'};
const jobTable=d.jobs.map(j=>`| ${names[j.kind]} | ${n(j.total)} | ${n(j.delay_p50_ms/1000)} | ${n(j.delay_p95_ms/1000)} | ${n(j.delay_p99_ms/1000)} | ${n(j.delay_max_ms/1000)} | ${n(j.execution_avg_ms/1000)} | ${n(j.execution_p95_ms/1000)} |`).join('\n');
const compare=s.durations.before.map(b=>{const p=s.durations.after.find(x=>x.check_type===b.check_type);return `| ${b.check_type} | ${n(b.n)} / ${n(p.n)} | ${n(b.avg_ms)} / ${n(p.avg_ms)} | ${n(b.p95_ms)} / ${n(p.p95_ms)} |`;}).join('\n');
const gaps=Object.entries(beforeCadences).map(([type,b])=>`| ${type} | ${n(b.maxGapSeconds)} | ${n(max(d.cadences.filter(x=>x.check_type===type).map(x=>x.gap_max_s)))} |`).join('\n');
const csv='tipo,trabajos,retraso_p50_ms,retraso_p95_ms,retraso_p99_ms,retraso_max_ms,ejecucion_media_ms,ejecucion_p95_ms\n'+d.jobs.map(j=>[j.kind,j.total,j.delay_p50_ms,j.delay_p95_ms,j.delay_p99_ms,j.delay_max_ms,j.execution_avg_ms,j.execution_p95_ms].join(',')).join('\n')+'\n';fs.writeFileSync(root+'/METRICAS.csv',csv);
const text=`# Fase 1.1: observación parcial previa al cierre de 24 horas

**No es el informe de 24 horas completas.** El servidor y Windows confirman que aún no llegó el cierre. Ventana solicitada: **26/11/2026 18:06:59 → 27/11/2026 18:06:59**, Paraguay (UTC-03). Corte real: **${time(d.observedUntil)}**, equivalente a ${n(a.observedHours)} horas. Queda sin observar el tramo desde ese corte hasta las 18:06:59 del 27/11; no se inventan sus resultados.

## Conclusión provisional

El motor se comporta estable en el tramo disponible: ${n(a.totalJobs)} trabajos terminados, sin abandonados ni duplicados, colas pequeñas y conexiones contenidas. La corrección de sucursal 28 funciona de forma sostenida. Hay una **degradación de verificación de grabaciones en DVR08**, que no debe confundirse con una falla confirmada de grabación ni con un error del despachador.

**Corresponde preparar únicamente el diseño y las pruebas aisladas de un piloto pequeño de sondas ligeras. No corresponde habilitar todavía los 60 segundos ni declarar aprobadas las 24 horas.** Antes de decidir un piloto real: cerrar la ventana, revisar su muestra final y analizar los timeouts del DVR08. No se cambió ningún intervalo durante esta auditoría.

## Alcance y evidencia

- Lectura por SSH con host validado, sin archivos remotos creados. SQL en transacciones READ ONLY, statement_timeout 15 s, lock_timeout 1 s y paralelismo de consulta deshabilitado. Sin consultas a DVR ni diagnósticos manuales.
- Release activo: ${d.deployment.id}, revisión ${d.deployment.revision}, ${d.deployment.stage}, esquema 020.
- EVIDENCIA.json conserva 57 muestras y agregados SQL; SUPLEMENTO.json usa exactamente el mismo corte. ANALISIS.json y METRICAS.csv son derivados reproducibles.
- HTTPS y programador activos, guardián ok. SHA-256 del service.js instalado: c2f421e62b221eb7ab5caa8f52d998a50d03d8157be6fc82b455482f583eb145; coincide con el paquete R7 desplegado. No se asumió que un scheduler.js inexistente fuera el programador: el módulo real es monitoring/service.js.
- Configuración actual igual a la auditoría anterior: **60 DVR a 900 s y 3 a 300 s (07, 17, 35)**. Relojes independientes a 300 s; grabaciones en 08 y 65 a 3.600 s. No se modificó configuración.

## Retraso y duración: magnitudes distintas

El retraso registrado es **scheduled_at → started_at**, incluyendo espera hasta reclamo y preparación posterior. La ejecución es **started_at → finished_at** del trabajo: incluye diagnóstico y procesamiento/persistencia; no es exclusivamente tiempo TCP/HTTP. El campo latency_ms del check es otra medida técnica persistida, utilizada solo para comparar con el mismo campo anterior. No se atribuyen los percentiles de ejecución a solicitudes HTTP individuales.

| Tipo | Trabajos | Retraso p50 s | p95 s | p99 s | Máximo s | Ejecución media s | Ejecución p95 s |
|---|---:|---:|---:|---:|---:|---:|---:|
${jobTable}

El tiempo medio reclamo → inicio fue 38,6 ms (reloj), 36,7 ms (general/TCP) y 46,6 ms (grabaciones). La mayor espera fue reloj de sucursal 09: programado 06:25:01,529, iniciado 06:25:29,769, **28,240 s de retraso**, pero solo **0,437 s de ejecución**. Coincide con el reinicio de servicios descrito abajo; no se presenta como consulta de 28 segundos.

## Cola, vencimientos, duplicados y recuperación

- Los ${n(a.totalJobs)} trabajos de monitoring_executions terminaron. Cero outcome=error, abandonados, not_started, reason=interrupted, database_unavailable o lease_expired en ese tramo.
- Cero tokens de ejecución duplicados y cero tokens con varios resultados padre. El PK evita reclamar el mismo token dos veces; además se comprobó la ausencia de resultados padre duplicados. Esto no prueba identidad de todo trabajo lógico sin token.
- Máximo pendiente en fotografías: ${a.pendingSampleMax}; máxima antigüedad de agendas vencidas muestreadas: ${n(a.overdueAgendaMaxSeconds)} s. Cero leases actuales vencidos en las ${a.sampleCount} muestras y en la fotografía SQL final.
- Las muestras son cada 15 minutos: no permiten excluir picos breves entre fotografías. Los percentiles y máximos de retraso, en cambio, provienen de todas las trazas reclamadas del tramo.
- **No hubo casos de recuperación de leases interrumpidos que analizar.** El mecanismo está implementado y fue probado en laboratorio; no se afirma una recuperación real de un trabajo abandonado en esta ventana. No se provocaron fallos para demostrarla.
- completed significa que se guardó un check, no que el DVR esté sano. Hubo errores/estados desconocidos de dispositivos dentro de trabajos terminados; se detallan abajo.

## Reinicio externo observado

El journal registra parada controlada del monitor el **27/11 06:25:00**, parada de PostgreSQL 06:25:00–06:25:02, PostgreSQL iniciado 06:25:04 y monitor iniciado **06:25:18**. El servidor no reinició: uptime desde 09/11 11:24:21. No se determinó quién ordenó esos reinicios ni su motivo; no se atribuyen al actualizador o a un crash.

El monitor reanudó sus ciclos y el mayor retraso coincide temporalmente con ese evento. NRestarts=0 corresponde al control de reinicios automáticos del servicio actual; **no significa que no hubo una parada externa**. No hay lecturas del monitor durante aproximadamente esos 19 segundos. El muestreo de 15 minutos no captura necesariamente esa indisponibilidad breve.

## PostgreSQL y recursos

- Conexiones de la base en las 57 muestras: **${a.connectionsSampleMin}–${a.connectionsSampleMax}**. Fotografía final con visibilidad de administrador: 3 conexiones, cero idle in transaction, max_connections=100. No se aumentó ese parámetro.
- El rol del recolector no ve todos los estados de conexiones ajenas: sus valores active e idle_in_transaction permanecen null. No se interpretaron como cero. La fotografía privilegiada actual no reconstruye esos estados históricos.
- Logs PostgreSQL UTC legibles cubren el tramo y no contienen coincidencias de exceso de conexiones, statement timeout, deadlock, FATAL o PANIC en el filtro. No se exportaron textos SQL ni registros completos. Cero errores del recolector y cero failed en journal del guardián, con 651 finalizaciones registradas. No equivale a garantizar que todo posible error se registró en esos archivos.
- Backend actual: **45,8 MiB**, pico **49,1 MiB desde su reinicio**, 11 tareas; límites 512 MiB, 25 % de un núcleo y 128 tareas. CPU acumulada del proceso actual: 41,7 s desde 06:25; no es consumo de 24 horas.
- Host: carga 0,56 / 0,32 / 0,24 y aproximadamente 3,00 GiB disponibles, fotografía puntual. El observador instalado **no mide CPU/RAM/I/O históricamente**: no se pueden presentar sus promedios o p95 diarios ni reconstruir todos sus picos. No se incorporó telemetría adicional durante esta lectura.

## Sucursal 28 y calidad de lecturas

${a.branch28.total} trabajos horarios de sucursal 28 en el tramo: **${a.branch28.verified} con consulta real, respuesta autenticada y state=verified; ${a.branch28.omitted} omitidos; ${a.branch28.unknown} sin evidencia sobre consulta real**. Cada lectura registra dos solicitudes; no se cuentan como dos confirmaciones independientes. Primera: ${time(d.branch28[0].started_at)}; última: ${time(d.branch28.at(-1).finished_at)}. Separación máxima: ${n(a.branch28.maxGapSeconds)} s.

El mismo tramo anterior tuvo 165 omisiones de cooldown en sucursal 28 y ninguna lectura válida de reloj. Esto confirma mejora funcional del bloqueo que se autorrenovaba, sin cambiar credenciales ni consultar manualmente el equipo.

En el conjunto actual hubo 19 lecturas horarias no verificables: 1 en sucursal 54 y 18 en 56. Todas fueron intentos reales; no se clasifican como reloj correcto por tener trabajo completed. En el análisis anterior comparable hubo 165 cooldown y 10.023 checks horarios verified; ahora hay cero cooldown y 10.364 verified.

## Comparación comparable antes/después

Antes: **24/11 18:06:59 → 25/11 07:52:58,941**. Después: **26/11 18:06:59 → 27/11 07:52:58,941**. Misma duración, horas locales, 63 DVR e intervalos; se conservaron agrupaciones por dispositivo/tipo. Los conteos de la base antigua coinciden con el archivo original de auditoría para ese recorte. No se comparó una media parcial nueva contra un total de 24 horas.

| Check | Cantidad antes / después | latency_ms media antes / después | p95 antes / después ms |
|---|---:|---:|---:|
${compare}

Estos cambios son descriptivos: condiciones de red, carga, compatibilidad y estado de cada DVR pueden variar. No prueban que toda reducción de latencia se deba a Fase 1.1. El diagnóstico general de la tabla excluye TCP; las trazas diagnostic de arriba lo incluyen. No se promediaron p95 individuales para producir un p95 global.

| Check | Separación máxima entre comienzos antes s | Después s |
|---|---:|---:|
${gaps}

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
`;
fs.writeFileSync(root+'/INFORME.md',text);
const sums=fs.readdirSync(root).filter(f=>f!=='SHA256SUMS.txt'&&fs.statSync(path.join(root,f)).isFile()).sort().map(f=>crypto.createHash('sha256').update(fs.readFileSync(path.join(root,f))).digest('hex')+'  '+f);fs.writeFileSync(root+'/SHA256SUMS.txt',sums.join('\n')+'\n');
console.log(JSON.stringify({complete:a.complete,jobs:a.totalJobs,hours:a.observedHours,branch28:a.branch28,samples:a.sampleCount,report:root+'/INFORME.md'}));

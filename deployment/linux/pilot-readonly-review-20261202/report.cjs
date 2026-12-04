const fs=require('node:fs'),crypto=require('node:crypto'),assert=require('node:assert/strict');
const dir=__dirname,d=JSON.parse(fs.readFileSync(dir+'/EVIDENCIA.json')),extra=JSON.parse(fs.readFileSync(dir+'/SUPLEMENTO.json')).database;
assert.equal(d.sqlExitCode,0);assert.equal(Object.keys(d.database).length,10);assert.equal(d.database.identity.readonly,'on');assert.equal(d.database.identity.superuser,false);
const f=t=>new Intl.DateTimeFormat('es-PY',{timeZone:'America/Asuncion',dateStyle:'short',timeStyle:'medium',hour12:false}).format(new Date(t));
const samples=d.observerSamples.filter(x=>x.metrics),values=k=>samples.map(x=>x.metrics[k]).filter(v=>typeof v==='number'),max=k=>Math.max(...values(k));
const get=(phase,id,kind='diagnostic')=>d.database.executions.find(x=>x.phase===phase&&x.id===id&&x.kind===kind);
const p95=id=>d.database.diagnostic_checks.find(x=>x.phase==='pilot'&&x.id===id).latency_p95_ms;
const gaps=samples.slice(1).map((x,i)=>(x.at-samples[i].at)/1000);
const target=d.plan.targets.find(x=>x.deviceId==='11'),threshold=Math.min(d.plan.thresholds.maxP95Ms,target.reference.p95Ms*d.plan.thresholds.maxP95BaselineFactor);
let cursor;const breached=[];for(const x of samples){const r=x.metrics.devices.find(r=>r.id==='11');if(r?.latestCheckId!==cursor){cursor=r?.latestCheckId;if(r?.n>=20&&r.p95Ms>threshold)breached.push({at:x.at,n:r.n,p95Ms:r.p95Ms,checkId:r.latestCheckId,action:x.action});}}
assert.equal(d.state.phase,'completed_restored');assert.equal(d.state.observationComplete,false);assert(d.state.results['5']==='restored'&&d.state.results['11']==='restored');assert(d.database.configuration.every(x=>x.interval_seconds===900));assert.equal(extra.last_window_percentiles.latency_p95_ms,1018.0499999999981);
for(const id of ['5','11']){const r=get('pilot',id);assert.equal(r.real_queries,r.total);assert.equal(r.completed,r.total);assert.equal(r.omitted,0);}
const result={cutoff:d.database.identity.at,reviewReadOnly:true,start:new Date(d.state.start).toISOString(),nominalEnd:new Date(d.state.end).toISOString(),actualClosure:new Date(d.state.closedAt).toISOString(),activeSeconds:(d.state.closedAt-d.state.start)/1000,state:d.state.phase,observationComplete:false,reason:'latency_11 exceeded relative p95 limit in three successive fresh diagnostic evaluations',thresholdMs:threshold,lastRollingP95Ms:extra.last_window_percentiles.latency_p95_ms,breachedEvaluations:breached,targets:['5','11'].map(id=>({id,branch:id==='5'?'01':'03',pilotGeneral:get('pilot',id).total,pilotClock:get('pilot',id,'clock').total,postRollbackGeneral:get('post_rollback',id).total,postRollbackClock:get('post_rollback',id,'clock').total,currentIntervalSeconds:900,pilotCadence:d.database.cadence.find(x=>x.phase==='pilot'&&x.id===id),pilotExecutionP95Ms:get('pilot',id).duration_p95_ms,pilotCheckLatencyP95Ms:p95(id),pilotQueueP95Ms:get('pilot',id).scheduler_p95_ms,incidents:extra.new_or_recovered_incidents_counts.find(x=>x.id===id)})),observer:{samples:samples.length,malformedLines:d.malformedLogLines,gapsOver90Seconds:gaps.filter(x=>x>90).length,maxGapSeconds:Math.max(...gaps),peakQueueP95Ms:max('schedulerP95Ms'),peakQueueMaxMs:max('schedulerMaxMs'),peakPending:max('pending'),peakConnections:max('connections'),peakMemoryBytes:max('memoryBytes'),peakCpuFractionOfCore:max('cpuFractionOfCore'),duplicateResults:max('duplicateResults'),expiredLeases:max('unrecoveredExpiredLeases')},currentGuardianOk:d.guardian.ok,currentAnomalies:d.database.anomalies};
fs.writeFileSync(dir+'/RESULTADO.json',JSON.stringify(result,null,2)+'\n');
fs.writeFileSync(dir+'/CADENCIAS.csv',['fase;dvr_id;tipo;comprobaciones;consultas_reales;omitidas;duracion_media_ms;duracion_p95_ms;retraso_p95_ms;retraso_max_ms',...d.database.executions.map(x=>[x.phase,x.id,x.kind,x.total,x.real_queries,x.omitted,x.duration_avg_ms,x.duration_p95_ms,x.scheduler_p95_ms,x.scheduler_max_ms].join(';'))].join('\n')+'\n');
const rows=result.targets.map(t=>`| ${t.branch} / ${t.id} | ${t.pilotGeneral} | ${t.pilotClock} | ${t.pilotCadence.mean_seconds.toFixed(3)} s | ${t.pilotCadence.max_seconds.toFixed(3)} s | 0 |`).join('\n');
const after=result.targets.map(t=>`| ${t.branch} | ${t.postRollbackGeneral} | ${t.postRollbackClock} | ${t.pilotGeneral+t.postRollbackGeneral} | ${t.pilotClock+t.postRollbackClock} | 900 s |`).join('\n');
const timing=result.targets.map(t=>`| ${t.branch} | ${t.pilotExecutionP95Ms.toFixed(2)} ms | ${t.pilotCheckLatencyP95Ms.toFixed(2)} ms | ${t.pilotQueueP95Ms.toFixed(2)} ms |`).join('\n');
const reports=`# Revisión real del piloto 01/03 — 02/12/2026

**Resultado principal: el piloto fue revertido automáticamente antes de las 24 horas. Ambos DVR están otra vez a 15 minutos y el backend continúa monitoreando. Esta auditoría no provocó esa reversión ni modificó el sistema.**

Corte SQL: **${f(result.cutoff)} Paraguay** (${result.cutoff}), rol lp_monitor_pilot_backup, no superusuario, transacción REPEATABLE READ READ ONLY. Las métricas provienen de PostgreSQL, el registro completo del observador, systemd y cgroups; no se ejecutaron consultas nuevas a DVR.

## Cronología y estado actual

- Inicio real: **${f(d.state.start)}.767** Paraguay, 01/12/2026.
- Final nominal autorizado: **${f(d.state.end)}.767** Paraguay, 02/12/2026.
- Cierre anticipado registrado: **${f(d.state.closedAt)}.115** Paraguay, 01/12/2026. Duración: **10 h 27 min 1,348 s**.
- Estado durable: completed_restored; motivo rollback_required / latency_11. Reversión individual registrada como restored para ambos IDs, sin conflictos. observationComplete=false: no significa una ventana de 24 horas superada.
- PostgreSQL confirma interval_seconds=900 en ID 5 (sucursal 01) e ID 11 (03), habilitaciones activas y últimos resultados completed.
- El timer del observador está inactive/dead, enabled, con último tick el 01/12 a las 19:57. El runner original detiene su propio timer al completar la reversión. El servicio oneshot terminó con éxito. **No se detuvo en esta auditoría.**
- Backend active/running, NRestarts=0, mismo PID 2947065 desde el 01/12 a las 08:43:44. Guardián activo y ok. PostgreSQL inició a las ${f(extra.postgres_started_at)}, antes de comenzar el piloto; no hay reinicio de ese proceso dentro del período revisado.

## Comprobaciones realizadas

Tramo realmente ejecutado a cinco minutos, 01/12 09:30–19:57:

| Sucursal / DVR ID | Diagnóstico general | Reloj independiente | Separación media de diagnósticos | Máxima separación | Timeouts generales |
|---|---:|---:|---:|---:|---:|
${rows}

Los 251 diagnósticos generales y 250 comprobaciones horarias de ese tramo finalizaron y efectuaron consultas reales. No hay intentos omitidos, desconocidos, trabajos sin finalizar, abandonados o con outcome=error para estos dos equipos en ese tramo. La cadencia real está ligeramente por encima de 300 segundos; no se presenta como un cron exacto sin deriva. Ninguna separación entre diagnósticos del piloto superó 330 segundos.

Después de la reversión y hasta el corte SQL:

| Sucursal | Generales después del cierre | Relojes después del cierre | Generales totales desde inicio | Relojes totales desde inicio | Intervalo general actual |
|---|---:|---:|---:|---:|---:|
${after}

Los diagnósticos posteriores también finalizaron con consulta real, autenticación y HDD normal informados, sin timeouts. La separación general media posterior fue aproximadamente 900,934 segundos. Los relojes siguieron su agenda independiente; no hubo cambio de su intervalo. Las comprobaciones de grabación no formaban parte de este piloto y no se acreditan aquí.

## Equipos que respondieron y limitaciones del diagnóstico

Ambos DVR respondieron y autenticaron en **todas** las comprobaciones generales del piloto: 125/125 y 126/126. El HDD informó estado puntual normal. No se confirmó falta de comunicación ni error HDD para estos dos equipos.

Eso no equivale a diagnóstico íntegro normal: los checks generales tienen advertencias por cobertura parcial de canales. El desglose se mantuvo igual en todas las comprobaciones del tramo de cinco minutos:

- Sucursal 01: canales 01–02 con señal; **03–08 no verificables** en sus 125 observaciones por canal.
- Sucursal 03: canales 02–04 con señal; **01 no verificable** en sus 126 observaciones por canal.
- Ningún canal de estos dos DVR informó no_video durante ese tramo. No verificable no se interpreta como pérdida confirmada ni como recuperación.
- El HDD normal no demuestra que exista grabación por canal ni descarta cualquier evento histórico de almacenamiento fuera de estas verificaciones.

Los últimos generales almacenados al corte son 02/12 ${f(d.database.latest_diagnostics.find(x=>x.id==='5').finished_at)} (01) y ${f(d.database.latest_diagnostics.find(x=>x.id==='11').finished_at)} (03), con el mismo desglose de señal conocido/no verificable.

## Incidencias

Para los IDs 5 y 11: **0 incidencias nuevas, 0 recuperaciones automáticas y 0 incidencias abiertas** en los datos consultados. La consulta cubre incidencias que se abrieron o permanecieron abiertas/recuperaron desde el inicio, y sus eventos. No se modificaron estados ni se eliminaron registros.

La ausencia de incidencias no certifica normalidad de los siete canales no verificables. Tampoco acredita una prueba de apertura/recuperación bajo una falla real, porque ese escenario no se presentó en este tramo.

## Latencia y retraso: métricas distintas

| Sucursal | Duración total de ejecución p95, tracing | Latencia del check p95, criterio del observador | Retraso del programador p95 |
|---|---:|---:|---:|
${timing}

El retraso se mide desde la hora programada hasta el inicio real; no es el tiempo que tarda el DVR en responder. La duración total de la ejecución y la latencia propia del check también tienen puntos de medición distintos. No se comparan entre sí como si fueran la misma variable.

Referencia almacenada: p95 de check de 01=1133,75 ms y de 03=555,50 ms, durante la ventana previa de 24 horas. La consulta de las 24 horas inmediatamente anteriores al inicio confirma esos mismos valores. Durante el piloto completo hasta su cierre: 01=${p95('5').toFixed(2)} ms, 03=${p95('11').toFixed(2)} ms. Las ventanas tienen duraciones distintas: estos resultados descriptivos no sustituyen una comparación controlada por horario/caché.

## Causa comprobada de la reversión

El límite protegido de 03 es min(2000 ms, 555,50×1,25)=**694,375 ms**. Se aplica al p95 móvil de las últimas dos horas, con mínimo de 20 checks, no al p95 de todo el piloto.

Se observaron **24 checks** en la última ventana móvil y un p95 de **1018,05 ms**, confirmado por una consulta SQL independiente. Las evaluaciones de las **19:47:02, 19:52:02 y 19:57:02 del 01/12** excedieron ese límite con IDs de checks nuevos. A la tercera, el observador solicitó rollback_required, motivo latency_11, y restauró ambos intervalos mediante sus versiones protegidas.

Dos valores altos presentes en esa ventana fueron **1149 ms a las 18:26:34** y **2290 ms a las 19:46:39**, ambos con category=normal. Los checks nuevos de las 19:51 y 19:56 midieron 141 y 166 ms y también respondieron. Por eso **no son tres timeouts ni tres respuestas lentas consecutivas**: son tres evaluaciones de ventanas solapadas que conservan los valores altos anteriores. No se utilizaron respuestas ISAPI en caché como nuevas lecturas, pero la estadística móvil comparte observaciones entre evaluaciones, por diseño.

El p95 total del piloto de 03 puede ser inferior al baseline y, a la vez, una ventana local exceder el límite; no es una contradicción. La condición programada se cumplió y la protección actuó. El origen de los dos valores altos (DVR, red, endpoint, renovación de caché u otra causa) **no queda demostrado por estos datos agregados**.

## Estabilidad y recursos observados

Se leyeron las ${samples.length} muestras de observación, sin truncar el archivo completo: ${d.malformedLogLines} líneas inválidas, sin errores de recopilación registrados ni huecos >90 s. Máxima separación de muestras: ${Math.max(...gaps).toFixed(3)} s. La muestra inicial sin ejecuciones se etiquetó incompleta; no se inventaron percentiles. No debe confundirse ese calentamiento con pérdida de cobertura posterior.

- Pico del p95 global de retraso en las ventanas del observador: ${(max('schedulerP95Ms')/1000).toFixed(3)} s, límite 5 s.
- Mayor retraso individual registrado por esas ventanas: ${(max('schedulerMaxMs')/1000).toFixed(3)} s, límite suave 30 s.
- Trabajos pendientes máximos: ${max('pending')}, límite 10.
- Conexiones PostgreSQL observadas: 2–${max('connections')}, límite 8; snapshot actual ${d.database.anomalies.connections_current}.
- RAM backend observada: ${(Math.min(...values('memoryBytes'))/1048576).toFixed(2)}–${(max('memoryBytes')/1048576).toFixed(2)} MiB; límite del piloto 384 MiB.
- CPU backend máxima entre muestras: ${(max('cpuFractionOfCore')*100).toFixed(2)}% de un núcleo; límite 15%.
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
`;
fs.writeFileSync(dir+'/INFORME.md',reports);
for(const name of ['PILOT-READONLY-20261202-PROBE.json','PILOT-READONLY-20261202-AUDIT-01.json','PILOT-READONLY-20261202-AUDIT-02.json','PILOT-READONLY-20261202-SUPPLEMENT-01.json','PILOT-READONLY-20261202-AUTH-CLOSED.json'])fs.copyFileSync(dir+'/../pilot-operational-20261130/'+name,dir+'/'+name);
fs.writeFileSync(dir+'/SHA256SUMS',fs.readdirSync(dir).filter(n=>n!=='SHA256SUMS'&&fs.statSync(dir+'/'+n).isFile()).sort().map(n=>crypto.createHash('sha256').update(fs.readFileSync(dir+'/'+n)).digest('hex')+'  '+n).join('\n')+'\n');
console.log(JSON.stringify({cutoff:f(result.cutoff),closed:f(d.state.closedAt),phase:d.state.phase,targets:result.targets.map(t=>({id:t.id,pilot:t.pilotGeneral,post:t.postRollbackGeneral,interval:t.currentIntervalSeconds})),currentGuardianOk:d.guardian.ok,reportChecksPassed:true},null,2));

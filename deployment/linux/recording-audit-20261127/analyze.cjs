const fs=require('fs'),assert=require('assert/strict');
const e=JSON.parse(fs.readFileSync(__dirname+'/EVIDENCIA.json','utf8'));
const date=x=>x?new Intl.DateTimeFormat('es-PY',{timeZone:'America/Asuncion',dateStyle:'short',timeStyle:'medium',hour12:false}).format(new Date(x)):'—';
const state={recording_confirmed:'Grabación confirmada',failure_confirmed:'Falla confirmada',no_segments_motion:'Sin segmentos por movimiento',unverified:'No verificable'};
const reason={never_checked:'Sin búsqueda guardada',stale:'Resultado antiguo',timeout:'Búsqueda no verificable por timeout',time_profile_unverified:'Perfil horario de grabaciones sin validar',segment_evidence:'Segmento guardado encontrado',motion_absence_is_not_failure:'Ausencia compatible con grabación por movimiento'};
const mode={motion:'Movimiento',continuous:'Continua',unknown:'Desconocida'};
function hdd(v){const o=v.diagnostic.observation,s=v.diagnostic.storage,fresh=o?.configuration_matches&&o.complete&&o.age_seconds<=Math.max(120,v.camera_monitoring.signal_interval_seconds*2+30);if(!fresh||!v.diagnostic.authenticated)return 'No verificable';if(s.state==='error'||s.hdd_event_monitoring.state==='error_confirmed')return 'Falla observada';return s.state==='normal'&&s.disks.length>0&&s.disks.every(d=>d.state==='normal')?'Normal puntual':'No verificable';}
const csv=rows=>'\uFEFF'+[Object.keys(rows[0]),...rows.map(Object.values)].map(cols=>cols.map(c=>'"'+String(c??'').replaceAll('"','""')+'"').join(';')).join('\r\n')+'\r\n';
const rows=[],dvrs=[],states={},modes={},reasons={};
for(const v of e.overviews){const d=e.inventory.devices.find(d=>String(d.id)===String(v.device.id));assert.ok(d);let positive=0,failed=0,unknown=0,cross=0;
 for(const c of v.cameras){assert.ok(state[c.recording.state],'Unknown recording classification');states[c.recording.state]=(states[c.recording.state]||0)+1;modes[c.recording.mode]=(modes[c.recording.mode]||0)+1;reasons[c.recording.reason]=(reasons[c.recording.reason]||0)+1;positive+=c.recording.state==='recording_confirmed';failed+=c.recording.state==='failure_confirmed';unknown+=c.recording.state==='unverified';
  const raw=v.recordings.channels.find(x=>x.number===c.number),hc=hdd(v),unproven=c.signal.state==='signal_present'&&hc==='Normal puntual'&&c.recording.state!=='recording_confirmed';cross+=unproven;
  rows.push({sucursal:v.device.branch_number,dvr_id:v.device.id,dvr:v.device.name,modelo:v.device.model,firmware:v.device.firmware_version,canal:c.number,politica_monitor:mode[c.recording.mode]||c.recording.mode,grabaciones_automaticas:v.camera_monitoring.recordings_enabled?'Habilitadas':'Deshabilitadas',intervalo_configurado_min:v.camera_monitoring.recordings_enabled?v.camera_monitoring.recording_interval_seconds/60:'No aplica: deshabilitadas',general_efectivo:d.monitoring.effective,estado_grabacion:state[c.recording.state],motivo:reason[c.recording.reason]||c.recording.reason,source:c.recording.source||'Sin búsqueda',check_id:c.recording.check_id||'',consulta_py:date(c.recording.observed_at),ultima_grabacion_en_resultado_py:date(c.recording.last_recording_end_at),ultima_evidencia_historica_py:date(raw?.last_known_recording?.ended_at),busqueda_completa:c.recording.search_complete,ultima_mas_reciente_validada:c.recording.latest_verified,perfil_horario_validado:v.camera_monitoring.time_profile_validated,senal:c.signal.state,hdd:hc,eventos_hdd:v.diagnostic.storage.hdd_event_monitoring.state,senal_hdd_normal_sin_grabacion_confirmada:unproven});
 }
 dvrs.push({sucursal:v.device.branch_number,dvr_id:v.device.id,dvr:v.device.name,modelo:v.device.model,firmware:v.device.firmware_version,canales:v.cameras.length,automatico:v.camera_monitoring.recordings_enabled,intervalo_min:v.camera_monitoring.recordings_enabled?v.camera_monitoring.recording_interval_seconds/60:null,politica:mode[v.camera_monitoring.mode],confirmados:positive,fallas:failed,no_verificables:unknown,con_senal_hdd_normal_sin_confirmacion:cross,ultima_consulta_py:date(v.recordings.observation?.observed_at),origen:v.recordings.observation?.source||'Sin búsqueda'});
}
assert.equal(new Set(rows.map(r=>r.dvr_id+':'+r.canal)).size,rows.length);assert.equal(dvrs.length,e.inventory.summary.registered_dvrs);assert.equal(Object.values(states).reduce((a,b)=>a+b,0),rows.length);assert.equal(new Set(dvrs.map(d=>String(d.dvr_id))).size,dvrs.length);
const percentile=(v,p)=>v.length?v[Math.min(v.length-1,Math.floor((v.length-1)*p))]:null;
const histories=e.histories.map(h=>{const all=h.checks.filter(c=>c.details.source==='automatic'&&Date.parse(c.started_at)>=Date.parse(h.window_start)&&Date.parse(c.started_at)<Date.parse(h.window_end)).sort((a,b)=>Date.parse(a.started_at)-Date.parse(b.started_at)),gaps=all.slice(1).map((c,i)=>(Date.parse(c.started_at)-Date.parse(all[i].started_at))/60000).sort((a,b)=>a-b),durations=all.map(c=>(Date.parse(c.finished_at)-Date.parse(c.started_at))/1000).filter(Number.isFinite).sort((a,b)=>a-b),categories={},channelStates={};for(const c of all){categories[c.details.category]=(categories[c.details.category]||0)+1;for(const ch of c.details.channels){const s=ch.recording_health?.state||'unverified';channelStates[s]=(channelStates[s]||0)+1;}}return {device_id:h.device_id,branch:dvrs.find(d=>String(d.dvr_id)===String(h.device_id)).sucursal,window_start:h.window_start,window_end:h.window_end,automatic_checks:all.length,first_started:all[0]?.started_at,last_started:all.at(-1)?.started_at,interval_minutes:{min:gaps[0]??null,median:percentile(gaps,.5),p95:percentile(gaps,.95),max:gaps.at(-1)??null},duration_seconds:{median:percentile(durations,.5),p95:percentile(durations,.95),max:durations.at(-1)??null},categories,channelStates};}).filter(h=>h.automatic_checks);
const enabled=dvrs.filter(d=>d.automatico),cross=rows.filter(r=>r.senal_hdd_normal_sin_grabacion_confirmada),crossReasons={};for(const r of cross)crossReasons[r.motivo]=(crossReasons[r.motivo]||0)+1;
const analysis={capture:{from:e.started_at,to:e.finished_at,globalSqlSnapshot:false},dvrs:dvrs.length,channels:rows.length,automaticRecordingDvrs:enabled.length,automaticRecordingChannels:enabled.reduce((n,d)=>n+d.canales,0),states,modes,reasons,signalNormalHddNormalWithoutRecording:cross.length,crossReasons,histories,read_only:true,dvr_requests:0};
fs.writeFileSync(__dirname+'/ANALISIS.json',JSON.stringify(analysis,null,2));fs.writeFileSync(__dirname+'/POR-CANAL.csv',csv(rows));fs.writeFileSync(__dirname+'/POR-DVR.csv',csv(dvrs));
const fmt=n=>n===null||n===undefined?'—':n.toFixed(3),branch=n=>String(n).padStart(2,'0');
const deviceTable=dvrs.map(d=>`| ${branch(d.sucursal)} | ${d.dvr_id} · ${d.modelo} | ${d.canales} | ${d.automatico?'Sí · '+d.intervalo_min+' min':'No'} | ${d.politica} | ${d.confirmados} | ${d.fallas} | ${d.no_verificables} | ${d.con_senal_hdd_normal_sin_confirmacion} |`).join('\n');
const report=`# Auditoría de grabaciones — 27/11/2026

## Resultado

Captura de **${date(e.started_at)} a ${date(e.finished_at)}, Paraguay**, sobre los resultados guardados del backend. Se verificaron **${dvrs.length} DVR, ${rows.length} canales y 65 sucursales**. Las sucursales 46 y 55 no tienen DVR registrado en esta captura; no se presume disponibilidad de equipos faltantes.

| Indicador | Resultado |
|---|---:|
| DVR con comprobación automática de grabaciones habilitada | **${enabled.length} de ${dvrs.length}**: 08 y 65 |
| Canales cubiertos por esas tareas automáticas | **12**: 08/01–08 y 65/01–04 |
| DVR sin comprobación automática de grabaciones | **61** |
| Grabación confirmada en los últimos resultados utilizables | **${states.recording_confirmed||0} canales** |
| Falla de grabación confirmada | **${states.failure_confirmed||0} canales** |
| Sin segmentos por movimiento en la última proyección | **${states.no_segments_motion||0} canales** |
| No verificables | **${states.unverified||0} canales** |
| Con señal confirmada y estado puntual HDD normal, sin grabación confirmada | **${cross.length} canales** |

**299 No verificables no significa 299 cámaras que no graban.** La ausencia de evidencia del monitor no prueba una falla del DVR. Una grabación confirmada acredita segmentos en la ventana consultada; no certifica continuidad de video ni reproducción íntegra de todos los archivos.

## Frecuencia configurada y observada

Ambos DVR automáticos están configurados cada **3600 segundos (60 minutos)**, con ventana móvil de **24 horas**, política **por movimiento**, perfil horario dvr_local validado y umbral de referencia de 60 minutos. El umbral no convierte ausencia por movimiento en fallo. El inventario confirma que ambos tienen monitoreo general efectivo; no se interpretó el valor por defecto de 3600 s de otros equipos como una tarea habilitada.

Ventana observada: **${date(histories[0].window_start)} → ${date(histories[0].window_end)}**, 24 horas completas; incluye solo comprobaciones con source=automatic y hora de inicio dentro de esos límites. Se leyó historial paginado hasta cubrir íntegramente la ventana; los manuales y registros anteriores no se cuentan como tareas automáticas.

| Sucursal | Ejecuciones | Intervalo real mín / mediana / p95 / máx (min) | Duración mediana / p95 / máx (s) | Categorías |
|---|---:|---|---|---|
${histories.map(h=>`| ${branch(h.branch)} | ${h.automatic_checks} | ${[h.interval_minutes.min,h.interval_minutes.median,h.interval_minutes.p95,h.interval_minutes.max].map(fmt).join(' / ')} | ${[h.duration_seconds.median,h.duration_seconds.p95,h.duration_seconds.max].map(fmt).join(' / ')} | ${Object.entries(h.categories).map(([k,v])=>k+': '+v).join('; ')} |`).join('\n')}

El intervalo es la separación entre inicios reales. La duración es fin−inicio; no son la misma medición ni equivalen al retraso frente al vencimiento programado. La API consultada no expone todos los due_at/leases del despachador: no se atribuye el timeout a cola, conexión o plazo total sin esa evidencia adicional.

## Política de grabación por canal

| Política registrada en el monitor | Canales |
|---|---:|
| Movimiento | ${modes.motion||0}: sucursal 03/01–04, 08/01–08, 65/01–04 |
| Continua | ${modes.continuous||0} |
| Desconocida | ${modes.unknown||0} |
| Por eventos | No distinguible: no existe esa categoría en el modelo actual |

Estos números describen **la política conocida por el monitor**, no una lectura de la programación real de los 63 DVR. Los cuatro canales de 03 tienen política de movimiento pero tarea automática deshabilitada y evidencia manual antigua. No se puede afirmar que los 288 desconocidos graben por movimiento, de forma continua o por eventos. No se consultaron las programaciones de los DVR.

## Estado actual de los dos DVR automáticos

- **08**, check ${e.overviews.find(v=>v.device.branch_number===8).recordings.observation.id}, lectura finalizada ${date(e.overviews.find(v=>v.device.branch_number===8).recordings.observation.observed_at)}: canal 01 con grabación confirmada; **02–08 no verificables por timeout**. Existen evidencias anteriores por canal, conservadas en el CSV; no se reutilizan como éxito del último intento. Los canales 02–05 sí tienen señal reciente y HDD puntual normal, sin que la última búsqueda haya podido verificar su grabación. No se deduce falla de cámara o disco a partir del timeout.
- **65**, check ${e.overviews.find(v=>v.device.branch_number===65).recordings.observation.id}, finalizado ${date(e.overviews.find(v=>v.device.branch_number===65).recordings.observation.observed_at)}: **01–04 con grabaciones confirmadas**. Los checks pueden terminar warning por cobertura parcial de otras franjas; se conserva la evidencia positiva específica del canal sin prometer cobertura total de 24 horas.
- Los HDD de ambos muestran estado normal y espacio libre reportado 0; ese dato aislado **no se interpreta como disco averiado ni como grabación detenida**. Los eventos HDD siguen no verificables por compatibilidad, por lo que “normal puntual” no descarta una falla intermitente.

## Por qué quedan canales no verificables

| Causa de la proyección actual | Canales | Interpretación |
|---|---:|---|
| Sin búsqueda guardada | ${reasons.never_checked||0} | No hay evidencia de segmentos; no equivale a ausencia de grabación |
| Resultado antiguo | ${reasons.stale||0} | Manuales antiguos en 01, 03, 28 y 64; no acreditan estado actual |
| Timeout | ${reasons.timeout||0} | 08/02–08: consulta incompleta o detenida; causa precisa no demostrada aquí |
| Perfil horario sin validar | ${reasons.time_profile_unverified||0} | 09/01–04: existe búsqueda manual reciente, pero no se pueden validar sus fechas |

En sucursal **09**, canal 01 tiene segmentos reportados en bruto, pero el perfil horario y la política no están validados. No se reclasifica como grabación confirmada. 02–04 además tienen pérdida de señal; eso tampoco sustituye la comprobación independiente de grabación.

Los **${cross.length} canales con señal y HDD puntual normal sin grabación confirmada** se distribuyen en: ${Object.entries(crossReasons).map(([k,v])=>v+' '+k.toLowerCase()).join('; ')}. No son ${cross.length} fallas confirmadas. Su ubicación exacta está en la última columna del listado por canal.

## Inventario por sucursal y DVR

“Sin confirmar” = señal confirmada + HDD puntual normal + grabación no confirmada. Los detalles de cada cámara, consulta, último segmento y evidencia histórica están en [POR-CANAL.csv](POR-CANAL.csv) y [POR-CANAL.md](POR-CANAL.md). Una fecha histórica se identifica como tal; no se usa para afirmar una comprobación reciente.

| Sucursal | DVR ID · modelo | Canales | Grabaciones automáticas | Política monitor | Confirmada | Falla confirmada | No verificable | Sin confirmar |
|---|---|---:|---|---|---:|---:|---:|---:|
${deviceTable}

## Limitaciones y mejoras técnicamente viables

1. **Cobertura:** 61 DVR no tienen tarea de grabaciones activa. Preparar incorporación gradual solo después de validar por equipo política, canales, perfil horario, capacidades y presupuesto del programador. No habilitar los 63 por defecto.
2. **Timeouts de 08:** 19 de 24 comprobaciones tienen categoría timeout y dos invalid_response. Separar instrumentación de espera, conexión/Digest, respuesta, paginación y presupuesto total antes de modificar plazos. Este informe no demuestra una falla del HDD ni una regresión del scheduler. La última ejecución duró unos 6,7 s, por lo que tampoco se presume que agotara siempre el plazo global de 45 s.
3. **Búsquedas costosas:** evaluar un sondeo de segmentos recientes acotado, dejando la cobertura histórica de 24 horas como tarea independiente y presupuestada. Mantener evidencia de cobertura, paginación y categoría de error; probar con simuladores antes de cambiar producción. No asumir ahorro ni compatibilidad universal sin ensayo.
4. **Movimiento/eventos:** sin actividad no hay segmentos esperados. Una futura política por eventos debe distinguir modo conocido de actividad real, y apoyarse en evidencia adicional compatible; no abrir incidencias solo por ausencia. Las notificaciones del DVR serían complementarias si el modelo las permite, no prueba de grabación íntegra por sí solas.
5. **Horarios y políticas:** validar una vez los perfiles de equipos como 09 y documentar la política real por canal. No corregir timestamps por suposición ni modificar el reloj del DVR desde el monitor.
6. **Alertas:** conservar doble confirmación para ausencia bajo política continua validada, recuperación por nuevas evidencias y desconocido ante errores. Mostrar separadamente señal, salud puntual HDD, eventos HDD y segmentos; una falla no demuestra automáticamente la causa de otra.

No se implementó ninguna de estas mejoras durante esta auditoría.

## Alcance y evidencia

Se utilizó el lector nativo Dev existente, independiente de la autorización administrativa, mediante HTTPS normal y solo GET de información guardada: inventario, diagnostic-overview y recording-checks. **${e.requests.length} lecturas explícitas**, secuenciales para los 63 detalles, sin rutas que ejecuten diagnósticos. Se cerró únicamente el lector temporal y su servidor estático local al terminar; el cliente r5 de producción permaneció intacto. No se copió ni exportó ninguna autorización.

Cada diagnostic-overview utiliza internamente una transacción REPEATABLE READ / READ ONLY. La captura completa contiene fotografías por DVR, **no una única transacción SQL global**; las marcas generated_at y el intervalo de captura hacen explícita esa limitación. El monitoreo normal siguió funcionando y puede cambiar los resultados después de la captura.

El acceso SSH automático fue rechazado; no se intentaron contraseñas repetidas ni se hicieron cambios para habilitarlo. No hizo falta SSH: la autorización de lector existente permitió recoger la evidencia requerida. La auditoría no leyó programaciones reales ni realizó nuevas solicitudes ISAPI.

Validaciones locales: ${dvrs.length} identificadores de DVR únicos, ${rows.length} pares DVR/canal únicos, suma completa de clasificaciones y cobertura paginada de las 24 horas en ambos automáticos. No se transformaron datos ausentes en Normal. Fuentes de interpretación: backend/src/diagnostics/overview.js, recording-health.js, monitoring/recording-service.js e incidents/evaluate.js. Los resultados de clasificación son los entregados por el backend real.

Archivos: [evidencia saneada](EVIDENCIA.json), [análisis](ANALISIS.json), [inventario DVR](POR-DVR.csv), [canales](POR-CANAL.csv). Sin contraseñas, tokens, XML crudo ni IP de equipos exportadas.

**Sin cambios en Ubuntu, PostgreSQL, Windows de producción, DVR, intervalos, incidencias ni históricos. Cero consultas adicionales a DVR.** Solo se generaron este informe y sus archivos locales de auditoría.
`;
fs.writeFileSync(__dirname+'/INFORME.md',report);
let appendix='# Grabaciones por sucursal, DVR y canal\n\nCaptura de '+date(e.started_at)+', Paraguay. Fechas de última evidencia histórica no equivalen a éxito del último intento.\n';
for(const d of dvrs){appendix+='\n## Sucursal '+branch(d.sucursal)+' — '+d.dvr+' · '+d.modelo+' · '+d.firmware+'\n\n| Canal | Señal | HDD puntual | Grabación | Motivo | Última consulta | Último segmento del resultado | Último segmento conservado (no sustituye la consulta) |\n|---|---|---|---|---|---|---|---|\n';for(const r of rows.filter(r=>r.dvr_id===d.dvr_id))appendix+=`| ${branch(r.canal)} | ${{signal_present:'Con señal',no_video:'Sin señal',unverified:'No verificable'}[r.senal]||r.senal} | ${r.hdd} | ${r.estado_grabacion} | ${r.motivo} | ${r.consulta_py} | ${r.ultima_grabacion_en_resultado_py} | ${r.ultima_evidencia_historica_py} |\n`;}
fs.writeFileSync(__dirname+'/POR-CANAL.md',appendix);console.log(JSON.stringify(analysis,null,2));

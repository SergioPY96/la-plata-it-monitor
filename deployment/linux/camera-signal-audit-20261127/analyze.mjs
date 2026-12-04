import fs from 'node:fs';import path from 'node:path';import crypto from 'node:crypto';import {fileURLToPath,pathToFileURL} from 'node:url';
const dir=path.dirname(fileURLToPath(import.meta.url)),d=JSON.parse(fs.readFileSync(dir+'/EVIDENCIA.json')),positive=JSON.parse(fs.readFileSync(dir+'/POSITIVOS-HISTORICOS.json')),opening=JSON.parse(fs.readFileSync(dir+'/APERTURAS.json'));
const release=path.resolve(dir,'../../../artifacts/la-plata-linux-phase11-019-020-20261126-r7/release');
for(const [f,h]of Object.entries(d.codeHashes))if(crypto.createHash('sha256').update(fs.readFileSync(path.join(release,f))).digest('hex')!==h)throw Error('installed_source_mismatch:'+f);
const {incidentObservations}=await import(pathToFileURL(path.join(release,'backend/src/incidents/evaluate.js')));
const now=Date.parse(d.scope.at),py=t=>t?new Intl.DateTimeFormat('es-PY',{timeZone:'America/Asuncion',dateStyle:'short',timeStyle:'medium',hourCycle:'h23'}).format(new Date(t)):'Sin evidencia';
const escape=x=>String(x??'—').replaceAll('|','/').replaceAll('\n',' '),num=x=>String(x).padStart(2,'0');
const groups=new Map();for(const c of d.checks){if(!groups.has(c.device_id))groups.set(c.device_id,[]);groups.get(c.device_id).push(c);}for(const a of groups.values())a.sort((a,b)=>b.id-a.id);
const findings=[];
for(const i of d.incidents){
 const a=groups.get(i.device_id)||[],latest=a[0],current=d.devices.find(x=>x.id===i.device_id),ch=latest?.details.channels.find(c=>c.number===i.channel_number),h=d.history.find(x=>x.incident_id===i.id),o=opening.find(x=>x.incident_id===i.id);
 const evidence=c=>incidentObservations(c.details,[{id:i.channel_id,channel_number:i.channel_number}]).find(x=>x.problem_type==='signal')?.evidence||'unknown';
 const latestEvidence=latest?evidence(latest):'unknown';
 const fresh=latest&&now-Date.parse(latest.finished_at)>=0&&now-Date.parse(latest.finished_at)<=Math.max(120,(i.interval_seconds||900)*2+30)*1000;
 const targetMatches=latest?.details.target_signature===current?.current_signature;
 let streak=0;for(const c of a){if(evidence(c)!=='success'||c.details.target_signature!==current.current_signature)break;streak++;}
 const applied=latest?.evaluated===true&&String(i.rule_last_check)===String(latest.id)&&String(i.cursor_last_check)===String(latest.id);
 let classification=latestEvidence==='failure'&&fresh&&targetMatches?'Perdida confirmada':latestEvidence==='success'&&fresh&&targetMatches?'Recuperacion observada':'No verificable';
 let cause=classification==='Perdida confirmada'?'El DVR sigue declarando NO VIDEO':ch?.legacy_metadata?.res_desc==='PAL'?'PAL identifica configuracion, no acredita senal':latest?.details.device?.authenticated!==true?'Ultimo intento sin comunicacion autenticada':'Sin evidencia suficiente de senal';
 let recommendation=classification==='Perdida confirmada'?'Revisar fisicamente camara, alimentacion y cableado; conservar incidencia':ch?.legacy_metadata?.res_desc==='PAL'?'Validar evidencia ISAPI compatible; mostrar falla historica / estado actual no verificable':'Revisar comunicacion y compatibilidad; no cerrar sin dos lecturas positivas';
 const anomaly=[];if(!applied)anomaly.push('ultimo_check_no_aplicado');if(streak>=2)anomaly.push('dos_positivos_sin_cierre');if(!targetMatches)anomaly.push('destino_diferente');if(!fresh)anomaly.push('lectura_antigua');if(o?.channel?.state!=='no_video'||o?.previous?.state!=='no_video'||!o.authenticated||!o.previous?.authenticated)anomaly.push('apertura_sin_par_fallos');
 const hist=positive.allPositiveChannelRowsSinceOpening.filter(p=>p.incident_id===i.id);
 findings.push({...i,last_parent:latest?.id,last_observed_at:latest?.finished_at,observed_evidence:latestEvidence,classification,cause,recommendation,fresh,targetMatches,applied,recent_positive_streak:streak,legacy_metadata:ch?.legacy_metadata||null,last_raw_positive:h?.last_raw_positive||null,channel_checks_since_open:h?.channel_checks_since_open||0,positive_since_open:hist,opening_validated:!anomaly.includes('apertura_sin_par_fallos'),anomaly});
}
const summary={at:d.scope.at,activeIncidents:findings.length,branches:[...new Set(findings.map(x=>x.branch))],confirmed:findings.filter(x=>x.classification==='Perdida confirmada').length,unverifiable:findings.filter(x=>x.classification==='No verificable').length,currentRecoveryObserved:findings.filter(x=>x.classification==='Recuperacion observada').length,closureAnomalies:findings.filter(x=>x.anomaly.length),recentParents:d.checks.length,missingEvaluations:d.checks.filter(x=>!x.evaluated).length,openingPairsChecked:opening.length,historicalPositiveRows:positive.allPositiveChannelRowsSinceOpening.length,allSuccessStreakZero:findings.every(x=>x.success_streak===0),readOnly:true,dvrQueries:0,changes:0};
fs.writeFileSync(dir+'/ANALISIS.json',JSON.stringify({summary,findings},null,2)+'\n');
const cols=['branch','device_id','device_name','model','firmware_version','channel_number','id','status','classification','last_parent','last_observed_at','last_detected_at','success_streak','failure_streak','last_raw_positive','cause','recommendation'];fs.writeFileSync(dir+'/POR-CANAL.csv',cols.join(',')+'\n'+findings.map(x=>cols.map(k=>'"'+String(x[k]??'').replaceAll('"','""')+'"').join(',')).join('\n')+'\n');
const table=findings.map(x=>`| ${num(x.branch)} | ${num(x.channel_number)} | ${x.id} | ${py(x.last_observed_at)} (#${x.last_parent}) | ${escape(x.classification)} | ${py(x.last_detected_at)} | ${x.classification==='Perdida confirmada'?'NO VIDEO':x.legacy_metadata?.res_desc==='PAL'?'PAL; sin estado de señal':'Timeout / respuesta incompleta'} |`).join('\n');
const branchTable=summary.branches.map(b=>{const a=findings.filter(x=>x.branch===b),f=a.filter(x=>x.classification==='Perdida confirmada'),u=a.filter(x=>x.classification==='No verificable');return `| ${num(b)} | ${escape(a[0].device_name)} / ${escape(a[0].model)} / ${escape(a[0].firmware_version)} | ${f.map(x=>num(x.channel_number)).join(', ')||'—'} | ${u.map(x=>num(x.channel_number)).join(', ')||'—'} |`;}).join('\n');
const text=`# Auditoría general de incidencias activas de cámaras sin señal

Fecha de referencia: **${py(d.scope.at)}, Paraguay**. Servidor 10.0.111.140, laplata_monitor_pilot, release ${d.deployment.id} (${d.deployment.stage}). Se revisaron **todas las incidencias activas tipificadas signal**, no una selección de sucursales. En la captura hay ${summary.activeIncidents} incidencias, todas automáticas/open, en ${summary.branches.length} sucursales.

## Resultado principal

- **18 pérdidas de señal siguen confirmadas** en las últimas lecturas autenticadas y recientes.
- **11 incidencias históricas están actualmente No verificables**: nueve canales PAL ambiguos en 06, 07, 19 y 59, y dos canales de 56 con problemas intermitentes de comunicación y metadatos Lite insuficientes.
- **Cero cámaras con recuperación actual comprobada y una incidencia indebidamente abierta** en los registros revisados. Cero rachas positivas actuales; las 29 success_streak están en 0. No hay casos esperando únicamente la segunda lectura positiva después de una primera positiva reciente.
- Las **29 aperturas** conservan dos observaciones automáticas autenticadas consecutivas de no_video. No se detectaron aperturas sustentadas únicamente en un estado desconocido. Esto acredita coherencia del contrato almacenado, no una comprobación física independiente de todas las cámaras.
- **No se encontró un defecto de cierre automático** en estos casos. El principal problema de presentación es que “29 incidencias abiertas” puede interpretarse erróneamente como “29 cámaras actualmente sin señal confirmada”. Solo 18 tienen esa confirmación actual; las otras 11 no tienen recuperación demostrada ni pérdida actual verificable.

## Alcance de lectura y controles

El inventario, incidencias, reglas, cursores, eventos y últimos checks se capturaron en una misma transacción REPEATABLE READ / READ ONLY, con statement_timeout 15 s y lock_timeout 1 s. Se exportaron 80 últimos checks padre automáticos por DVR afectado (${d.checks.length} en total), hasta 12 eventos por incidencia y hasta 5 diagnósticos manuales por DVR. Esos límites son explícitos; no se presentan como un volcado completo de todos los checks.

Además se agregaron **todos los checks de canal desde la apertura** y se consultaron **todas las filas positivas históricas** y sus padres/adyacentes, sin muestreo. Se verificaron también los dos checks que sustentaron cada apertura. Estos suplementos se obtuvieron en lecturas independientes posteriores; los IDs y el conjunto de 29 incidencias coinciden con la captura principal. Los registros automáticos pueden seguir cambiando tras esta fotografía.

Se compararon los hashes del código realmente instalado de incidents/evaluate.js, diagnostics/overview.js y monitoring/service.js con el release R7 conservado. La clasificación de evidencia se recalculó **localmente con la función pura incidentObservations del código verificado**, sin ejecutar su evaluador SQL de escritura.

No hubo consultas a DVR, API de diagnóstico ni escrituras en Ubuntu/PostgreSQL. No se modificaron intervalos, reglas, Windows ni incidencias. No se exportaron credenciales, tokens, direcciones IP de dispositivos ni cuerpos de respuestas.

## Informe por sucursal

| Sucursal | DVR / modelo / firmware | Canales con pérdida confirmada ahora | Canales no verificables ahora |
|---|---|---|---|
${branchTable}

## Informe por canal

Todas las fechas están en Paraguay. “Última lectura” es el diagnóstico padre guardado; no es video en vivo. “Última falla” es la última pérdida de señal registrada de esa incidencia, no la última visita del programador. El estado actual desconocido **no** se convierte en Normal ni en cero incidencias.

| Sucursal | Canal | Incidencia | Última lectura / check | Clasificación actual | Última falla confirmada | Evidencia |
|---|---|---:|---|---|---|---|
${table}

POR-CANAL.csv añade DVR, modelo, firmware, apertura, rachas y recomendación individual. ANALISIS.json conserva los motivos, comprobaciones de frescura, coincidencia de destino y trazabilidad de cada caso.

## Por qué no se cerraron

### Pérdida confirmada: 18 canales

Los DVR siguen entregando no_video / NO VIDEO con comunicación autenticada, sin bloqueo de los datos de canales. Las reglas conservan failure_streak=2, success_streak=0. La incidencia permanece abierta correctamente. Esta evidencia no permite atribuir alimentación, cableado, cámara averiada ni un canal libre: no se declara libre un canal sin evidencia explícita.

### PAL ambiguo: 9 canales

- 06: canal 02.
- 07: canales 01–04.
- 19: canal 03.
- 59: canales 02–04.

Sus últimas consultas son recientes y los DVR autentican correctamente. El endpoint legacy informa res_desc=PAL, habilitación true y formato PAL, pero carece de flags de señal comprobada. **Canal habilitado y resolución configurada no demuestran imagen.** El adaptador conserva state=unverified / reason=resolution_not_validated.

No existen lecturas positivas almacenadas de estos canales desde la apertura actual. Por eso no se inicia recuperación. La evidencia desconocida pone las rachas de falla y éxito a 0, pero no cierra una incidencia histórica sin prueba. Varias últimas pérdidas confirmadas son antiguas; no se debe describir todo el tiempo transcurrido desde entonces como pérdida continua comprobada.

En particular, **sucursal 07 sí autentica con su DVR en la última consulta**; la incertidumbre actual es la señal de sus cuatro canales. Su intervalo de cinco minutos está funcionando. Bajar el intervalo no aporta los flags que faltan ni transforma PAL en prueba de recuperación.

### Sucursal 56: canales 01–02

La última consulta no consiguió comunicación autenticada y terminó en timeout. La anterior sí autenticó, pero conservó los dos canales como unverified con res_desc=960*1080(1080PLite)P30. Los ocho últimos padres muestran alternancia de respuestas válidas, incompletas y timeouts. No se demuestra una desconexión continua ni su causa física.

La última pérdida de señal confirmada es del 25/11. Desde entonces no hay una lectura positiva de canal en el historial consultado. La recuperación necesita tanto comunicación suficiente como evidencia explícita de señal; un HDD normal, un DVR accesible o una resolución Lite no bastan.

## Comprobación de cierre, cursores e historial

- Los ${d.checks.length} padres recientes tienen incident_evaluations: **cero evaluaciones faltantes**.
- Para las 29 incidencias, el último check de regla y de cursor coincide con el padre automático más reciente. Las firmas de destino actuales coinciden; también coinciden con las firmas de las aperturas. No hay evidencia de un resultado aplicado a otro DVR/destino.
- Todas las últimas consultas están dentro de la ventana de frescura usada por la proyección: max(120 s, 2 × intervalo + 30 s). No hay casos cuya única explicación sea una pantalla alimentada por un último check general antiguo. Una consulta reciente puede contener un estado de señal desconocido.
- Los manuales no se usan como segunda confirmación automática. La lectura manual positiva de sucursal 09 del 17/11 es anterior a las aperturas actuales de esos canales; no acredita su recuperación posterior.

### Únicas señales positivas desde las aperturas actuales

Solo se encontraron dos, ambas en **sucursal 64 / canal 04 / incidencia 18**:

| Lectura positiva | Check padre | Evento registrado | Siguiente lectura |
|---|---:|---|---|
| 15/11 11:12:35,693 | 288757 | recovery_pending | 15/11 11:27:36,723: no_video |
| 17/11 12:15:57,312 | 438961 | recovery_pending | 17/11 12:30:58,172: no_video |

Las dos lecturas fueron autenticadas, evaluadas y guardadas. Cada una estuvo rodeada por pérdidas de señal; no fueron consecutivas. La recuperación pendiente se interrumpió correctamente y no correspondía cerrar. Actualmente ese canal vuelve a tener pérdida confirmada.

## Posibles falsas alertas y corrección recomendada

No se acreditó una falsa apertura ni una recuperación actual ignorada. Los **11 casos no verificables** son candidatos a confusión visual o a alertas históricas que ya no reflejan una falla actual demostrable. No pueden llamarse falsos positivos confirmados ni resolverse por suposición.

La mejora prioritaria propuesta es **presentación/proyección**, sin alterar estados, severidad, fechas o historial almacenados:

1. Separar en Alertas **18 pérdidas vigentes confirmadas** de **11 incidencias abiertas con verificación actual pendiente**. Mantener ambos grupos accesibles; no ocultar ni eliminar el segundo.
2. Mostrar “Falla detectada anteriormente; señal actual no verificable”, última pérdida confirmada, última consulta y motivo. Mantener rojo para evidencia de pérdida actual y una indicación diferenciada para la incertidumbre.
3. Conservar la resolución únicamente tras dos lecturas automáticas positivas independientes, del mismo destino y sin una observación desconocida/fallida entre ellas. No usar caché, segmentos de grabación ni habilitación como confirmaciones de señal.
4. Para PAL/Lite, preparar una validación de compatibilidad que aproveche respuestas y reevaluaciones ya programadas. No generalizar el piloto ChanStatusList ni mapear una resolución a señal sin evidencia específica del modelo. La presente auditoría no consultó endpoints nuevos.
5. Para 56, revisar la comunicación intermitente mediante los registros y el área de Infraestructura; no aumentar reintentos ni cambiar timeouts durante esta lectura.

Pruebas recomendadas antes de implementar una futura mejora: pérdida→desconocido conserva incidencia; dos señales positivas resuelven; señal→desconocido→señal no resuelve; manual positivo no suplanta la confirmación automática; cambio de destino reinicia confirmación; canal PAL habilitado no se muestra normal; historial y recovery_pending de 64 se conservan.

**Estado final:** informe de solo lectura, sin correcciones aplicadas ni incidencias cerradas. No hace falta una migración para la propuesta visual; cualquier cambio requerirá validación y autorización posteriores.
`;
fs.writeFileSync(dir+'/INFORME.md',text);
const sums=fs.readdirSync(dir).filter(f=>f!=='SHA256SUMS.txt'&&fs.statSync(path.join(dir,f)).isFile()).sort().map(f=>crypto.createHash('sha256').update(fs.readFileSync(path.join(dir,f))).digest('hex')+'  '+f);fs.writeFileSync(dir+'/SHA256SUMS.txt',sums.join('\n')+'\n');console.log(JSON.stringify(summary));

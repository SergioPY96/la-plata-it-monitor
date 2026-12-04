const fs=require('fs'),path=require('path'),crypto=require('crypto'),z=require('zlib');
const dir=__dirname,d=require('./EVIDENCIA.json'),r=require('./REINICIO.json'),native=require('./NATIVE-VALIDATION.json'),status=require('./FINAL-STATUS.json');
if(native.passed!==4||native.failed!==0||native.node!=='24.18.1')throw Error('native_validation_missing');
const immediate=require('./ANTERIOR-INMEDIATO.json');
const previousMatched08=immediate.previousMatched.filter(x=>x.branch===8);
if(previousMatched08.length!==14||previousMatched08.filter(x=>x.category==='timeout').length!==6)throw Error('immediate_baseline_mismatch');
const baseline=JSON.parse(z.gunzipSync(fs.readFileSync(path.resolve(dir,'../monitoring-updater-20261126/INSTALLED-BASELINE.json.gz'))));
const release=path.resolve(dir,'../../../artifacts/la-plata-linux-phase11-019-020-20261126-r7/release');
const digest=b=>crypto.createHash('sha256').update(b).digest('hex');
const files=Object.keys(d.codeHashes).map(f=>{const old=Buffer.from(baseline.content['release/'+f],'base64'),current=fs.readFileSync(path.join(release,f));if(digest(current)!==d.codeHashes[f])throw Error('installed_code_differs:'+f);return {file:f,old:digest(old),current:digest(current),identical:old.equals(current)};});
const num=x=>Number(x).toLocaleString('es-PY',{maximumFractionDigits:3});
const py=t=>new Intl.DateTimeFormat('es-PY',{timeZone:'America/Asuncion',dateStyle:'short',timeStyle:'medium',hourCycle:'h23'}).format(new Date(t));
const summary={};
for(const label of ['before','after']){summary[label]={};for(const b of [8,65]){
 const rows=d.recordings[label].filter(x=>x.branch===b),attempts=rows.flatMap(x=>x.attempts||[]),posts=attempts.filter(x=>x.method==='POST'),normal=posts.filter(x=>x.category==='normal'),timeouts=posts.filter(x=>x.category==='timeout');
 summary[label][b]={parents:rows.length,timeReadsOk:attempts.filter(x=>x.path.endsWith('/time')&&x.category==='normal').length,queries:posts.length,normalSearches:normal.length,normalSearchAvgMs:normal.reduce((a,x)=>a+x.duration_ms,0)/normal.length,timeouts:timeouts.length,timeoutMinMs:timeouts.length?Math.min(...timeouts.map(x=>x.duration_ms)):null,timeoutMaxMs:timeouts.length?Math.max(...timeouts.map(x=>x.duration_ms)):null,allTimeoutsFirstPage:timeouts.every(x=>x.position===0),allTimeouts15min:timeouts.every(x=>(Date.parse(x.interval_end)-Date.parse(x.interval_start))===900000),allTimeouts401:timeouts.every(x=>x.technical?.http_status===401&&x.technical?.response_received===true),channels:[...new Set(rows.flatMap(x=>(x.channels||[]).map(x=>x.number)))].sort((a,b)=>a-b)};
}}
const a={at:d.at,cutoff:d.cutoff,completeWindow:false,summary,code:files,overlaps:d.overlapsAfter.length,configurationChanges:d.configurationAudit.length,rootCause:{timeout:'4s per physical request following Digest challenge; socket connection versus DVR response remains unproven',restart:'apt-daily-upgrade / unattended-upgrades / needrestart restarted PostgreSQL, SSH, fwupd; monitor followed dependency restart'},runtimeRegressionProven:false,problemPredatesDeployment:true,previousMatched:{branch8Checks:14,branch8Timeouts:6,firstTimeout:'2026-11-25T23:33:10.295Z',lastFiveBeforeDeploymentTimedOut:true},operationalCodeChanged:false,tests:{passed:4,failed:0,skipped:0,platform:process.platform,node:process.version,nativeUbuntu:native},futurePilot60sEnabled:false};
fs.writeFileSync(dir+'/ANALISIS.json',JSON.stringify(a,null,2)+'\n');
const csv='check,sucursal,inicio_py,categoria,latencia_ms,consultas_busqueda,canal_timeout,posicion,timeout_ms,http_previo\n'+d.recordings.after.map(x=>{const t=(x.attempts||[]).find(y=>y.category==='timeout');return [x.id,x.branch,py(x.started_at),x.category,x.latency_ms,x.search_queries,t?.channel_number??'',t?.position??'',t?.duration_ms??'',t?.technical?.http_status??''].map(x=>'"'+String(x).replaceAll('"','""')+'"').join(',');}).join('\n')+'\n';fs.writeFileSync(dir+'/BUSQUEDAS.csv',csv);
const rows=d.recordings.after.filter(x=>x.branch===8&&x.category==='timeout').map(x=>{const t=x.attempts.find(y=>y.category==='timeout'),job=d.recordingTimingsAfter.find(j=>j.check_id===x.id);return `| ${x.id} | ${py(x.started_at)} | ${t.channel_number} | ${t.position} | ${num(t.duration_ms)} | ${num(job.scheduler_delay_ms)} |`;}).join('\n');
const text=`# Fase 1.1: investigación de grabaciones DVR08 y reinicio 06:25

## Resultado

**Hallazgo de grabaciones acotado, causa última pendiente:** los 11 timeouts ocurren en la primera solicitud de búsqueda de una cámara, después de obtener el desafío Digest, con vencimiento de aproximadamente cuatro segundos por solicitud. No vencen en la cola, la paginación ni el plazo total de 45 segundos. No se ha demostrado una regresión del monitor ni se ha demostrado si la espera procede del DVR, su enlace o la segunda conexión TCP.

**Reinicio explicado:** apt-daily-upgrade.timer inició mantenimiento automático a las 06:24:41 del 27/11. unattended-upgrades invocó needrestart, cuyo log registra la orden de reiniciar fwupd, PostgreSQL y SSH. Systemd detuvo y recuperó el monitor con sus dependencias. No fue una recuperación por crash de Fase 1.1. Que sea un temporizador configurado no demuestra que esta ventana estuviera coordinada administrativamente.

**Sin cambios operativos:** no se modificó código en Ubuntu, base, intervalos, DVR, reglas ni Windows. No se habilitaron 60 segundos. La recopilación de 24 horas sigue programada hasta el **27/11 a las 18:06:59**, Paraguay. Este informe no sustituye ese cierre futuro.

## Evidencia comparable y sus límites

- Después: 26/11 18:06:59 → 27/11 07:52:58,941, igual corte que el informe anterior. Antes: 24/11 18:06:59 → 25/11 07:52:58,941. Catorce búsquedas por DVR y tramo.
- DVR08: canales 01–08; DVR65: 01–04. Ambos mantienen programación por movimiento, período de 24 horas, consultas empezando por los últimos 15 minutos, expansión a intervalos más antiguos solo si hace falta, mismo perfil trackList/searchResultPosition/sin namespace y posición inicial 0.
- Los timeouts de ambos tramos corresponden a intervalos de **15 minutos**, posición 0. No son recorridos completos del archivo de 24 horas. Las fechas y los segmentos buscados pertenecen a días distintos; no se afirma equivalencia de contenido ni de actividad del DVR.
- Límites idénticos en el código anterior verificado y R7 instalado: 64 búsquedas/DVR, 4/canal, 4 páginas, 45 segundos totales y 4 segundos por intercambio HTTP. La identidad de código operativo se verificó contra los hashes leídos en Ubuntu; el parser/algoritmo de grabaciones es idéntico byte por byte.
- SQL READ ONLY, lock_timeout 1 s y statement_timeout 15 s. Solo resultados guardados y registros del sistema; cero consultas a DVR y cero archivos remotos creados. Evidencia anonimizada: sin contraseñas, cabeceras Authorization, cuerpos XML ni videos.

| DVR | Timeouts antes / después | Búsquedas POST antes / después | Media de POST exitosos antes / después |
|---|---:|---:|---:|
| 08 | 1 / 11 | 107 / 51 | 721 / 2.023 ms |
| 65 | 0 / 0 | 56 / 56 | 423 / 431 ms |

La reducción de 107 a 51 solicitudes en 08 se debe al corte temprano tras el primer timeout; no es una mejora de eficiencia ni una reducción de canales configurados. Las consultas exitosas también se volvieron más lentas en 08. El control 65 permanece similar, pero tiene otro hardware y cuatro canales: no descarta por sí solo una regresión específica de modelo o un problema de red de 08.

## Etapa en que se produce el vencimiento

| Etapa | Evidencia | Conclusión |
|---|---|---|
| Espera del programador | Retraso de estos trabajos 0,561–1,736 s; inicio de check 19–136 ms después de inicio del trabajo | No consume el plazo HTTP de cuatro segundos; no explica el vencimiento observado |
| Consulta de reloj | 14/14 respuestas HTTP200 correctas en ambos DVR y ambos tramos | El DVR respondió y permitió autenticación para esa consulta |
| Desafío Digest | En los 11 errores se conserva response_received=true, http_status=401; los contadores muestran emisión de las dos solicitudes del intercambio | Hubo respuesta inicial de desafío; no equivale a credenciales rechazadas |
| Petición autenticada | Timeout a 4.021–4.108 ms, sin respuesta final registrada | El límite físico de 4.000 ms venció; no hay timestamps de socket conectado o primeras cabeceras de la segunda respuesta para distinguir conexión de procesamiento/respuesta |
| Paginación | Todos los errores en position=0 | No son bloqueos de página posterior ni pagination_stalled |
| Presupuesto total | Padres entre 4,1 y 17,5 s; ejecuciones completas por debajo de 17,7 s | No se alcanza el total de 45 s ni el lease de 120 s |
| Cancelación/configuración | Sin block_reason; reason de trabajos null; sin cambios de configuración registrados | No hay evidencia de aborto, pausa o cambio de destino en estos casos |

**Detalle importante:** el transporte conserva en un objeto la evidencia de ambas fases Digest. Por eso el último HTTP401 del desafío permanece al expirar la segunda petición. No prueba que el segundo intercambio devolviera 401; tampoco prueba que su TCP llegara a conectar. El estado correcto sigue siendo timeout / **No verificable**, no Error de autenticación ni Falla confirmada de grabación.

| Check | Inicio Paraguay | Canal donde se detuvo | Página | Intento ms | Retraso del programador ms |
|---|---|---:|---:|---:|---:|
${rows}

Los errores aparecen en distintos canales, no exclusivamente en canal 02 sin señal. No se deduce que un canal sin señal provoque el timeout ni que no existan segmentos.

## Concurrencia y nuevo despacho

Cero solapamientos temporales guardados de estas grabaciones con diagnósticos generales, reloj, otras grabaciones o diagnósticos manuales del mismo DVR. Se revisaron checks padre, no filas auxiliares de endpoints. Esto no permite ver accesos externos como iVMS ni solicitudes que no dejaran registro.

No hay eventos administrativos device_config de 08/65 desde el despliegue en la consulta realizada. La agenda sigue cada hora. La exclusión por dispositivo y el carril único de grabaciones se conservaron. No se encontraron categorías interrupted, query_limit o page_limit que expliquen los 11 vencimientos.

El primer timeout del tramo posterior ocurri? el 26/11 a las 18:33, pero se comprobaron timeouts el 25/11 y cinco consecutivos antes de instalar Fase 1.1. **Ni el reinicio de las 06:25 ni el despliegue Fase 1.1 originaron el problema observado.** Esto no permite excluir todo efecto incremental del monitor ni identificar por s? solo la causa externa de su empeoramiento. Que la respuesta tarde más no identifica por sí solo congestión de red, carga interna, HDD o un proceso externo: esas causas siguen sin demostrarse.

## Comparación de código y pruebas aisladas

El adaptador recordings.js mantiene SHA-256 **df46534ba3634bd48c7b370ef3b0dfde4558509d3d03f28d194bd99377aecc84**. En transport.js, las diferencias consisten en aceptar el callback onRequest y ejecutarlo con catch para contabilidad; el plazo, las peticiones y Digest se conservan. requestTrace.onRequest solo incrementa un contador en RAM. El servicio añade trazabilidad y preserva los límites de búsquedas y total.

Se ejecutaron **4 pruebas aprobadas, 0 fallidas y 0 omitidas**, Node ${process.version} sobre ${process.platform}, con servidor simulado en 127.0.0.1 y credenciales ficticias. En cada versión (anterior y Fase 1.1):

1. Digest normal obtiene respuesta autenticada.
2. Búsqueda cuya segunda respuesta se retrasa más de cuatro segundos vence con la misma categoría y metadatos 401 del desafío; el adaptador conserva los ocho canales unverified, sin falsa confirmación de grabación.

Se repitieron las mismas **4 pruebas en Ubuntu 24.04 / Node 24.18.1**, tambi?n 4 aprobadas, 0 fallidas y 0 omitidas, en el laboratorio QEMU con red restringida. No se instal? software en producci?n.

Estas pruebas reproducen el **mecanismo observado**, no el firmware ni el enlace de 08. No demuestran que el problema real sea exclusivamente del DVR. No se preparó una modificación operativa arbitraria: sin regresión demostrada, aumentar timeouts o reintentar podría ocultar la causa y aumentar carga. Tampoco se afirma una validación Ubuntu nueva: el ensayo de transporte fue local, no un despliegue Linux.

Siguiente evidencia útil, si luego se autoriza: registrar únicamente fases y tiempos de socket/conexión/cabeceras en las comprobaciones ya programadas, sin añadir peticiones, cuerpos ni credenciales; contrastar con Infraestructura y actividad externa del DVR. Hasta entonces, conservar No verificable.

## Causa del reinicio de las 06:25

Cadena documentada en journal, systemctl y logs de unattended-upgrades:

1. apt-daily-upgrade.timer LastTriggerUSec: **27/11 06:24:41**. Servicio iniciado en ese momento y terminado correctamente **06:26:09**, Result=success.
2. unattended-upgrades declara actualizaciones de bibliotecas/paquetes a **06:24:47**, incluidas bibliotecas Kerberos y otras; finaliza con All upgrades installed.
3. En /var/log/unattended-upgrades/unattended-upgrades-dpkg.log, bloque **06:24:47–06:25:05**, línea lógica 1924 según el recolector, figura **systemctl restart fwupd.service postgresql@16-main.service ssh.service**. Son datos del log, no una orden ejecutada por esta investigación.
4. El monitor tiene Requires/After sobre postgresql@16-main.service; guard.timer tiene PartOf=monitor y el monitor BindsTo=guard.timer. Journal: monitor detenido **06:25:00**, PostgreSQL detenido **06:25:02**, PostgreSQL iniciado **06:25:04**, guardián satisfactorio **06:25:18**, monitor iniciado **06:25:18**. El temporizador del guardián fue detenido e iniciado en ese recorrido.
5. En otro bloque de esa misma actualización se registra reinicio de packagekit. Las entradas de getty, logind y unattended-upgrades bajo “Service restarts being deferred” son **reinicios diferidos**, no se contabilizan como ejecutados. REINICIO.json conserva contexto/posiciones; no confundir una lista de órdenes candidatas con servicios reiniciados.

Clasificación: **mantenimiento automático programado por el sistema**, con recuperación normal de dependencias. No es un crash del monitor, activación de rollback ni recuperación por lease vencido. No hay reinicio del host. El cron diario de las 06:25 también ejecutó run-parts, pero comenzó después de la parada del monitor y no es la causa demostrada de la orden registrada por needrestart.

Queda sin demostrar si este mantenimiento estaba acordado con el responsable de operación. Conviene coordinar su ventana y las dependencias para disponibilidad; esta investigación no deshabilitó actualizaciones ni alteró políticas.

## Recopilación y cierre pendiente

El recolector conserva inicio 26/11 18:06:59 y fin previsto **27/11 18:06:59 Paraguay**. A la captura de investigación había ${d.observer.sampleCount} muestras, última ${py(d.observer.lastSampleAt)}; STATE.json aún no tiene completed porque no corresponde cerrar antes de tiempo. La observación permanece programada; no se alteró su temporizador.

El cierre completo aún no puede entregarse: es futuro respecto de esta investigación. La recopilación y su cierre están automatizados; **el análisis final no debe declararse automatizado ni terminado sin ejecutar y comprobar esa revisión**. Después de las 18:06:59 debe reutilizarse collect.py del informe de observación para el intervalo cerrado, comprobar completed/closedAt, temporizador deshabilitado, muestra de cierre y posibles errores; luego agregar las grabaciones restantes de 08/65. No basta con extrapolar estas catorce búsquedas.

verify-close.cjs rechaza evidencia parcial. No se habilitan pilotos ni sondeos de 60 segundos con este informe. Los ensayos futuros pueden continuar aislados; la decisión de piloto real conserva los criterios y bloqueos del informe de observación.
`;
fs.writeFileSync(dir+'/INFORME.md',text);
const sums=fs.readdirSync(dir).filter(f=>f!=='SHA256SUMS.txt'&&fs.statSync(path.join(dir,f)).isFile()).sort().map(f=>digest(fs.readFileSync(path.join(dir,f)))+'  '+f);fs.writeFileSync(dir+'/SHA256SUMS.txt',sums.join('\n')+'\n');console.log(JSON.stringify(a));

const fs=require('fs'),path=require('path'),crypto=require('crypto'),assert=require('assert/strict');
const dir=__dirname,read=n=>JSON.parse(fs.readFileSync(path.join(dir,n),'utf8').replace(/^\uFEFF/,'')),write=(n,v)=>fs.writeFileSync(path.join(dir,n),JSON.stringify(v,null,2)+'\n');
const post=read('POSTCHECK.json'),apply=read('APPLY-RESULT.json'),backup=read('FRESH-BACKUP.json'),pkg=read('PACKAGE-VERIFIED.json'),pre=read('PRECHECK.json'),first=read('READINESS.json');
assert.equal(post.passed,true);assert.equal(apply.exitCode,0);assert.equal(post.installed.configurationPreserved,true);assert.equal(post.installed.protectionsPreserved,true);assert.equal(post.sql.rejectedProbeAuditWrites,0);
assert.equal(post.sql.migrations,20);assert.equal(post.sql.dvr,63);assert.equal(post.observer.phase,'prepared');assert.equal(post.observer.activationAuthorized,false);assert.equal(post.observer.timerEnabled,false);assert.equal(post.observer.service.ConditionResult,'no');
const samples=[1,2,3].map(n=>read('READINESS-RECENT-'+n+'.json')),t=post.observer.thresholds;
const passed=s=>{const m=s.metrics;return m.schedulerP95Ms<=t.maxSchedulerP95Ms&&m.schedulerMaxMs<=t.maxSchedulerMs&&m.pending<=t.maxPending&&m.connections<=t.maxConnections&&m.duplicateResults===0&&m.unrecoveredExpiredLeases===0&&m.clockGapMaxSeconds<=450};
assert.ok(samples.every(passed),'recent_readiness_threshold_failed');assert.ok(post.observer.cpuFractionOfCore!==null&&post.observer.cpuFractionOfCore<t.maxCpuFractionOfCore);
for(const d of post.api.devices){assert.equal(d.staleRejected,412);assert.equal(d.missingRejected,428);assert.equal(d.versionUnchanged,true);assert.equal(d.intervalSeconds,900);assert.equal(d.legacyWindowsR5Read,200);}
const windows=read('WINDOWS-SHORTCUTS-READONLY.json');assert.ok(windows.some(w=>w.sha256==='619776f532b009a4359c467cd35e4337cd430ceb19f084e2033785f3c8dcf3fc'));
const dvrs=pre.data.devices.filter(d=>d.type==='dvr').sort((a,b)=>a.branch-b.branch||Number(a.id)-Number(b.id));assert.equal(dvrs.length,63);
fs.writeFileSync(dir+'/INTERVALOS-DVR.csv','sucursal,device_id,interval_seconds,check_method,enabled\n'+dvrs.map(d=>[d.branch,d.id,d.interval,d.method,d.enabled].join(',')).join('\n')+'\n');
const off=apply.events.find(e=>e.ActiveState!=='active'),up=apply.events.find(e=>e.elapsedSeconds>off.elapsedSeconds&&e.ActiveState==='active');assert.ok(off&&up);
const downtime=+(up.elapsedSeconds-off.elapsedSeconds).toFixed(3),verifiedBy=+(apply.elapsedSeconds-off.elapsedSeconds).toFixed(3),tz=x=>new Intl.DateTimeFormat('es-PY',{timeZone:'America/Asuncion',dateStyle:'short',timeStyle:'medium'}).format(new Date(x));
const result={at:post.at,status:'CAS_installed_observer_prepared_not_activated',version:pkg.casVersion,activeStage:apply.deployment.stage,release:apply.deployment.id,previousRelease:apply.deployment.previous,toolingHash:apply.deployment.toolingHash,archiveSha256:pkg.archiveSha256,casManifestSha256:pkg.casManifestSha256,observerVersion:pkg.observerVersion,observerArchiveSha256:pkg.observerArchiveSha256,installationPassed:true,pilotActivated:false,readyToRequestPilotAuthorization:true,observationStart:null,observationEnd:null,intervalsChanged:false,migrationsApplied:false,windowsChanged:false,postgresOrHostRestarted:false,controlledPauseSeconds:downtime,httpsVerificationUpperBoundSeconds:verifiedBy,backup,apiChecks:post.api,observer:post.observer,recentReadiness:samples.map(s=>({at:s.at,start:s.windowStart,...s.metrics,passed:passed(s)})),startupReadiness:first.metrics,postInstallJobs:post.sql.jobsSinceInstall,legacyWindowsR5Hash:windows.find(w=>w.sha256)?.sha256,limitations:['Recent five-minute rolling windows overlap; not a completed 24-hour pilot','Recording searches were not forced; no new recording job occurred in the short post-installation window','Fresh pre-installation backup not restored in this phase; updater used the still-valid exhaustive real restore receipt bound to its original snapshot','Installed observer uses root operator token only in memory; target scope is enforced by protected adapter, token itself is broader','IP BPF directives are defense in depth; no firewall expansion or BPF capability claim','Conflict notices are durable local JSON/journal; no external delivery configured']};
write('RESULTADO.json',result);
const tick=String.fromCharCode(96),code=x=>tick+x+tick,base=post.observer.baseline;
const report=`# Instalación del componente CAS y preparación del piloto 01/03

## Dictamen

**Componente instalado y verificado en Ubuntu. Observador instalado, preparado, detenido y con timer deshabilitado. Piloto NO activado.** Se puede solicitar autorización para el piloto de 24 horas, tras revalidar el estado al elegir su inicio. No hay inicio ni cierre de ventana asignados.

Cierre técnico: ${tz(post.at)}, Paraguay. La comprobación de estabilización más reciente es ${tz(samples.at(-1).at)}. No representa una observación productiva de 24 horas ni autoriza una ampliación global.

## Versión y procedencia

| Componente | Resultado |
|---|---|
| Versión de paquete backend | ${pkg.casVersion} |
| Stage / release activo | ${apply.deployment.stage} / ${apply.deployment.id} |
| Release anterior conservado | ${apply.deployment.previous} |
| PostgreSQL | 16.15; esquema 020; cero migraciones ejecutadas |
| Tooling de respaldo | ${apply.deployment.toolingHash}; streaming conservado |
| ZIP ensayado | la-plata-linux-backup-stream-20261130-r4.zip |
| SHA-256 ZIP completo | ${pkg.archiveSha256} |
| SHA-256 manifiesto CAS | ${pkg.casManifestSha256} |
| Observador | ${pkg.observerVersion} |
| SHA-256 ZIP observador | ${pkg.observerArchiveSha256} |
| SHA-256 manifiesto observador | ${pkg.observerManifestSha256} |

Se utilizó el componente CAS anidado del r4 exacto ensayado, compatible con el tooling corregido. El paquete CAS original del 28/11 esperaba el tooling antiguo; se conservó sin editar. Los tres archivos funcionales de CAS del r4 coinciden byte a byte con el original aprobado; el r4 incorpora la sucesión del tooling y el verificador/restaurador acotados ya ensayados. El observador r3 original permanece sin repaquetar: su referencia al ZIP CAS original se conserva como procedencia y la compatibilidad funcional se verifica por hashes, no cambiando manifiestos históricos.

Se verificaron el ZIP, los ${pkg.sourceFilesVerified} archivos declarados y el manifiesto exterior (916 archivos en total), payload CAS, 20 checksums de migraciones, pruebas nativas auténticas y el baseline real. El actualizador volvió a exigir sus controles internos de integridad, restauración y recibo nativo al ejecutar apply. No se fabricaron aprobaciones ni se cambiaron fechas de recibos.

## Acciones reales y pausa

1. Precheck SSH/sudo, host verificado: Ubuntu 24.04, Node 24.18.1, PostgreSQL 16, guardián conforme, HTTPS y scheduler activos, 63 DVR y 304 canales. Copia nocturna del 01/12 verificada por SHA-256.
2. Se conservó el workspace preparado y su recibo de restauración real del 30/11, todavía vigente. Coincidían deployment y toda la configuración, por lo que no se reemplazó esa evidencia ni se repitió innecesariamente la restauración.
3. Se generó además un respaldo previo nuevo mediante el servicio corregido, sin detener el monitor. Archivo ${code(backup.path)}; ${backup.bytes} bytes; SHA-256 **${backup.sha256}**, coincidente con metadata.
4. Se ejecutó la CLI protegida ${code('cas/code-update.cjs apply --manifest-sha256='+pkg.casManifestSha256+' --confirm=CODE_ONLY_KEEP_020')}. Coordinó parada ordenada, guardián/timers propios, publicación de release, autorización persistente y arranque. Su reversión automática quedó disponible, pero no fue necesaria.
5. Servicio nuevamente activo tras **${downtime} s** desde la primera observación de parada; verificación HTTPS terminada antes de **${verifiedBy} s**. CLI completa: ${apply.elapsedSeconds} s. No se detuvo PostgreSQL ni se reinició Ubuntu: no fue necesario.
6. Se instaló el observador r3 con el instalador probado, sustituyendo únicamente sus parámetros de laboratorio/archivo por modo producción y ruta protegida. Plantilla intacta; hashes de plantilla y renderizado en OBSERVER-INSTALL.json. Configuración vinculada al release nuevo y baseline actualizado.
7. Validación API, rechazo de precondiciones, contrato r5, guardián, programador, tablas/configuración, sandbox declarativo y bloqueo de activación comprobados. Todas las 64 configuraciones —63 DVR y una computadora— coinciden con las anteriores.

El respaldo nuevo de esta fase **no se declara restaurado**. La evidencia exhaustiva reutilizada por el actualizador está vinculada al CMS ${code('20261130T201059648Z-b0890956.dump.cms')}, SHA-256 ${code('ef73db4ea6ff4c07d8de4b40435e8482779dea6b8455b323ec1f0090f7a93e10')}: dos restauraciones, 33 tablas y todas sus 1.679.910 filas, sin muestreo. Esa evidencia seguía vigente y pasó el gate original; no se compara contra una base operativa que continúa cambiando. El nuevo CMS añade una copia más reciente conservada antes de la pausa.

Para la ejecución nueva el servicio mantuvo MemoryMax=192 MiB y terminó con Result=success/ExecMainStatus=0. systemd ya no exponía MemoryPeak al consultar tras su salida y el journal no conservó ese contador; se registra como **no disponible**, no se inventa una cifra. La medición real de 128,1 MiB del ensayo anterior permanece diferenciada.

## Verificaciones de API y seguridad

| Prueba real | DVR 01 / ID 5 | DVR 03 / ID 11 |
|---|---|---|
| GET configuración condicional | HTTP 200, ETag fuerte | HTTP 200, ETag fuerte |
| Protocolo | atomic-if-match-v1 | atomic-if-match-v1 |
| If-Match obsoleto | HTTP 412 | HTTP 412 |
| If-Match ausente | HTTP 428 | HTTP 428 |
| Versión antes/después | Idéntica | Idéntica |
| GET legacy utilizado por r5 | HTTP 200 | HTTP 200 |
| Intervalo final | 900 s | 900 s |

Las cuatro solicitudes negativas contenían únicamente **900 segundos**, nunca 300; por tanto no podían activar el piloto. Se persistieron sus UUID antes del envío. No hubo solicitudes de mutación exitosas, cambios de versión o filas de operación condicional en monitoring_audit: **0**. No se ejecutaron diagnósticos manuales ni peticiones ISAPI de prueba.

El acceso directo habitual de Windows continúa apuntando al ejecutable r5; SHA-256 ${code(result.legacyWindowsR5Hash)}. Se leyó para comprobarlo, sin modificar ejecutable, enlace, preferencias o DPAPI. La compatibilidad nueva se validó mediante el contrato API real, los hashes y los ensayos nativos previos; no se presenta como una nueva prueba gráfica Tauri en esta intervención.

## Observador y reversión individual

- Código protegido: ${code('/opt/la-plata-it-monitor-pilot/observer-0103')}.
- Plan/aprobación: ${code('/etc/la-plata-it-monitor-pilot/observer-0103/')}.
- Estado, baseline y notificaciones: ${code('/var/lib/la-plata-it-monitor-pilot/observer-0103/')}.
- Estado ${code('prepared')}; aprobación false; validUntil null; marcador ACTIVATED.json ausente; timer disabled/inactive; servicio inactive.
- Se solicitó un arranque de comprobación con el marcador ausente: systemd omitió ExecStart por ConditionResult=no, PID 0 y sin timestamp de ejecución. No se simuló una autorización ni se ejecutó el servicio de observación en producción.
- ${code('runner.cjs --once')} en preparado: **0 solicitudes**. ${code('--check')}: HTTPS, autorización administrativa y lector SQL read-only verificados, **0 escrituras**. Las consultas GET no generan diagnósticos ISAPI.
- Límites de la unidad: CPU 5%, RAM 128 MiB, swap 0, 48 tareas, timeout 50 s, I/O 5 MB/s lectura y 1 MB/s escritura sobre el dispositivo aprobado. Unidades renderizadas verificadas contra plantilla y permisos; no se amplió nftables.
- Las directivas BPF se conservan como defensa adicional; no se afirma que un build -BPF_FRAMEWORK las aplique. La lista de destinos/rutas/métodos del adaptador y el código protegido permanecen como controles verificables.
- Solo 5 y 11 pueden pasar de 900 a 300 tras una futura autorización. Keys/versiones se persisten antes del PATCH; la reversión 300→900 exige If-Match e Idempotency-Key propios. HTTP 412 detiene la reversión de ese DVR, deja el cambio ajeno intacto y notifica; no hay fallback al endpoint legacy sin precondición.
- Ventana futura fija de 86400 s; timer cada minuto, estado durable, manejo de reinicios, errores SQL y respuestas perdidas. Al cierre revierte únicamente los intervalos que siguen bajo su propia versión.
- Notificaciones durables locales (OPERATOR-REQUIRED.json/journal); sin envío externo. El token administrativo raíz se usa en memoria y es más amplio que dos DVR: la limitación de alcance está en el adaptador protegido, no en un token nuevo con scope estrecho. No se exportó al cliente.

## Baseline y estabilización

Baseline real de 24 horas actualizado por el lector SQL limitado:

| Sucursal | Comprobaciones | P95 duración | Timeouts |
|---|---:|---:|---:|
${base.devices.map(d=>'| '+(d.id==='5'?'01':'03')+' | '+d.n+' | '+Number(d.p95).toFixed(2)+' ms | '+d.timeouts+' |').join('\n')}

La primera ventana desde la recuperación mostró un **P95 de retraso de ${first.metrics.schedulerP95Ms.toFixed(2)} ms**, por encima de los 5000 ms exigidos. Se conservó esa lectura y no se cambiaron umbrales. Tres comprobaciones posteriores sobre ventanas móviles de cinco minutos, solapadas, mostraron estabilización:

| Lectura Paraguay | P95 retraso | Máximo retraso | Pendientes | Conexiones | Duplicados / leases vencidos |
|---|---:|---:|---:|---:|---|
${samples.map(s=>'| '+tz(s.at)+' | '+s.metrics.schedulerP95Ms.toFixed(2)+' ms | '+s.metrics.schedulerMaxMs.toFixed(2)+' ms | '+s.metrics.pending+' | '+s.metrics.connections+' | '+s.metrics.duplicateResults+' / '+s.metrics.unrecoveredExpiredLeases+' |').join('\n')}

Las tres cumplen los límites existentes: P95≤5 s, máximo≤30 s, cola≤10, conexiones≤8, duplicados/leases vencidos=0 y cadencia horaria≤450 s. La duración P95 de ejecución se conserva separada del retraso del scheduler en los JSON; no son la misma medición. CPU del backend observada: ${(post.observer.cpuFractionOfCore*100).toFixed(3)}% de un núcleo, durante ${post.observer.cpuSampleSeconds.toFixed(3)} s, no CPU total del servidor. Es evidencia puntual; no un ensayo de 24 horas ni una garantía para ampliar las 65 sucursales.

En el postcheck se observaron ${post.sql.jobsSinceInstall.map(x=>x.executions+' trabajos '+x.kind+' ('+x.real_queries+' consultas reales)').join(' y ')} después de instalar. Las consultas reales no implican por sí solas respuestas satisfactorias del DVR. No hubo búsquedas de grabaciones nuevas dentro de esa ventana corta; no se forzaron, y sus configuraciones/code path se preservaron.

## Pruebas utilizadas

- Integridad/procedencia del artefacto exacto y baseline actual: repetidas en esta intervención.
- 50 pruebas nativas del r4 y ensayo protegido completo con guardián/reinicio/rollback: recibos del 30/11 reutilizados y vigentes al aplicar.
- 60 pruebas nativas operativas del observador/CAS: reutilizadas con fuentes funcionales idénticas verificadas; cubren carreras reales, ABA, respuesta perdida, PostgreSQL interrumpido/reiniciado, 900→300→900, conflicto independiente y contrato r5. Son grupos solapados, no 110 casos únicos nuevos.
- API real de producción: dos ETags, dos rechazos 412, dos rechazos 428, dos lecturas legacy y comprobación SQL de cero operaciones condicionales persistidas.
- Instalador y unidad de observador: instalación real, verificación systemd, ConditionResult=no sin ejecutar, estado preparado sin solicitudes, check de lectura/autorización y conservación de plan/permisos.
- Verificación final: integridad, release/schema/tooling, servicios, configuración completa preservada, 63 DVR/304 canales/65 sucursales/63 credenciales, monitoreo activo y estabilización de cola.

No se reejecutaron suites mutantes ni simulaciones de cambios sobre la base operativa. Las 24 horas simuladas de los ensayos previos no se presentan como un piloto productivo ya completado.

## Estado final y autorización pendiente

**Sí: la instalación e integración están listas para solicitar la activación controlada de 01/03**, manteniendo revalidación de estado al iniciar. Continúan **60 DVR a 15 minutos y 3 a 5 minutos** (07, 17 y 35, preexistentes); 01/03 permanecen a 15 minutos. INTERVALOS-DVR.csv muestra la configuración original preservada, comprobada por comparación completa posterior. Relojes a 5 minutos y grabaciones con sus intervalos originales; no se cambió concurrencia ni se activaron sondeos de 60 segundos.

Antes de activar falta la autorización explícita con referencia, responsable de conflictos y fecha/hora elegida; revalidar release, guardián, recursos, baseline y versiones. APPROVAL.json continúa false y no tiene plazo de activación. No se asignaron inicio/cierre. Los mantenimientos automáticos de Ubuntu ya documentados pueden introducir huecos: el observador debe registrarlos, sin certificar una ventana completa cuando falte evidencia.

Windows, DVR, historial e incidencias no se modificaron manualmente. El monitoreo normal siguió incorporando observaciones y recuperaciones. No hubo push.

[Operación, activación posterior y reversión](OPERACION.md). No ejecutar la activación como parte de este cierre.
`;
fs.writeFileSync(dir+'/INFORME.md',report);
const operation=`# Operación y reversión — componente CAS instalado

Release validado: ${code(result.release)}. El observador está preparado y NO activado. No cambiar los otros 61 DVR ni grabaciones, relojes o incidencias.

## Comprobación segura

${tick.repeat(3)}bash
sudo node /opt/la-plata-it-monitor-pilot/observer-0103/runner.cjs --check
sudo systemctl show la-plata-monitor-pilot-0103-observer.timer -p ActiveState,UnitFileState
${tick.repeat(3)}

El check consulta HTTPS, autorización, configuraciones 5/11 y SQL almacenado; no activa ni ejecuta ISAPI. El timer debe seguir inactive/disabled mientras no exista autorización nueva.

## Activación posterior: no ejecutada ni autorizada por este informe

Revalidar el release exacto, guardián, recursos, baseline, versiones condicionales, intervalos 900 de 5/11 y ausencia de cambios ajenos. Designar responsable que revise las notificaciones locales. Preparar APPROVAL.json protegido root 0600 con approved=true únicamente tras recibir esa autorización: release exacto, durationSeconds=86400, targets=['5','11'], referencia verificable y validUntil futura que limite el inicio. No editar PLAN.json o INTEGRITY.json fuera del procedimiento protegido ni fabricar recibos.

La CLI de activación, para esa fase futura, es ${code('sudo node /opt/la-plata-it-monitor-pilot/observer-0103/runner.cjs --activate --confirm=ACTIVATE_PILOT_0103_24H')}. El propio mecanismo persiste claves y ventana antes de cambiar intervalos y habilita su timer. No ejecutar PATCH manuales ni habilitar el timer por separado. Registrar inicio/cierre reales de STATE.json y conservar la evidencia.

## Criterios y recuperación del piloto

P95 de despacho≤5 s; máximo≤30 s (crítico>60 s); cola≤10; conexiones≤8; ningún duplicado ni lease vencido sin recuperar; cadencia horaria≤450 s; RAM backend≤384 MiB y CPU≤15% de un núcleo. Para cada objetivo: mínimo 20 comprobaciones antes de evaluar latencia/tasa, P95≤min(2000 ms, 1,25×baseline), timeouts>2% con al menos 2 eventos y muestra mínima20. Tres strikes suaves consecutivos requieren reversión; fallas críticas detienen el avance. Huecos>90 s se conservan como falta de evidencia. Los umbrales efectivos son los del PLAN.json protegido.

Al terminar 86400 s o ante degradación, el observador revierte 300→900 por DVR con su versión/Idempotency-Key original. Un 412 conserva el cambio ajeno y notifica, sin reintento con una versión adoptada. Si PostgreSQL/HTTPS no están disponibles, el estado conserva rollback pendiente para reintentar al recuperar; revisar OPERATOR-REQUIRED.json y journal. No restaurar una base antigua ni sobrescribir configuraciones ajenas para resolverlo.

## Reversión del código instalado

El instalador ensayado ya ofreció rollback automático durante apply; no fue necesario. El release anterior ${code(result.previousRelease)} y su manifiesto se conservan. Para un fallo crítico del código usar únicamente el rollback protegido del mismo workspace, con recibos auténticos vigentes, integridad y ausencia de conflictos comprobadas:

${tick.repeat(3)}bash
sudo node /var/lib/la-plata-it-monitor-pilot/staging/backup-stream-production-r4-20261130/cas/code-update.cjs rollback --manifest-sha256=${pkg.casManifestSha256} --confirm=CODE_ONLY_KEEP_020
${tick.repeat(3)}

Conserva esquema 020, datos y tooling de respaldo corregido. La evidencia nativa del instalador vence 24 horas después de ${pkg.nativeProofAt}; después debe renovarse mediante un ensayo real, no editando su fecha. Esa vigencia es un gate de instalación/rollback de código: no expira el backend en ejecución ni impide la reversión de intervalos del piloto mediante su API/autorización vigente.

Si se revierte código, mantener el observador detenido/deshabilitado y sin marcador: su expectedRelease dejará de coincidir y no debe activarse. Conservar código, estado y evidencia; preparar otra línea base antes de un nuevo intento. No retirar la corrección del respaldo ni eliminar releases/copias anteriores.
`;
fs.writeFileSync(dir+'/OPERACION.md',operation);
const files=fs.readdirSync(dir).filter(n=>n!=='SHA256SUMS.txt'&&fs.statSync(path.join(dir,n)).isFile()).sort();fs.writeFileSync(dir+'/SHA256SUMS.txt',files.map(n=>crypto.createHash('sha256').update(fs.readFileSync(path.join(dir,n))).digest('hex')+'  '+n).join('\n')+'\n');
console.log(JSON.stringify({completed:true,version:result.version,release:result.release,observer:result.observerVersion,readyForAuthorization:true,pilotActivated:false,controlledPauseSeconds:downtime,report:path.join(dir,'INFORME.md')}));

// Final evidence report. Refuses to claim completion without the real restore receipt.
const fs=require('node:fs'),path=require('node:path'),crypto=require('node:crypto'),assert=require('node:assert/strict');
const root=__dirname,read=n=>JSON.parse(fs.readFileSync(path.join(root,n),'utf8').replace(/^\uFEFF/,''));
const final=read('FINAL-VERIFIED.json'),restore=read('RESTORE-VERIFIED.json'),backup=read('BACKUP-RESULT.json'),apply=read('APPLY-RESULT.json'),resources=read('RESOURCE-METRICS.json'),pre=read('PRECHECK.json'),custody=read('LOCK-CUSTODY.json');
const overnight=read('OVERNIGHT.json'),continuity=read('CONTINUITY.json'),packages=read('PACKAGE-RESTART.json');
assert.equal(overnight.health.ready,true);assert.equal(overnight.health.tlsVerified,true);
assert.ok(packages.selectedLines.filter(l=>l.includes('systemctl restart')&&l.includes('postgresql@16-main.service')).length===2);
assert.equal(final.passed,true);assert.equal(restore.dataVerified,true);assert.equal(restore.temporaryClusterRemoved,true);assert.equal(restore.rowLimit,null);assert.equal(restore.sampling,false);
assert.equal(restore.backupSha256,backup.sha256);assert.equal(final.backupSha256,backup.sha256);assert.equal(apply.exitCode,0);
assert.equal(final.verification.backendCodeUnchanged,true);assert.equal(final.verification.settingsPreserved,true);assert.equal(final.verification.changedFiles.length,1);
assert.equal(final.verification.deployment.toolingHash,'eecbb6d4a9c02556729915bc5065f972a5b5914ccf99062b0e56090c6e7b1840');
assert.ok(Object.values(resources.units).every(x=>x.oomObserved===0&&x.oomKillObserved===0));
const MB=n=>(n/1024**2).toFixed(1),b=resources.units['la-plata-it-monitor-pilot-backup.service'];
assert.equal(Number(b.memoryMax),192*1024**2);assert.ok(b.memoryPeakObserved<=Number(b.memoryMax));
const all=restore.allRestoredTableCounts;assert.equal(all['public.device_credentials'],63);assert.equal(all['public.devices'],64);assert.equal(all['public.dvr_channels'],304);
const auxiliaryErrors=fs.readdirSync(root).filter(n=>/^BS-RESTORE-PROGRESS-.*\.json$/.test(n)).filter(n=>read(n).status!==0).map(n=>({file:n,classification:'optional_isolated_progress_read_timeout',timeoutSeconds:15}));
const failures=apply.events.filter(x=>x.ActiveState!=='active');const first=failures[0],up=apply.events.find(x=>x.elapsedSeconds>first.elapsedSeconds&&x.ActiveState==='active');assert.ok(up);
const pause=+(up.elapsedSeconds-first.elapsedSeconds).toFixed(3),checked=+(apply.commandElapsedSeconds-first.elapsedSeconds).toFixed(3);
const tz=d=>new Intl.DateTimeFormat('es-PY',{timeZone:'America/Asuncion',dateStyle:'short',timeStyle:'medium'}).format(new Date(d));
const peakRows=Object.entries(resources.units).filter(([u])=>u==='la-plata-it-monitor-pilot-backup.service'||u==='laplata-backup-stream-production-restore-20261130.service'||u.includes('-decode-')||/^laplata-019020-restore-[a-f0-9]+\.service$/.test(u)).map(([u,v])=>`| ${u} | ${MB(v.memoryPeakObserved)} MiB | ${MB(Number(v.memoryMax))} MiB | ${v.oomObserved} / ${v.oomKillObserved} |`).join('\n');
const tableRows=Object.entries(all).sort(([a],[b])=>a.localeCompare(b)).map(([name,n])=>`| ${name} | ${n} | Coincidente en todas las filas |`).join('\n');
const result={at:final.at,status:'protected_backup_streaming_installed_real_backup_fully_restored',scope:'Only backup tooling and its protected manifest succession',productionModified:true,productionDatabaseSchemaChanged:false,backendCodeUpdated:false,windowsModified:false,dvrConfigurationsModified:false,intervalsChanged:false,additionalManualDiagnostics:0,activeStage:final.verification.deployment.stage,activeRelease:final.verification.deployment.id,toolingHash:final.verification.deployment.toolingHash,packageVersion:'6.5.42-backup-stream-20261130-r4',packageSha256:'e47b3f1bcf6a2a4aae6482971a04fa467a34eac446adde7c5d737a595ddddbbd',pause:{observedStateTransitionSeconds:pause,throughHttpsPostcheckUpperBoundSeconds:checked,samplingSeconds:0.5,start:first.at,active:up.at},backup:{file:backup.backup,bytes:backup.bytes,sha256:backup.sha256,metadataMatched:true,memoryPeakBytes:b.memoryPeakObserved,memoryMaxBytes:Number(b.memoryMax),noOOM:true},restore:{complete:true,tables:Object.keys(all).length,rows:Object.values(all).reduce((a,b)=>a+b,0),checks:all['public.checks'],restores:2,allRows:true,rowLimit:null,sampling:false,scope:'Two complete restores of the SAME real encrypted backup',productionComparedWhileChanging:false,temporaryClusterRemoved:true,noPlaintextDumpWritten:true,timingsSeconds:restore.timingsSeconds,postgresMajor:16},rollback:{previousRelease:pre.deployment.id,previousToolingPreserved:true,automaticRollbackTestedInLab:true,rollbackTriggeredInProduction:false,nativeReceiptLifetimeHours:24},finalHealth:final.verification.health,guardOk:final.guard.ok,metricsStopped:final.metricsStopped,fullBackendCasUpdateApplied:false};
result.auxiliaryObservationErrors=auxiliaryErrors;
result.restore.completedAt=restore.at;
result.scheduledBackupNextDay={...overnight.backupFiles[0],restoredByThisTrial:false};
result.subsequentRestart={date:'2026-12-01',cause:'unattended-upgrades/needrestart restarted PostgreSQL twice during libicu74/libsasl2 package updates; monitor dependency recovery observed',performedByThisIntervention:false,backendRecovered:true,evidence:['CONTINUITY.json','PACKAGE-RESTART.json','DEPENDENCIES.json']};
result.observerFinalState=final.observerStateBeforeCleanup;
result.temporaryPostgresResources=restore.effectiveResources;
fs.writeFileSync(path.join(root,'RESULTADO.json'),JSON.stringify(result,null,2)+'\n');
fs.writeFileSync(path.join(root,'TABLAS-RESTAURADAS.csv'),'tabla,filas,sha256\n'+Object.entries(all).sort(([a],[b])=>a.localeCompare(b)).map(([n,c])=>[n,c,restore.tableFingerprints[n].sha256].join(',')).join('\n')+'\n');
const report=`# Actualización protegida del respaldo — producción

## Resultado

**Intervención completada y restauración real satisfactoria.** Se instaló exclusivamente la corrección de streaming del respaldo mediante el actualizador protegido ensayado. No se aplicó el actualizador CAS del backend ni se ejecutaron migraciones. El monitor volvió a operar con sus intervalos originales, HTTPS, PostgreSQL y guardián conformes.

Restauración finalizada: **${tz(restore.at)}, Paraguay**. Comprobación final tras retomar la sesión: **${tz(final.at)}, Paraguay**.

## Cambios aplicados en Ubuntu

1. Autenticación directa SSH/sudo autorizada, host SSH verificado. Las contraseñas se mantuvieron en memoria del helper y no se escribieron en scripts, argumentos de procesos o informes.
2. Precheck fresco: Fase 1.1, esquema 020, integridad, guardián y respaldo anterior del 28/11 presentes. Paquete r4 transferido, hash completo verificado y copia root 0600 conservada en staging root 0700. Recibo nativo auténtico, vigente, vinculado al instalador/manifiesto.
3. Se ejecutó la CLI exacta \`backup-update.cjs apply --confirm=BACKUP_STREAM_ONE_FILE_ONLY\`, con su manifest pin y recibo nativo. El flujo validado detuvo monitor y programador mediante el cierre del proceso y coordinó la parada de guardián y timers propios. Publicó el nuevo manifiesto, renovó la atestación mediante la autorización persistente existente y recuperó servicio y timers.
4. Única diferencia de tooling: \`linux/production-6518/profile/bounded-backup.cjs\`, agregando \`-stream\` a OpenSSL CMS. AES-256, destinatario, roles, límites, protección de secretos, permisos y guardián conservados. No se copió un archivo suelto sobre el árbol protegido.
5. El lock se examinó antes y se custodió **después de atestar el tooling**, siguiendo el orden del procedimiento probado. Se comprobó backup inactivo/fallido, PID 0, sin hijos activos de esa unidad, archivo regular root 0600 vacío y sin cambios concurrentes. Se renombró conservando inode; no se eliminó.
6. El \`prepare\` probado generó el nuevo CMS mediante el servicio original corregido. Esta operación no detuvo nuevamente el backend y no se ejecutó \`cas/code-update.cjs apply\`.
7. Se restauró dos veces el mismo CMS con \`cas/restore-proof.py --run\`; comparación integral por cursor, sin límite de filas ni muestreo. El clúster fue eliminado al concluir y no quedan procesos de restauración. El observador temporal de recursos se detuvo.

Lock conservado: \`${custody.to}\`; inode ${custody.inode}. Los locks y parciales previos adicionales no se borraron.

## Interrupción medida

- Inicio observado de la parada: **${tz(first.at)}**.
- Servicio nuevamente activo: **${tz(up.at)}**.
- Desde \`deactivating\` hasta \`active\`: **${pause} segundos**, con muestreo cada 0,5 segundos.
- Hasta completar la verificación HTTPS/programador posterior: como máximo **${checked} segundos** desde el primer estado de parada observado.
- CLI completa, incluyendo preflight anterior: ${apply.commandElapsedSeconds} segundos.

La ventana incluye el cierre ordenado del proceso anterior. Los timestamps exactos y estados systemd están en APPLY-RESULT.json y APPLY-TIMELINE.json. No se provocaron reinicios de PostgreSQL, Nginx o SSH.

## Versión y artefacto

- Backend funcional: \`${result.activeStage}\`, mismo código que antes.
- Nueva identidad de despliegue protegido: \`${result.activeRelease}\`.
- Release anterior conservado: \`${pre.deployment.id}\`.
- Tooling nuevo: \`${result.toolingHash}\`.
- Paquete: \`6.5.42-backup-stream-20261130-r4\`.
- SHA-256 ZIP: \`${result.packageSha256}\`.
- El esquema continúa en 020. Verificación posterior: exactamente una diferencia del tooling, código del backend idéntico, ajustes y protecciones conservados.

## Respaldo real actualizado

Archivo protegido en Ubuntu:

\`\`\`text
${backup.backup}
\`\`\`

Tamaño: **${backup.bytes} bytes (${MB(backup.bytes)} MiB)**. CMS AES-256 mediante streaming; metadata y SHA-256 verificados antes y después de ambas restauraciones.

SHA-256:

\`\`\`text
${backup.sha256}
\`\`\`

El respaldo se ejecutó de 17:10:59 a 17:12:00, horario de Paraguay, según systemd: aproximadamente 61 segundos. No se exportaron claves privadas ni credenciales al equipo Windows. Se utilizó en Ubuntu la clave de recuperación existente, protegida y sin mostrar su valor.

## Restauración aislada y contenido completo

Clúster PostgreSQL **16 independiente**, system identifier diferente del operativo, sin listeners TCP, red privada y socket privado. No se restauró en \`laplata_monitor_pilot\` ni en ninguna base del clúster operativo. No se inició un backend contra los datos restaurados ni se consultaron DVR desde el ensayo.

Se restauró íntegramente el mismo CMS en \`snapshot_reference\` y \`snapshot_restored\`: **${Object.keys(all).length} tablas, ${Object.values(all).reduce((a,b)=>a+b,0)} filas**, incluidas **${all['public.checks']} comprobaciones históricas**, 64 dispositivos, 304 canales y 63 registros de credenciales cifradas. Todos los contenidos coincidieron por SHA-256, fila a fila mediante cursores de 256 filas y bloques de 64 KiB; también columnas, restricciones, índices, funciones, secuencias y objetos grandes.

No se comparó el historial contra producción mientras cambiaba. La referencia corresponde exclusivamente al **mismo respaldo consistente**, restaurado dos veces. Las credenciales se conservaron como ciphertext; no se descifraron para probar su uso en DVR. No se escribió un dump sin cifrar a disco; las bases temporales restauradas tuvieron datos materializados dentro del clúster privado hasta su limpieza.

Tiempos de restauración más comparación: ${restore.timingsSeconds.snapshot_reference} s y ${restore.timingsSeconds.snapshot_restored} s. Clúster temporal retirado: true. Procesos temporales restantes: 0.

| Tabla | Filas | Resultado |
|---|---:|---|
${tableRows}

## RAM, CPU e I/O

MemAvailable previo a restaurar: ${(backup.memoryAvailableBeforeRestore/1024**3).toFixed(2)} GiB; disco libre ${(backup.freeBytesBeforeRestore/1024**3).toFixed(2)} GiB. Presupuestos adicionales de mantenimiento comprobados antes de iniciar; no se ampliaron los límites del backend o del respaldo.

| Unidad | Pico observado | Límite | OOM / OOM kill |
|---|---:|---:|---:|
${peakRows}

El respaldo conservó CPUQuota=15%, MemoryHigh=128 MiB y MemoryMax=192 MiB. La restauración usó decodificadores de 1 GiB, clúster de 384 MiB, clientes de comparación de 96 MiB y orquestador de 512 MiB, con CPU limitada. PostgreSQL temporal mantuvo I/O de lectura 10 MB/s y escritura 5 MB/s sobre el dispositivo aprobado por el perfil del host. Recursos efectivos y memory.events están en RESTORE-VERIFIED.json / RESOURCE-METRICS.json.

Detalle sin redondear del clúster temporal: memory.max=402653184 y memory.peak=402657280 bytes, una diferencia observada de **4096 bytes** sobre el valor configurado. memory.events registró 34799 eventos max, **oom=0 y oom_kill=0**. No se ocultó esta diferencia de contabilidad ni se aumentó el límite; el respaldo sí permaneció claramente por debajo de su MemoryMax de 192 MiB. Los demás picos y sus límites se conservan en la evidencia completa.

Estos resultados prueban el volumen real de este respaldo (${MB(backup.bytes)} MiB), no respaldos de 8 GiB. El límite ensayado de 192 MiB de ciphertext para este presupuesto de descifrado se conserva; archivos mayores deben bloquearse sin truncamiento.

## Estado final y conservación

- HTTPS: ready=true, tlsVerified=true. Programador activo y control global habilitado.
- Backend, PostgreSQL, Nginx, red propia y timers de guardián/respaldo activos. Guardián ok=true, sin fallas críticas.
- ${pre.data.devices.filter(d=>d.type==='dvr').length} DVR registrados; 60 a 15 minutos y sucursales 07, 17 y 35 a 5 minutos. DVR 01 y 03 permanecen a 15 minutos. Todos los ajustes de monitoreo, grabaciones y relojes coinciden con los anteriores a la intervención.
- Los trabajos automáticos posteriores al arranque se comprobaron mediante métricas SQL existentes; no se ejecutaron diagnósticos manuales. Sus cantidades se conservan en FINAL-VERIFIED.json.
- Historial e incidencias reales no se alteraron manualmente. Las nuevas lecturas y entradas de auditoría generadas por el funcionamiento normal no se confunden con pérdida de datos.
- Windows r5, sus accesos directos, autorizaciones DPAPI y los DVR no se modificaron.

## Continuidad hasta el 01/12 y respaldo programado

El timer existente generó automáticamente otra copia el 01/12, de **02:33:36 a 02:34:39 Paraguay**, con Result=success. Archivo: ${overnight.backupFiles[0].name}; tamaño ${overnight.backupFiles[0].bytes} bytes; SHA-256 ${overnight.backupFiles[0].sha256}, recalculado y coincidente con su metadata. **Esta copia nocturna no es la restaurada en el ensayo**: las dos restauraciones integrales acreditadas corresponden al CMS del 30/11 identificado arriba. Tampoco se midió el pico de RAM de esa ejecución nocturna con el observador anterior, que ya había terminado.

Durante el cierre se investigó el nuevo PID del backend. Los registros de unattended-upgrades-dpkg confirman dos órdenes **systemctl restart postgresql@16-main.service** durante las actualizaciones de libicu74 y libsasl2, alrededor de **06:32:42 y 06:33:04** del 01/12. El journal registra las dos paradas y recuperaciones de PostgreSQL y del monitor; el backend requiere PostgreSQL y quedó nuevamente activo a **06:33:21**, NRestarts=0. No fue un reinicio del servidor: su uptime superaba 21 días y Nginx conserva el proceso iniciado el 21/11. Esos reinicios externos de mantenimiento no los ejecutó esta intervención; se distinguen de su pausa autorizada de ${pause} segundos. Evidencias: CONTINUITY.json, PACKAGE-RESTART.json, DEPENDENCIES.json y OVERNIGHT.json. No se modificó la política de actualizaciones automáticas del sistema.

El observador temporal alcanzó su RuntimeMaxSec=14400 el 30/11 a **21:10:37**, después de completarse la restauración. Por eso quedó con Result=timeout/ActiveState=failed, **sin OOM y sin procesos activos**. Se conserva ese estado histórico; no se borró el fallo con reset-failed. El cierre confirmó PID=0 y que no quedan procesos del clúster de prueba. Este timeout del observador acotado no es un timeout del respaldo ni de la restauración.

## Pruebas y observaciones auxiliares

Se reutilizaron las 75 pruebas aprobadas del paquete exacto ensayado (17 de respaldo/procedencia, 50 de integración y 8 de conservación del snapshot), sin ejecutar pruebas mutantes de la suite sobre producción. Las validaciones nuevas fueron la CLI protegida real, recuperación del monitor, respaldo CMS real, dos restauraciones completas, comparación exhaustiva, controles de memoria/OOM y postchecks de alcance/configuración.

Consultas auxiliares de progreso fallidas: ${auxiliaryErrors.length}. ${auxiliaryErrors.length?'Una consulta de metadata al clúster temporal venció a los 15 segundos; se conservó el error y no se amplió su límite. Esa lectura auxiliar no acreditaba integridad. Las restauraciones y comparaciones obligatorias completaron después con éxito, según su recibo separado.':'No se registraron fallos de consultas auxiliares.'} Los errores auxiliares no se contabilizan como pruebas aprobadas ni se eliminan de la evidencia.

## Reversión y alcance pendiente

Se conservan el release anterior y el estado original en \`/var/lib/la-plata-it-monitor-pilot/backup-stream-update-20261130/\`, incluido \`bounded-backup.original.cjs\` y BEFORE.json. La reversión automática fue demostrada en laboratorio con el guardián activo; no fue necesario activarla en producción.

Si una comprobación crítica futura exige retirar el hotfix, usar únicamente la CLI protegida de rollback con el manifiesto y recibo nativo correspondiente y vigente, verificando que no haya cambios concurrentes. No editar hashes o archivos instalados a mano. El rollback recuperaría también la limitación de memoria conocida del cifrado antiguo, por lo que debe documentarse ese efecto. No se restaura una base antigua sobre la activa para revertir código.

[Procedimiento probado y comandos](../backup-stream-validation-20261130/PROCEDIMIENTO.md). La actualización CAS del backend y cualquier piloto siguen fuera de esta intervención y pendientes de autorización. **El respaldo corregido sí quedó aplicado y su restauración real completa quedó validada.**
`;
fs.writeFileSync(path.join(root,'INFORME.md'),report.replaceAll('\\`','`'));
const files=fs.readdirSync(root).filter(n=>n!=='SHA256SUMS.txt'&&fs.statSync(path.join(root,n)).isFile()).sort();
fs.writeFileSync(path.join(root,'SHA256SUMS.txt'),files.map(n=>crypto.createHash('sha256').update(fs.readFileSync(path.join(root,n))).digest('hex')+'  '+n).join('\n')+'\n');
console.log(JSON.stringify({completed:true,release:result.activeRelease,backup:backup.backup,sha256:backup.sha256,pauseSeconds:pause,backupMemoryMiB:MB(b.memoryPeakObserved),restoredTables:Object.keys(all).length,restoredChecks:all['public.checks'],report:path.join(root,'INFORME.md')}));

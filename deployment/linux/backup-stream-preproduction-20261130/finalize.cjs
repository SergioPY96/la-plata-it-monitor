// Local report only: validates the transport receipt and existing lab evidence.
const fs=require('node:fs'),path=require('node:path'),crypto=require('node:crypto'),zlib=require('node:zlib'),assert=require('node:assert/strict');
const out=__dirname,previous=path.resolve(out,'../pilot-operational-20261130'),lab=path.resolve(out,'../backup-stream-validation-20261130');
const read=f=>JSON.parse(fs.readFileSync(f,'utf8').replace(/^\uFEFF/,''));
const write=(f,v)=>fs.writeFileSync(path.join(out,f),JSON.stringify(v,null,2)+'\n');
const raw=read(path.join(previous,'LIVE-PRECHECK-02.json'));assert.equal(raw.status,0);
const bytes=Buffer.from(raw.stdout.split(/\r?\n/).filter(l=>l.startsWith('PILOT_DATA=')).map(l=>l.slice(11)).join(''),'base64');
const hash=crypto.createHash('sha256').update(bytes).digest('hex');
assert.equal(hash,raw.stdout.match(/^PILOT_SHA256=([a-f0-9]{64})/m)[1]);
const pre=JSON.parse(zlib.gunzipSync(bytes));assert.deepEqual(pre,read(path.join(out,'PRECHECK.json')));
write('TRANSPORT-VERIFIED.json',{verified:true,gzipSha256:hash,sshExit:0,productionModified:false});
for(const [src,dest] of [['LIVE-RESOURCES-01.json','RESOURCES.json'],['LIVE-HEALTH-01.json','HEALTH.json']]){
 const r=read(path.join(previous,src));assert.equal(r.status,0);write(dest,JSON.parse(r.stdout));
}
const res=read(path.join(out,'RESOURCES.json')),health=read(path.join(out,'HEALTH.json')),pkg=read(path.join(out,'PACKAGE-VERIFIED.json'));
assert.equal(pre.integrity,true);assert.equal(pre.deployment.stage,'6.5.42-monitoring-phase1.1');
assert.equal(pre.data.migrations.length,20);assert.equal(health.health.result.ready,true);assert.equal(health.health.result.tlsVerified,true);
assert.equal(health.health.result.scheduler_status,'active');assert.equal(health.guard.ok,true);assert.equal(health.certificateVerify.status,0);
assert.equal(res.sourceHash,'db87190b414f651547ec9e51bc9a6b0a65803ae83855c98593d29d7050a4fab9');
const dvrs=pre.data.devices.filter(d=>d.type==='dvr'),intervals={};for(const d of dvrs)intervals[d.interval]=(intervals[d.interval]||0)+1;
assert.equal(dvrs.length,63);assert.equal(dvrs.filter(d=>d.enabled&&d.branch_enabled&&d.lifecycle==='active').length,63);
assert.equal(Object.values(intervals).reduce((a,b)=>a+b,0),dvrs.length);
assert.equal(pkg.verified,true);assert.equal(pkg.installedBaselineMatches,true);
const memory=Object.fromEntries(res.memory.trim().split('\n').map(l=>[l.split(':')[0],Number(l.match(/\d+/)[0])*1024]));
const counts=pre.data.counts,gb=n=>(n/1024**3).toFixed(2),mb=n=>(n/1024**2).toFixed(1);
const time=new Intl.DateTimeFormat('es-PY',{timeZone:'America/Asuncion',dateStyle:'short',timeStyle:'medium'}).format(new Date(health.at));
const result={at:new Date().toISOString(),observationTimeParaguay:time,status:'blocked_before_fresh_backup_no_production_installation',
 productionReadOnly:true,productionModified:false,backendRestarted:false,windowsModified:false,dvrRequests:0,
 checks:{ssh:true,installedIntegrity:true,installedSchema020:true,packageIntegrity:true,allMigrationChecksums:true,https:true,guardian:true,scheduler:true},
 installedRelease:pre.deployment.id,installedStage:pre.deployment.stage,toolingHash:pre.deployment.toolingHash,
 devices:{dvrRegistered:dvrs.length,dvrEnabled:63,channels:counts.channels,totalDevices:counts.devices,intervalSeconds:intervals},
 resources:{memoryTotalBytes:memory.MemTotal,memoryAvailableBytes:memory.MemAvailable,cpuCount:res.cpuCount,cpuBusyThreeSecondSample:health.cpuBusyPercentThreeSecondSample,load:res.load.trim(),diskFreeBytes:pre.guard.snapshot.freeBytes},
 package:pkg,existingBackup:pre.backup,latestBackupIsFresh:false,freshBackupCreated:false,freshRealBackupRestored:false,
 labEvidence:{path:'../backup-stream-validation-20261130/INFORME.md',tests:75,backupMemoryPeakBytes:134406144,syntheticFixtureChecks:1400000,restores:2,productionSnapshot:false},
 blocker:{step:4,code:'installed_backup_not_streaming_requires_protected_tooling_succession',
   evidence:{sourceSha256:res.sourceHash,installedBackupResult:'oom-kill',backupMemoryPeakBytes:201035776,backupMemoryMaxBytes:201326592,staleLockPresent:true,noBackupProcesses:health.backupProcesses.length===0},
   reason:'The tested tooling succession stops and starts the backend; this preinstallation stage requires uninterrupted monitoring. No standalone replacement or security bypass was executed.'},
 installationReady:false,rollbackPreparedInLab:true,requiredNextStep:'Authorize only the tested one-file tooling succession and its brief controlled backend pause, then generate the fresh encrypted backup and complete the isolated restore before installing the backend.'};
write('RESULTADO.json',result);
const report=`# Validación previa a producción — 30/11/2026

## Dictamen

**Validación parcial: no está autorizada técnicamente la instalación completa.** Se accedió directamente por SSH y sudo como root a partir de la autenticación autorizada. La inspección de producción fue exclusivamente de lectura. El paquete coincide con la base instalada y los controles están conformes, pero no se generó ni restauró un respaldo actualizado. El bloqueo está en el paso 4: el tooling instalado conserva el cifrado CMS anterior que ya terminó por OOM.

No se detuvo ni reinició el monitor, no se aplicó el hotfix, no se cambiaron unidades, permisos, locks, timers o manifiestos, y no se copiaron secretos. No se modificaron PostgreSQL, Windows, DVR, intervalos ni incidencias. Las credenciales SSH no están en los archivos de evidencia.

## Evidencia actual de Ubuntu

Lectura final: **${time}, Paraguay**. SSH y sudo funcionaron con el helper de autenticación vigente. El helper antiguo rechazó un primer intento; no se realizaron intentos repetidos contra DVR. El transporte del precheck se verificó mediante SHA-256 del gzip recibido.

| Comprobación | Resultado observado |
|---|---|
| Ubuntu / Node / PostgreSQL | Ubuntu 24.04; Node ${pre.versions.node}; ${pre.data.postgres} |
| Kernel | ${pre.versions.kernel} |
| CPU | ${res.cpuCount} vCPU; carga ${res.load.trim().split(' ').slice(0,3).join(' / ')}; uso ${health.cpuBusyPercentThreeSecondSample}% en muestra puntual de 3 segundos |
| RAM total / disponible | ${gb(memory.MemTotal)} / ${gb(memory.MemAvailable)} GiB |
| Disco disponible | ${gb(pre.guard.snapshot.freeBytes)} GiB (${pre.guard.snapshot.freeBytes} bytes) |
| PostgreSQL / Nginx | Activos; ${pre.data.connections} conexiones a la base al consultar |
| Backend | Activo; PID 2350118; NRestarts=0; inicio observado 27/11/2026 06:25:18 -03 |
| RAM backend | ${mb(65597440)} MiB actuales; ${mb(92172288)} MiB de pico; límite 512 MiB |
| HTTPS | ready=true; tlsVerified=true; cadena e IP verificadas con CA; sin excepciones TLS |
| Certificado | SAN IP 10.0.111.140 y 127.0.0.1; vence 02/02/2027 19:39:26 UTC |
| Guardián | ok=true, sin razones de bloqueo; timer activo |
| Programador / monitoreo | scheduler_status=active; control global habilitado |
| Respaldo programado | Timer activo; próxima ejecución 01/12/2026 02:30:34 -03; último servicio failed/oom-kill |

Las cifras de CPU y conexiones son muestras puntuales; no constituyen una medición de capacidad de 24 horas. La RAM disponible permite considerar el presupuesto del ensayo (respaldo 192 MiB; decodificador 1 GiB; PostgreSQL temporal 384 MiB; cliente 96 MiB), pero debe volver a comprobarse antes de ejecutarlo. No se han reservado estos recursos ni confirmado límites de un proceso real nuevo en producción.

## Versión, esquema e inventario

- Release instalado: \`${pre.deployment.id}\`.
- Etapa instalada: \`${pre.deployment.stage}\`.
- Tooling instalado: \`${pre.deployment.toolingHash}\`.
- Integridad instalada verificada; 20 migraciones, incluidos nombres y checksums coincidentes con el paquete. No se requieren migraciones nuevas.
- **63 DVR registrados y habilitados, 304 canales**, más una computadora: 64 dispositivos.
- Intervalos reales observados: **${intervals[900]||0} DVR a 900 segundos / 15 minutos y ${intervals[300]||0} a 300 segundos / 5 minutos**. Las excepciones actuales son ${dvrs.filter(d=>d.interval!==900).map(d=>'sucursal '+d.branch+' (ID '+d.id+', '+d.interval+' s)').join(', ')}. No se modificó ninguno. Los DVR 01 y 03 siguen a 900 segundos. Relojes configurados y grabaciones sin cambios. Esto no afirma que los 63 DVR estén comunicando o normales: no se ejecutaron diagnósticos nuevos para medir su disponibilidad.
- Recuentos de la lectura consistente: ${counts.checks} comprobaciones, ${counts.incidents} incidencias y ${counts.credentials} registros de credenciales. No se mostraron contenidos de credenciales.

## Paquete exacto

Versión: \`${pkg.version}\`.

Archivo: \`artifacts/la-plata-linux-backup-stream-20261130-r4.zip\`.

SHA-256 completo:

\`\`\`text
${pkg.archiveSha256}
\`\`\`

Verificación local nueva: **${pkg.filesVerified} archivos**, todas las entradas listadas, sin rutas inseguras ni enlaces simbólicos; hashes de cada archivo y manifiestos exterior/CAS conformes. Release y tooling de origen coinciden con producción. Recibo nativo vinculado al instalador y manifiesto, vigente por menos de 24 horas al verificar. Su vigencia debe revisarse de nuevo antes de instalar.

## Bloqueo del respaldo actualizado

1. El archivo instalado \`bounded-backup.cjs\` tiene SHA-256 \`${res.sourceHash}\`: es la versión **sin -stream**. La corrección todavía no está instalada.
2. El servicio de respaldo existente conserva MemoryMax=201326592 bytes (192 MiB), y su última ejecución terminó \`Result=oom-kill\`, con MemoryPeak=201035776 bytes. No se provocó un OOM nuevo.
3. Existe \`/run/la-plata-it-monitor-pilot/backup.lock\`, regular root:root, modo 0600, vacío. No se detectaron procesos pg_dump/pg_restore/OpenSSL. El lock y los parciales se conservaron intactos; no se tomó posesión ni se eliminó nada.
4. El [procedimiento probado](../backup-stream-validation-20261130/PROCEDIMIENTO.md), sección «Sucesión protegida del tooling», indica que la sustitución estática de ese único archivo **hace una pausa controlada del backend** para publicar el manifiesto y renovar la autorización. No permite copiar el archivo suelto o alterar hashes instalados.
5. Esta etapa pide un respaldo sin interrumpir el monitoreo y confirmar requisitos antes de autorizar la instalación. Por eso no se ejecutó \`backup-update.cjs apply\`, ni se lanzó un cifrador alternativo sin el procedimiento atestado. Tampoco se repitió el servicio anterior que ya falló por OOM.

Último respaldo completo encontrado, **anterior a esta etapa**:

- \`${pre.backup.name}\` (28/11/2026).
- ${pre.backup.bytes} bytes; SHA-256 \`${pre.backup.sha256}\`.
- Hash recalculado por streaming y coincidente con su metadata.
- No se ha acreditado en esta etapa su descifrado o restauración. No se presenta este archivo antiguo como respaldo actualizado.

## Laboratorio frente a producción

| Validación | Laboratorio anterior | Producción de esta etapa |
|---|---|---|
| Pruebas automatizadas | 75 aprobadas, sin fallos/omisiones | Reutilizadas; no se ejecutaron suites sobre producción |
| Streaming CMS | Validado, pico 128,2 MiB bajo límite 192 MiB | No instalado; no se ejecutó respaldo nuevo |
| Restauración completa | Dos restauraciones, 33 tablas, 1.400.000 checks ficticios | Restauración del respaldo real actualizado pendiente |
| Todas las filas y tablas | Comparación completa del mismo snapshot, sin muestreo | Pendiente del nuevo respaldo |
| Guardián y rollback | Fallo controlado, reversión automática, reinicio y cold boot aprobados | Solo se comprobó el guardián actual; no se provocaron fallos |
| Integridad ZIP y esquema | Validada | Revalidación local completa y comparación con el baseline real aprobadas |

Las pruebas del laboratorio no sustituyen la restauración de una copia actual de producción. No se afirma que datos de 1.400.000 checks ficticios sean un respaldo real.

## Siguiente paso y reversión preparada

Hace falta autorizar **exclusivamente** la sucesión protegida del tooling de respaldo y la breve pausa de backend que requiere. La actualización del backend CAS y el piloto seguirían pendientes. Antes de esa intervención: comprobar nuevamente recursos, recibo nativo, estado del lock y ausencia de cambios concurrentes; conservar los releases y respaldos existentes.

El actualizador preserva el archivo anterior y revierte automáticamente ante una validación fallida, con guardián activo, como se probó en el laboratorio. No se restaura una base antigua sobre la activa para revertir código. El procedimiento manual y sus condiciones están en [PROCEDIMIENTO.md](../backup-stream-validation-20261130/PROCEDIMIENTO.md).

Una vez instalada y atestada la corrección: custodiar el lock residual según ese procedimiento, crear el CMS actualizado bajo el límite de 192 MiB de RAM, medir memory.peak/memory.events y verificar su SHA-256. Después restaurar dos veces el mismo CMS en el cluster temporal independiente, sin TCP ni acceso a la base operativa, y comparar todas las tablas/filas, esquema, secuencias y objetos grandes. Si el cifrado supera 192 MiB, detenerse por el límite de descifrado ensayado, sin truncar. Solo después podrá emitirse el dictamen favorable para instalar el backend.

**Estado final:** monitor, HTTPS, PostgreSQL, guardián e intervalos conservados. Paquete íntegro y compatible con el baseline. Respaldo actualizado y restauración real pendientes por el bloqueo indicado; instalación completa no aprobada todavía.
`;
fs.writeFileSync(path.join(out,'INFORME.md'),report);
const sums=fs.readdirSync(out).filter(n=>n!=='SHA256SUMS.txt'&&fs.statSync(path.join(out,n)).isFile()).sort().map(n=>crypto.createHash('sha256').update(fs.readFileSync(path.join(out,n))).digest('hex')+'  '+n).join('\n')+'\n';fs.writeFileSync(path.join(out,'SHA256SUMS.txt'),sums);
console.log(JSON.stringify({status:result.status,packageVerified:pkg.verified,files:pkg.filesVerified,dvr:dvrs.length,intervals,readyToInstall:false,productionModified:false,report:path.join(out,'INFORME.md')}));

const fs=require('fs'),path=require('path'),crypto=require('crypto'),assert=require('assert/strict');
const p=__dirname,root=path.resolve(p,'../../..'),read=f=>JSON.parse(fs.readFileSync(p+'/'+f)),hash=f=>crypto.createHash('sha256').update(fs.readFileSync(f)).digest('hex');
const status=read('STATUS.json');assert.equal(status.completed,true);assert.equal(status.failure,null);assert.match(status.unit,/Result=success/);assert.match(status.unit,/ActiveState=inactive/);
const complete=read('main-COMPLETE.json'),proof=read('main-NATIVE-VERIFIED.json'),cas=read('cas-NATIVE-VERIFIED.json'),restore=read('cas-RESTORE-VERIFIED.json'),match=read('main-SOURCE-RESTORE-MATCH.json'),backup=read('main-BACKUP-RESULT.json'),pkg=read('PACKAGE.json'),resources=read('main-RESOURCE-VERIFIED.json');
assert.equal(complete.passed,true);assert.equal(proof.passed,true);assert.equal(cas.passed,true);assert.equal(restore.dataVerified,true);assert.equal(resources.noOOM,true);assert.equal(match.sourceEqualsRestored,true);assert.equal(match.sampling,false);assert.equal(match.rowLimit,null);assert.ok(match.checks>=1400000);assert.equal(proof.packageManifestSha256,pkg.manifestSha256);assert.equal(proof.casManifestSha256,pkg.casManifestSha256);assert.equal(restore.packageManifestSha256,pkg.casManifestSha256);assert.equal(restore.backupSha256,backup.backup.sha256);assert.equal(hash(pkg.archive),pkg.sha256);assert.deepEqual(read('main-SOURCE-BEFORE.json'),read('main-SOURCE-AFTER.json'));
const expectedOld='5df5d86c2123e122c4631632aa2bb3799ec6ee7bc4af15f7c2223eb355a8b644',r5='619776f532b009a4359c467cd35e4337cd430ceb19f084e2033785f3c8dcf3fc';
assert.equal(hash(root+'/artifacts/la-plata-linux-pilot-cas-20261128-r1-final.zip'),expectedOld);assert.equal(hash(root+'/artifacts/LaPlataITMonitor-visual-20261127-r5.exe'),r5);
const parseTests=f=>{const s=fs.readFileSync(p+'/'+f,'utf8'),value=k=>Number(s.match(new RegExp('^# '+k+' (\\d+)$','m'))?.[1]);return {tests:value('tests'),passed:value('pass'),failed:value('fail'),skipped:value('skipped')};};
const tests={backup:parseTests('main-BACKUP-TESTS.log'),integration:parseTests('cas-FUNCTIONAL.log')};for(const r of Object.values(tests)){assert.ok(r.passed>0);assert.equal(r.failed,0);assert.equal(r.skipped,0);}
const units=resources.resources;for(const r of Object.values(units)){assert.equal(r.oomKillObserved,0);assert.equal(r.oomObserved,0);}
assert.equal(proof.checks.toolingManualRollback,true);assert.equal(proof.checks.toolingCliInstall,true);assert.equal(read('main-CLI-ROLLBACK.json').result.rolledBack,true);assert.equal(read('main-CLI-INSTALL.json').result.applied,true);
const boot=read('main-POST-BOOT.json');assert.equal(boot.coldBootPassed,true);assert.deepEqual(read('main-SOURCE-POSTBOOT.json'),read('main-SOURCE-BEFORE.json'));assert.deepEqual(read('main-SOURCE-CLI-AFTER.json'),read('main-SOURCE-BEFORE.json'));
const auditScope=read('main-SOURCE-POSTBOOT-SCOPE.json');assert.equal(auditScope.allSnapshotRowsPreserved,true);assert.equal(auditScope.allCurrentRowsAlsoHashed,true);assert.equal(auditScope.sampling,false);assert.equal(auditScope.appendedAudit.only_lifecycle,true);assert.match(fs.readFileSync(p+'/REFERENCE-TESTS.log','utf8'),/Ran 8 tests[\s\S]*OK/);
const cap=read('main-CMS-CAP-VERIFIED.json');assert.equal(cap.decoding.decryptedContentMatches,true);assert.equal(cap.decoding.plaintextDumpWritten,false);assert.ok(cap.encoding.bytes<=192*1024**2&&cap.encoding.bytes>191.9*1024**2);for(const r of [cap.encrypted,cap.decrypted]){assert.equal(r.Result,'success');assert.equal(r.ExecMainStatus,'0');assert.ok(Number(r.MemoryPeak)>0&&Number(r.MemoryPeak)<=Number(r.MemoryMax));}
const cleanup=JSON.parse(fs.readFileSync(p+'/final-lab-cleanup.sh.log','utf8'));assert.equal(cleanup.temporaryRestoreProcesses,0);assert.equal(cleanup.backup.Result,'success');assert.equal(read('LAB-SHUTDOWN-VERIFIED.json').qemuExitCode,0);
const backupPeak=Number(backup.unit.match(/^MemoryPeak=(\d+)/m)?.[1]);assert.ok(backupPeak>0&&backupPeak<=192*1024**2);
const decoders=Object.entries(units).filter(([n])=>n.includes('-decode-snapshot_'));assert.equal(decoders.length,2);const decoderPeak=Math.max(...decoders.map(([,r])=>r.memoryPeakObserved));
const result={status:'validated_in_isolated_lab_only',at:complete.at,version:pkg.version,package:pkg,tests,volume:proof.volume,backup:{...backup,peakMemoryBytes:backupPeak},restore:{tables:Object.keys(restore.allRestoredTableCounts).length,checks:restore.allRestoredTableCounts['public.checks'],allRowsVerified:true,rowLimit:null,sampling:false,reference:'two_restores_of_same_snapshot_and_unchanged_source_fixture',timingsSeconds:restore.timingsSeconds,decoderPeakMemoryObservedBytes:decoderPeak,decoderMemoryMaxBytes:1024**3,maximumValidatedCiphertextBytes:192*1024**2},guardedToolingAutomaticRollback:true,guardedBackendAutomaticRollback:true,guardedBackendRestart:true,httpsVerified:true,schedulerVerified:true,intervalsUnchanged:true,productionModified:false,windowsR5Modified:false,dvrRequests:0,pilotActivated:false,originalCasArchiveUnchanged:true,nativeReceiptValidForHours:24};
fs.writeFileSync(p+'/RESULTADO.json',JSON.stringify(result,null,2)+'\n');
const mib=n=>(n/1024**2).toFixed(1),rows=Object.entries(restore.allRestoredTableCounts).map(([name,n])=>'| `'+name+'` | '+n+' | SHA-256 completo coincidente |').join('\n');
const metricRows=Object.entries(units).filter(([n])=>n.includes('backup.service')||n.includes('-decode-snapshot_')||(!n.includes('-client-')&&!n.includes('-init')&&n.startsWith('laplata-019020-restore-'))||n==='laplata-backup-stream-full.service').map(([n,r])=>'| `'+n+'` | '+mib(r.memoryPeakObserved)+' MiB | '+mib(Number(r.memoryMax))+' MiB | '+r.oomKillObserved+' |').join('\n');
const report=`# Respaldo CMS por streaming — validación aislada del 30/11/2026

## Resultado

**Ensayo satisfactorio en Ubuntu/PostgreSQL 16 aislado. No se instaló en producción.** Se completaron el respaldo, dos restauraciones completas, comparación de todas las filas, actualización protegida, reinicio, rechazo del guardián y reversión automática. El ZIP r3 indicado abajo es exactamente el ensayado.

Producción, Windows r5, DVR, intervalos e incidencias permanecieron fuera de las operaciones de esta etapa. No se inició el piloto de 5 minutos ni una observación de 24 horas. No se utilizaron credenciales o datos reales de DVR; el invitado no tiene rutas externas y SSH está limitado a localhost con clave del laboratorio y host verificado.

## Corrección y controles conservados

El OOM anterior quedó identificado en el cifrado CMS sin flujo: OpenSSL acumulaba contenido dentro del cgroup de 192 MiB. La corrección operativa modifica **una sola invocación** de \`bounded-backup.cjs\`, agregando \`-stream\`. Se conservan AES-256, destinatario, identidad SQL, rol de respaldo, confirmación, attestation, lock, límites de capacidad, reserva de disco, plazo y permisos. La salida continúa siendo CMS; sus longitudes BER indefinidas son aceptadas por el lector OpenSSL utilizado, como demuestran ambas restauraciones.

El actualizador suma hashing incremental de archivos de 64 KiB, evitando cargar el CMS entero en Node. El decodificador se ejecuta en un cgroup separado, máximo 1 GiB, sin swap, CPU 25%, red privada y filesystem protegido. La restauración conserva el cluster independiente de 384 MiB y los clientes de comparación de 96 MiB; usa cursor de 256 filas, sin truncamiento, OFFSET o muestreo. No se aumentó el límite de RAM ni CPU del respaldo y no se editó el guardián o su política.

La sucesión de tooling valida la fuente antigua exacta, todo el manifiesto instalado, el esquema 020, el release y la única diferencia permitida. Publica un nuevo manifiesto y utiliza la autorización persistente existente para atestarlo. No se falsean hashes antiguos. La aplicación CLI exige un recibo nativo protegido, vigente y vinculado al manifiesto y al instalador; recibos inexistentes, falsos o con permisos inseguros fueron rechazados.

Tooling anterior: \`53cf061cd7e37e51dfdf618dbf79e7de54e5900aad26145187e8b63624f1fba0\`.

Tooling corregido: \`${pkg.toolingHash}\`.

## Volumen y comparación completa

Fixture: 65 sucursales, 63 DVR, 304 canales, 63 sobres AES-GCM ficticios válidos, ${match.checks} comprobaciones, 68 incidencias, 341 eventos históricos y una notificación. Tamaño físico de origen tras preparar la fixture: 2.475.441.175 bytes, incluyendo versiones de filas previas al vacuum. El volumen supera los 1,37 millones de comprobaciones observados en el precheck previo de producción; no pretende reproducir sus datos exactos ni su distribución de rendimiento.

El origen aislado conserva las agendas ficticias futuras y no consulta DVR. La referencia completa corresponde al estado estable posterior al mantenimiento estático: las 33 tablas se contrastan con ambas restauraciones del mismo CMS. Durante las paradas y arranques se agregan filas legítimas a monitoring_audit; no se confunden con cambios del inventario o pérdida de historial. Se conserva la huella completa de cada estado actual, se verifica byte a byte todo el prefijo histórico respaldado y se contabilizan y hashean separadamente TODAS las nuevas entradas, admitiendo solo runtime_stop/runtime_restart/runtime_restore sin configuraciones de dispositivos. No se excluye la tabla ni se muestrean filas. No se comparó contra producción mientras cambiaba. También se verificaron secuencias, índices, restricciones, funciones, columnas y objetos grandes entre las dos restauraciones.

| Tabla | Filas restauradas | Verificación |
|---|---:|---|
${rows}

Las credenciales permanecieron cifradas y coinciden byte a byte. Adicionalmente, \`CREDENTIAL-READONLY.log\` acredita que los 63 sobres ficticios se descifran con su clave de laboratorio y vínculo de destino correctos, usando una transacción de solo lectura, sin mostrar valores ni contactar DVR. No se exportaron claves al proyecto. La preservación de claves externas sigue siendo un requisito separado de recuperación; esta prueba no acredita custodia de claves reales.

## Respaldo, recursos y duración

- CMS completo: **${backup.ciphertextBytes} bytes (${mib(backup.ciphertextBytes)} MiB)**.
- SHA-256 del CMS: \`${backup.backup.sha256}\`.
- Flujo prepare/respaldo: ${(backup.elapsedMs/1000).toFixed(3)} segundos; incluye preflight y espera del servicio.
- Pico RAM que informó systemd para el respaldo terminado: **${mib(backupPeak)} MiB**, frente al máximo inalterado de 192 MiB y MemoryHigh de 128 MiB. Resultado success, sin OOM.
- Tiempo CPU del respaldo: ${(Number(backup.unit.match(/^CPUUsageNSec=(\d+)/m)?.[1])/1e9).toFixed(3)} segundos.
- Restaurar/comparar referencia: ${restore.timingsSeconds.snapshot_reference} segundos; segunda restauración/comparación: ${restore.timingsSeconds.snapshot_restored} segundos.
- Máximo pico de RAM observado en los decodificadores: **${mib(decoderPeak)} MiB**, bajo límite de 1.024 MiB.

| Cgroup | Pico de kernel observado | Límite | OOM kills |
|---|---:|---:|---:|
${metricRows}

Los picos de decodificadores y auxiliares se recopilaron cada 0,5 segundos leyendo \`memory.peak\`; se informa el mayor pico observado mientras existió el cgroup, no una medición continua posterior a su eliminación. Se verificó cero eventos OOM en los grupos observados y éxito de cada pipeline. El pico final del respaldo proviene adicionalmente de systemd. El límite de 512 MiB de la orquestación es exclusivo del laboratorio y sus procesos de pruebas; no cambia los límites del backend, guardián o respaldo.

**Límite explícito:** esta restauración admite archivos CMS de hasta 192 MiB con el presupuesto ensayado de 1 GiB. Un respaldo mayor se rechaza antes de descifrar; no se recortan filas. El presupuesto de creación de respaldos de 8 GiB no equivale a validación de restauración de 8 GiB. Hay que vigilar crecimiento y ensayar otro presupuesto o formato por lotes antes de superar el rango. Las cifras de tiempo son del invitado emulado, con límites de I/O/CPU; no son una predicción de duración en producción.

## Actualización protegida y reversión

1. Manipulación controlada del módulo de respaldo: el guardián rechazó \`deployment_integrity_mismatch\`; se recuperó automáticamente el tooling anterior, se reatestó mediante el mecanismo existente y volvieron HTTPS y programador.
2. Instalación del hotfix correcto: se modificó solo el módulo declarado, con el nuevo hash de tooling y políticas/unidades intactas.
3. El productor real de respaldo del perfil protegido creó el CMS grande y el verificador completó ambas restauraciones íntegras.
4. El actualizador CAS validó esquema 020, recibo de restauración, integridad, protección de servicios ajenos y manifiesto del paquete. Instaló el backend, verificó HTTPS y reinicio, y ejecutó las regresiones funcionales con un segundo cluster aislado.
5. Una alteración controlada del backend hizo fallar el guardián. El actualizador volvió automáticamente al backend anterior, conservando esquema 020, datos, configuraciones, intervalos y el hotfix de respaldo atestado. HTTPS, programador y guardián quedaron conformes.

El ensayo transaccional que genera los recibos nativos utiliza la API interna del actualizador, como los ensayos anteriores; se comprobó por separado la validación del recibo y el rechazo del CLI sin él. No se presenta como una instalación de producción ejecutada mediante CLI. El estado final del laboratorio es el backend anterior recuperado con tooling corregido. El CLI del hotfix ofrece reversión automática durante una instalación fallida, no una desinstalación independiente posterior; el rollback del backend conserva el hotfix.

## Pruebas y evidencia

- Pruebas específicas de respaldo, CMS, presupuestos, plazos, hashing, empaquetado y recibos: **${tests.backup.passed} aprobadas, ${tests.backup.failed} fallidas, ${tests.backup.skipped} omitidas**.
- Regresiones funcionales/concurrencia/contrato r5/observador en PostgreSQL 16: **${tests.integration.passed} aprobadas, ${tests.integration.failed} fallidas, ${tests.integration.skipped} omitidas**.
- Rechazo real del guardián y dos reversiones automáticas: acreditados por recibos separados, además de las pruebas contadas.
- Datos y configuraciones: comparación completa de ${match.tables} tablas y ${match.checks} comprobaciones; todas las filas respaldadas preservadas. Las nuevas entradas de auditoría del mantenimiento se cuentan y verifican por separado.
- Las suites completas backend/cliente aprobadas previamente se reutilizaron; no se afirma haberlas ejecutado completas nuevamente. No hubo cambios del frontend ni una prueba visual nueva de Windows.

Dos interrupciones del arnés se conservaron y corrigieron sin relajar controles: el primer intento esperaba TAP cuando Node produjo otro reporter (las 16 pruebas habían aprobado); el segundo detectó un \`__pycache__\` creado por la importación del verificador dentro del staging protegido por un manifiesto de hashes. Se fijó TAP explícito y se deshabilitó la generación de bytecode del arnés. Solo se retiró ese archivo generado del laboratorio, se archivaron los intentos y se volvió a verificar todo el paquete. Las primeras revisiones del ZIP se conservaron; r3 es la ensayada.

Entorno: Ubuntu 24.04.5, Node 24.18.1, PostgreSQL 16.15, systemd 255, cgroups v2, 2 CPU, 3 GiB y disco ext4 aislado. Kernel 6.8 del laboratorio frente a 7.0 observado en producción: no se afirma identidad del kernel. Los límites, guardián y nftables del perfil están activos; no se debilitaron para el ensayo. No se ejecutaron consultas ISAPI.

## Paquete y siguiente decisión

Versión: **${pkg.version}**.

ZIP: \`${path.basename(pkg.archive)}\`.

SHA-256: \`${pkg.sha256}\`.

Manifiesto exterior: \`${pkg.manifestSha256}\`.

Manifiesto CAS: \`${pkg.casManifestSha256}\`.

El ZIP se generó reproduciblemente dos veces. No contiene certificados privados, contraseñas, DPAPI, dumps ni datos de la fixture. El ZIP CAS aprobado anterior y el ejecutable Windows r5 conservan sus SHA-256 originales. Ver \`PACKAGE.json\`, \`RESULTADO.json\`, \`PROCEDIMIENTO.md\` y \`SHA256SUMS.txt\`.

**Preparado para revisión y decisión de instalación, dentro del rango de volumen validado.** Antes de producción: autorización de la ventana del hotfix estático, preflight fresco, recibos nativos auténticos vigentes (24 horas), conservación de archivos originales, capacidad conjunta de memoria y una nueva restauración íntegra del respaldo real que produzca el servicio corregido. No reutilizar el CMS ficticio o su recibo de restauración para acreditar una base real. Los sondeos de 60 segundos, el piloto de 5 minutos y la instalación de producción siguen sin ejecutarse.
`;
fs.writeFileSync(p+'/INFORME.md',report.replaceAll('\\`','`'));
let rendered=fs.readFileSync(p+'/INFORME.md','utf8').replaceAll('ZIP r3 indicado','ZIP r4 indicado').replaceAll('r3 es la ensayada','r4 es la ensayada').replace('El CLI del hotfix ofrece reversión automática durante una instalación fallida, no una desinstalación independiente posterior; el rollback del backend conserva el hotfix.','También se ensayaron el rollback específico del tooling y su reinstalación mediante CLI con el recibo nativo auténtico. El rollback del backend conserva el hotfix; retirar el hotfix requiere su acción específica y una comprobación de ausencia de cambios concurrentes.');
rendered+='\n## Plazo de restauración, CLI y arranque en frío\n\nLa revisión r3 agotó realmente el plazo de 1.800 segundos durante los índices del historial; no hubo OOM y su cluster temporal se eliminó. Se conserva R3-RESTORE-FAILURE.json y R3-EVIDENCE/. La r4 mantiene el plazo de cifrado de 30 minutos y todos los límites de CPU/RAM/I/O; establece 60 minutos por restauración y 3 horas de vida máxima del cluster aislado. No se saltaron índices, restricciones ni filas.\n\nSe verificó adicionalmente la recuperación manual del tooling por CLI y su reinstalación autorizada por un recibo nativo válido (main-CLI-ROLLBACK.json y main-CLI-INSTALL.json). Después de ambas operaciones, todas las filas respaldadas seguían preservadas y las nuevas auditorías se contabilizaron aparte. Finalmente se apagó y arrancó en frío el invitado: boot ID diferente, inicio automático de PostgreSQL/backend, HTTPS, guardián y timers conformes, con todas las configuraciones y filas respaldadas preservadas (main-POST-BOOT.json y main-SOURCE-POSTBOOT.json).\n\nEl reinicio del ensayo previo encontró un postmaster.pid antiguo de otra prueba, sin proceso PostgreSQL correspondiente; se verificó su identidad y no se forzó su eliminación. El directorio temporal de la r3 de esta intervención sí había sido eliminado correctamente.\n\nLas ocho regresiones adicionales de referencia y preservación aprobaron sin fallos ni omisiones, incluidas modificación/borrado histórico, omisión de filas, cambio de credenciales y configuración inesperada. Total automatizado de esta etapa: 75 aprobadas (17+50+8). Las pruebas integrales de restauración, manipulación del guardián, CLI y arranque se acreditan adicionalmente con sus recibos.\n';
fs.writeFileSync(p+'/INFORME.md',rendered);
fs.appendFileSync(p+'/INFORME.md','\n## Validación del límite de admisión y presupuesto conjunto\n\nSe ensayó además un CMS sintético de '+cap.encoding.bytes+' bytes ('+mib(cap.encoding.bytes)+' MiB), cercano al límite de admisión192MiB. Cifrado y descifrado completos coinciden en longitud y SHA de contenido, sin dump plano. Pico de cifrado: '+mib(Number(cap.encrypted.MemoryPeak))+' MiB con máximo192MiB/MemoryHigh128MiB; descifrado: '+mib(Number(cap.decrypted.MemoryPeak))+' MiB con máximo1024MiB. Ambos terminaron con status0, sin OOM. El ensayo criptográfico adicional corrió con límites de CPU/I/O durante los índices de la segunda restauración; las duraciones no se interpretan como comparación de velocidad entre dos cargas idénticas.\n\nLos límites del slice permanente del monitor se mantuvieron. Las unidades temporales de restauración y pruebas se ejecutan separadas de ese slice; su consumo NO queda incluido en su límite de768MiB. Antes de producción debe autorizarse y comprobarse el presupuesto adicional de mantenimiento y la suma de memoria disponible, preservando los límites del backend, guardián y respaldo. No se ampliaron esos límites para permitir el arranque.\n\nLa referencia inicial del arnés se tomaba antes del mantenimiento estático; se conservaron sus54 filas de auditoría y se verificaron las nueve entradas legítimas posteriores, anteriores al inicio del backup. La referencia consistente de63 filas se contrastó íntegramente contra el respaldo. Los archivos SOURCE-*-FULL.json conservan las huellas de todas las filas actuales; SOURCE-*-SCOPE.json acredita el prefijo histórico intacto y todas las entradas nuevas. Esto corrige la referencia temporal, no el contenido del CMS ni los recibos del actualizador.\n');
fs.appendFileSync(p+'/INFORME.md','\n## Cierre del laboratorio\n\nDespués del arranque en frío se verificó nuevamente la validez de las63 credenciales ficticias en solo lectura. El respaldo quedó terminado con éxito y sin proceso activo; no quedaron procesos de clusters de restauración. Se apagó el invitado ordenadamente y QEMU terminó con código0. Se conservaron discos, versiones, CMS y evidencias. Ver COLD-BOOT-VERIFY.log, final-lab-cleanup.sh.log y LAB-SHUTDOWN-VERIFIED.json. Producción no se contactó ni modificó durante esta etapa. No se realizó push.\n');
result.coldBootPassed=true;result.toolingManualRollbackPassed=true;result.toolingCliInstallPassed=true;result.restore.deadlineSeconds=3600;result.restore.clusterLifetimeSeconds=10800;result.auditPreservation=auditScope;result.syntheticBoundaryProbe=cap;result.tests.referencePreservation={passed:8,failed:0,skipped:0};fs.writeFileSync(p+'/RESULTADO.json',JSON.stringify(result,null,2)+'\n');
const files=fs.readdirSync(p).filter(f=>fs.statSync(p+'/'+f).isFile()&&f!=='SHA256SUMS.txt').sort();fs.writeFileSync(p+'/SHA256SUMS.txt',files.map(f=>hash(p+'/'+f)+'  '+f).join('\n')+'\n');
console.log(JSON.stringify({status:result.status,version:pkg.version,sha256:pkg.sha256,tests,backupPeakMiB:mib(backupPeak),decoderPeakObservedMiB:mib(decoderPeak),rows:match.checks}));

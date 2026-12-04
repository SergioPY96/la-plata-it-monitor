const fs=require('fs'),path=require('path'),A=require('./package.cjs');
const info=require('./PACKAGE.json'),root=path.resolve(__dirname,'../../..');
const d=JSON.parse(fs.readFileSync(__dirname+'/PRODUCTION.json'));
const n=JSON.parse(fs.readFileSync(__dirname+'/NATIVE-VERIFIED.json'));
const need=(ok,why)=>{if(!ok)throw Error(why)};
need(d.deployment.stage==='6.5.42-monitoring-phase1.1'&&d.deployment.sourcePackageManifestSha256===info.manifestSha256,'actual_deployment_not_verified');
need(d.inventory.migrations===20&&d.inventory.unvalidated_constraints===0&&d.inventory.invalid_indexes===0,'schema_not_verified');
need(d.settingsPreserved&&d.guard.ok&&d.health.ready&&d.health.tlsVerified&&d.health.scheduler_status==='active','mandatory_health_failed');
need(d.restore.dataVerified&&d.restore.temporaryClusterRemoved&&d.restore.sourceFingerprint===d.restore.restoredFingerprint,'real_restore_not_verified');
need(n.passed&&n.packageManifestSha256===info.manifestSha256&&Object.values(n.checks).every(v=>v===true),'native_rehearsal_failed');
need(d.observation?.automated&&d.observation.firstSample?.metrics,'observation_not_verified');
A.verify(root+'/artifacts/'+info.archive.replace(/\.zip$/,''),info.manifestSha256);
need(A.hash(root+'/artifacts/'+info.archive)===info.sha256,'archive_changed');
need(A.hash(root+'/artifacts/LaPlataITMonitor-visual-20261124-r4.exe')==='22cfcbb4835f0dbd235bfd2eaf4f582984c7b0eb95e317f0644a3e19ea65e8d3','windows_r4_changed');
const py=t=>new Intl.DateTimeFormat('es-PY',{timeZone:'America/Asuncion',dateStyle:'short',timeStyle:'medium',hourCycle:'h23'}).format(new Date(t));
const rows=Object.entries(d.restore.allRestoredTableCounts).map(([table,count])=>`| ${table} | ${count.toLocaleString('es-PY')} | ${d.restore.tableFingerprints[table].sha256} |`).join('\n');
const o=d.observation;
const text=`# Fase 1: validación completa de restauración y despliegue 019 → 020

Informe generado con evidencia real del ${py(d.at)}, horario de Paraguay. Las mediciones de la ventana posterior de 24 horas siguen en curso; este documento no las declara finalizadas.

## Resultado aplicado en producción

- Servidor: 10.0.111.140; base exclusiva laplata_monitor_pilot.
- Versión activa: **${d.deployment.stage}**; release **${d.deployment.id}**, revisión ${d.deployment.revision}.
- Backend fuente: ${info.sourceVersion}. Actualizador: ${info.version}.
- Esquema: **020**, sin modificar 001–019 ni el cuerpo aprobado de 020.
- Inventario actual: ${d.inventory.branches} sucursales, ${d.inventory.dvrs} DVR, ${d.inventory.devices} equipos, ${d.inventory.channels} canales y ${d.inventory.credentials} credenciales cifradas.
- Backend y programador activos; HTTPS validado; guardián ok; configuraciones e intervalos iguales a la preparación, excluyendo únicamente la incorporación de 020 en el ledger.
- Los datos anteriores no se sustituyeron por el respaldo: la actualización modificó la base actual de forma aditiva. El actualizador comparó conteos y huella de credenciales antes/después de migrar, durante la pausa controlada.

## Causa y corrección

El límite de 100.000 registros estaba en el comparador, no en pg_restore. También existía una captura completa de resultados limitada a 32 MiB y una comparación contra producción cambiante. Se retiraron esas acumulaciones; no se recortó ni muestreó el historial.

La comparación nueva utiliza un cursor de solo lectura y FETCH de 256 filas. Todas las filas y columnas se procesan por bloques de 64 KiB. El cliente PostgreSQL está limitado a 96 MiB, sin capacidades y con red privada y socket operativo oculto. Las claves permanecen en PostgreSQL; no se generan OFFSET ni parámetros que contengan claves de sesiones.

Se restauró dos veces el mismo respaldo cifrado en un clúster PG16 independiente, sin TCP ni backend. Las huellas completas se compararon entre esas dos restauraciones, nunca con las filas de producción mientras cambian. Se incluyen tablas, columnas, restricciones, índices, funciones, secuencias y objetos grandes. El clúster y los clientes temporales se retiraron después de verificar el resultado.

La prueba real inicial también reveló un plazo de pg_restore de 600 s insuficiente durante construcción de índices. El conjunto ampliado reveló un statement timeout en la comparación única. Se conservaron esos fallos y se reemplazó esa consulta por lotes. Los plazos nuevos están acotados al ensayo aislado; las cuotas del guardián/backend no se ampliaron. El autovacuum se deshabilita solo en el clúster temporal, no en PostgreSQL operativo. fsync no se desactiva.

## Evidencia de laboratorio

- 52 pruebas del actualizador aprobadas en Windows y 52 en Ubuntu, sin fallos ni omisiones.
- Cuatro pruebas del cursor: 1.200.000 filas, 1.230.000.000 bytes, huella exacta, salida incompleta y bloqueo rechazados. Pico de asignaciones Python medido: 147.578 bytes; no equivale al RSS de todos los procesos.
- Cursor PostgreSQL nativo con distintos tamaños de lote y datos con saltos de línea: misma huella. Cliente confinado probado.
- Ensayo protegido: ${n.fixture.checks.toLocaleString('es-PY')} checks ficticios, 65 sucursales, 63 DVR y 304 canales; actualización, HTTPS, programador, rechazo real del guardián ante alteración y rollback al backend anterior con 020 conservada. Datos e intervalos preservados.
- Se reutilizan las pruebas anteriores del mismo backend inalterado: 497 aprobadas y 42 omitidas, según el informe Fase 1.1. No se presentan como una ejecución nueva ni como omisiones aprobadas.
- El laboratorio local no reproduce el rendimiento exacto del LVM de producción. La restauración real se comprobó además en el servidor, con aislamiento, cuotas y sin pausar el backend.

## Respaldo real y comparación completa

Archivo cifrado conservado en Ubuntu: ${d.backup.file}

SHA-256: **${d.backup.sha256}**

Comprobaciones del respaldo: ${d.restore.allRestoredTableCounts['public.checks'].toLocaleString('es-PY')}. Referencia: otra restauración independiente del mismo archivo. Huella global de ambas restauraciones: **${d.restore.sourceFingerprint}**.

| Tabla | Filas del respaldo | SHA-256 del contenido completo |
|---|---:|---|
${rows}

Estos conteos corresponden al respaldo previo. La base activa puede tener más lecturas y eventos generados después de su captura. Las credenciales se verificaron como contenido cifrado; no se imprimieron ni se copiaron claves o contraseñas al repositorio.

## Observación posterior de 24 horas

- Inicio: **${py(o.start)}**.
- Cierre previsto: **${py(o.plannedEnd)}**.
- Recopilación automatizada: **sí**, cada 15 minutos, con cierre automático y persistencia del temporizador ante reinicios.
- Temporizador: ${o.timer}; servicio: ${o.service}.
- Archivos: ${o.directory}. Se conservan para revisión; no se elimina historial.
- Rol de consulta: lp_monitor_pilot_backup, no superusuario, sin permisos de escritura sobre las tablas; transacciones de solo lectura.
- Se recopilan retrasos p50/p95/p99, pendientes, errores, leases vencidos, tokens duplicados, conexiones y evidencia del DVR 28. Los estados de conexiones no visibles para este rol permanecen null; no se inventan ceros.
- El recolector no solicita diagnósticos ni accede a DVR. La primera muestra fue comprobada. Los resultados completos de 24 horas quedan pendientes.

La evidencia de sucursal 28 está en PRODUCTION.json, separando consultas reales, omisiones, respuesta autenticada y última lectura válida. No se interpreta un resultado completed como lectura válida por sí solo.

## Paquete y reversión

ZIP: ${info.archive}

SHA-256: **${info.sha256}**

MANIFEST.json: **${info.manifestSha256}**

Árbol del backend: **${info.releaseSha256}**, idéntico al candidato r3 validado.

Se conservaron el release anterior, paquetes y respaldos. Para revertir el runtime mediante el mismo procedimiento protegido, conservando 020 y los datos:

    sudo /usr/bin/node /var/lib/la-plata-it-monitor-pilot/staging/phase1-batched-20261126-r7/updater.cjs rollback --manifest-sha256=${info.manifestSha256} --confirm=ROLLBACK_MONITOR_KEEP_020

No ejecutar DROP ni restaurar la base operativa como parte del rollback normal. El recorrido de reversión fue ensayado en laboratorio; no se provocó una falla deliberada en producción. Para retirar únicamente la observación, deshabilitar su propio temporizador, sin tocar el backend.

Windows r4, PostgreSQL de otras aplicaciones, Nginx, SSH y configuraciones de DVR no fueron modificados. No se cambiaron intervalos, no se habilitaron sondeos de 60 s ni confirmaciones rápidas y no se realizó push.
`;
fs.writeFileSync(__dirname+'/INFORME.md',text);
console.log('Verified production/laboratory evidence documented; 24-hour observation remains ongoing');

const post=JSON.parse(fs.readFileSync(__dirname+'/POSTCHECK.json'));
need(post.backend.active&&post.backend.restarts===0&&post.nativeColdBoot.verified&&post.labFinal.stopped,'final_postcheck_failed');
const real28=d.branch28Jobs.find(x=>x.kind==='clock'&&x.real_device_query===true&&x.reading_state==='verified'&&x.authenticated_response==='true');
need(real28,'branch28_real_verified_read_not_observed');
fs.appendFileSync(__dirname+'/INFORME.md', '\n## Comprobaci?n posterior y sucursal 28\n\n'+
 'Parada controlada: '+py(post.controlledPause.stoppedAt)+'; servicio iniciado: '+py(post.controlledPause.startedAt)+'. Pausa observada en systemd: **20 segundos**; la salud HTTPS se comprob? despu?s del arranque. PID '+post.backend.pid+', sin reinicios autom?ticos; memoria medida '+(post.backend.memoryBytes/1024**2).toFixed(1)+' MiB, l?mite 512 MiB, CPU 25 % y TasksMax 128. Temporizadores propios activos. PostgreSQL, Nginx y SSH permanecen activos; Soporte IT conserva su estado detenido/deshabilitado.\n\n'+
 'Sucursal 28: la comprobaci?n autom?tica del '+py(real28.finished_at)+' realiz? **'+real28.request_count+' solicitudes**, con real_device_query=true, authenticated_response=true y state=verified. last_http_attempt_at y last_valid_observed_at corresponden a esa consulta real. Se conserva la distinci?n entre omisi?n, intento y lectura v?lida; esta evidencia no equivale a afirmar la resoluci?n de todas sus incidencias. No se ejecut? un diagn?stico manual.\n\n'+
 'La primera muestra del observador confirm? cero tokens duplicados y cero leases actuales vencidos. Son datos iniciales de una ventana en curso, no una conclusi?n de estabilidad de 24 horas. Las conexiones totales iniciales fueron '+o.firstSample.metrics.connections.total+'; los estados ajenos no visibles siguen sin inventarse.\n\n'+
 '## Incidencia del ensayo y cierre del laboratorio\n\n'+
 'El primer ensayo R7 complet? las dos restauraciones, pero sus agendas ficticias vencieron durante la ejecuci?n prolongada y generaron nuevas comprobaciones mientras el harness comparaba datos. La ejecuci?n termin? con automatic_recovery_failed:update_failed;rollback_failed;monitor_must_remain_stopped y dej? ?nicamente el laboratorio detenido. Se preserv? NATIVE-FIRST-FAILURE.json; el wrapper anterior no conserv? una causa interna m?s espec?fica.\n\n'+
 'Se restaur? solo la base ficticia desde su propio respaldo, se trasladaron sus fechas de pr?xima ejecuci?n a 2027 sin cambiar intervalos ni habilitaci?n y se repiti? el ensayo. Se reutiliz? la comparaci?n completa ya aprobada del mismo respaldo y manifiesto R7, mediante P.evidence; no se fabric? un nuevo recibo ni se omitieron los controles del actualizador. El reintento acredit? arranque, rechazo real por integridad, error deliberado controlled_integrity_fault_after_valid_install y recuperaci?n autom?tica update_failed;previous_runtime_recovered.\n\n'+
 'Tambi?n pas? el arranque en fr?o del runtime anterior con 020, HTTPS, programador y guardi?n, a las '+py(post.nativeColdBoot.at)+'. La primera consulta durante un arranque previo se hizo antes de terminar las dependencias y no se contabiliz? como prueba aprobada. El cierre final se realiz? limpiamente; no quedan los procesos QEMU del ensayo ni listener 22442. Se conservaron discos y evidencias. El entorno requiere un relanzamiento en fr?o controlado por una limitaci?n WHPX; no se presenta como reinicio f?sico representativo del LVM del servidor.\n\n'+
 '## Archivos y evidencias\n\n'+
 '- restore-proof.py: comparaci?n completa por cursor y dos restauraciones independientes.\n'+
 '- updater.cjs / wait.test.cjs: espera acotada compatible con el respaldo real. policy.cjs y operaciones cr?ticas de migraci?n/reversi?n conservadas.\n'+
 '- cursor_test.py, updater.test.cjs y logs: pruebas nuevas y de regresi?n.\n'+
 '- native-retry.cjs y reset-expired-fixture.py: exclusivamente laboratorio; no forman parte del ZIP de producci?n.\n'+
 '- observe.py y start-observation.py: recopilaci?n SQL de 24 horas, con cuotas, permisos m?nimos y cierre autom?tico; primer muestreo nativo probado en laboratorio y producci?n.\n'+
 '- PRODUCTION.json, POSTCHECK.json, NATIVE-VERIFIED.json y native-evidence/: evidencia real, sin secretos; INTEGRITY-FINAL.json verifica 78 evidencias anteriores y Windows r4.\n'+
 '- Paquetes anteriores conservados. No se modificaron sus bytes ni se reemplaz? el sistema de seguridad instalado.\n');

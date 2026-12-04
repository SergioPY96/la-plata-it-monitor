const fs=require('fs'),path=require('path'),A=require('../monitoring-updater-20261126/package.cjs');
const pre=JSON.parse(fs.readFileSync(__dirname+'/PRECHECK.json')),info=require('../monitoring-updater-20261126/PACKAGE.json');
if(!fs.existsSync(__dirname+'/BACKUP.json'))throw Error('Awaiting authenticated backup verification; do not declare backup verified');
const backup=JSON.parse(fs.readFileSync(__dirname+'/BACKUP.json'));if(!backup.backupCreated||backup.migrationApplied!==false||backup.backendStopped!==false||!backup.health.ready)throw Error('Backup/health evidence failed');
const py=t=>new Intl.DateTimeFormat('es-PY',{timeZone:'America/Asuncion',dateStyle:'short',timeStyle:'medium'}).format(new Date(t));
const root=path.resolve(__dirname,'../../..');A.verify(root+'/artifacts/la-plata-linux-phase11-019-020-20261126-r1',info.manifestSha256);if(A.hash(root+'/artifacts/'+info.archive)!==info.sha256)throw Error('Package changed');
const status={at:new Date().toISOString(),installationAuthorized:true,deploymentApplied:false,backendStopped:false,rollbackNeeded:false,migrationApplied:false,sourceLedgerCount:pre.ledger.length,activeDeployment:backup.deployment,backupCreated:true,backupSha256:backup.sha256,backupRestoreVerified:false,blocker:'exact_tested_restore_verifier_limit_100000',productionFinishedChecksAtPreflight:pre.counts.finished_checks,clock28RecoveryConfirmed:false,observation24h:{started:false,start:null,plannedEnd:null,collectionAutomated:false,reason:'Fase 1 was not installed; do not label baseline monitoring as post-deployment observation'},windowsR4Modified:false,intervalsModified:false};
fs.writeFileSync(__dirname+'/STATUS.json',JSON.stringify(status,null,2)+'\n');
const report=`# Fase 1 en producción: instalación detenida antes de la pausa

**26/11/2026, Paraguay.** Autorización de instalación recibida. Se verificó el estado real del servidor y se generó un respaldo cifrado con el servicio existente. **No se aplicó la actualización ni la migración 020:** el verificador de restauración del paquete exacto ensayado no admite el volumen actual de historial.

## Resultado del preflight

Preflight: **${py(pre.at)}**, horario de Paraguay.

| Elemento | Resultado |
|---|---|
| Versión activa | ${pre.deployment.stage}, revisión ${pre.deployment.revision} |
| Release activo conservado | ${pre.deployment.id} |
| Ledger | ${pre.ledger.length} migraciones; 019 sigue siendo la última |
| Inventario leído | ${pre.counts.branches} sucursales, ${pre.counts.dvrs} DVR, ${pre.counts.devices} equipos, ${pre.counts.channels} canales |
| Historial terminado | **${pre.counts.finished_checks.toLocaleString('es-PY')} checks** |
| Eventos de incidencia | ${pre.counts.incident_events.toLocaleString('es-PY')} |
| Incidencias activas al preflight | ${pre.counts.active_incidents} |
| Backend, red, guardián/timer y backup timer | Activos; backend sin reinicios registrados en el preflight |
| Guardián | ok=true; sin advertencias registradas |
| PostgreSQL | ${pre.counts.version} |

El baseline de release y hashes coincide con el paquete preparado. ZIP verificado: **${info.sha256}**; manifiesto: **${info.manifestSha256}**. No se modificaron el ZIP, el verificador ni las migraciones para forzar compatibilidad.

## Bloqueo obligatorio

El restaurador incluido exige ’len(lines)<=100000’ para comparar íntegramente el historial de checks terminados y eventos. Además, su captura de salida está limitada a 32 MiB. Producción tiene ${pre.counts.finished_checks.toLocaleString('es-PY')} comprobaciones terminadas, por encima de esa capacidad. No es correcto recortar el historial, validar solamente las últimas filas, inventar un recibo o levantar el límite sin validar el cambio.

El ensayo integral del restaurador usó 6.300 checks ficticios. No cubrió este límite con el volumen real; la preparación quedó corta en esa validación. Las pruebas anteriores de esquema con más filas no sustituyen la validación de este verificador protegido concreto.

Se detuvo el despliegue **antes de transferir/aplicar el paquete, pausar el monitor o migrar**. No hizo falta ejecutar rollback: el release anterior continúa seleccionado y la base conserva 019. No se eliminó historial ni se alteró ninguna configuración de DVR, credencial o intervalo.

## Respaldo cifrado completado

- Verificación: **${py(backup.at)}**, Paraguay.
- Archivo en Ubuntu: ’${backup.file}’.
- Formato: **${backup.encrypted}**; tamaño: **${backup.bytes.toLocaleString('es-PY')} bytes**.
- SHA-256: **${backup.sha256}**.
- Estado posterior: HTTPS listo y programador ’${backup.health.scheduler_status}’; PID del backend conservado.
- **No se declara restauración verificada.** El hash de un archivo cifrado no prueba que su restauración cumpla todos los controles.

El primer comprobador consultó demasiado pronto el estado de la copia, porque el servicio es Type=exec y trabaja de forma asíncrona. Falló ese comprobador, no se confirmó un fallo del servicio. La segunda consulta esperó/verificó la copia ya iniciada, sin lanzar otra. La herramienta de backup existente y su protección no se modificaron. No se copiaron claves ni el respaldo operativo al repositorio; solo sus metadatos y hash.

## Sucursal 28

Dispositivo observado: **${pre.branch28[0]?.id??'sin dato'}**. Diagnóstico general configurado a **${pre.branch28[0]?.interval_seconds??'sin dato'} segundos**; reloj observado aproximadamente cada cinco minutos. Las 12 últimas filas consultadas son ’unverifiable’, con ’reason=authentication_cooldown’, ’status=unknown’ y sin métricas explícitas de consulta física o respuesta autenticada.

La última de esas filas es del **${py(pre.recentClock28[0].finished_at)}**. El resultado de agenda antiguo ’completed’ no acredita una lectura válida. **No se confirmó recuperación ni nueva consulta real.** No se forzó un diagnóstico manual ni se modificaron credenciales. La corrección prevista de Fase 1 sigue pendiente de instalarse.

## Observación de 24 horas

| Campo | Estado |
|---|---|
| Inicio posterior a Fase 1 | **No iniciado** |
| Cierre previsto | No fijado; será inicio efectivo +24 horas tras una instalación satisfactoria |
| Recopilación postdespliegue automatizada | **No** |
| Motivo | Fase 1 no se desplegó; no confundir el monitoreo existente con una observación de la versión nueva |

No se instalaron unidades de observación ni nuevos workers. La futura ventana deberá medir el retraso por tipo, duplicados de token/solapamientos, leases vencidos y recuperación, conexiones/pool PostgreSQL y la secuencia de consultas/omisiones/última lectura válida del DVR 28, manteniendo los intervalos actuales.

## Ajuste necesario antes de reintentar

Preparar y ensayar un verificador de restauración con comparación completa por lotes/streaming: memoria y salida acotadas, clúster aislado, todos los checks/eventos archivados conservados, claves fuera del informe y sin truncar datos. Probarlo con más de ${pre.counts.finished_checks.toLocaleString('es-PY')} registros y fallos controlados. Cualquier revisión deberá generar su nueva identidad/hashes y evidencia; no modificar el paquete ya aprobado sobre el servidor.

Después se podrá repetir el preflight, la restauración del respaldo operativo concreto y la actualización protegida. El actualizador 019→020 y el procedimiento de reversión conservando 020 permanecen preparados; no se ejecutaron en producción durante este intento.

**Estado final:** versión ${backup.deployment.stage}, release ${backup.deployment.id}, backend sin pausa y HTTPS/programador listos según BACKUP.json. Windows r4 e intervalos intactos. Sin push, sondeos de 60 segundos ni confirmaciones rápidas.
`;
fs.writeFileSync(__dirname+'/INFORME.md',report);console.log('Deployment outcome documented: blocked before pause; existing backend preserved');

# Actualización protegida del respaldo — producción

## Resultado

**Intervención completada y restauración real satisfactoria.** Se instaló exclusivamente la corrección de streaming del respaldo mediante el actualizador protegido ensayado. No se aplicó el actualizador CAS del backend ni se ejecutaron migraciones. El monitor volvió a operar con sus intervalos originales, HTTPS, PostgreSQL y guardián conformes.

Restauración finalizada: **30/11/26, 6:27:23 p. m., Paraguay**. Comprobación final tras retomar la sesión: **1/12/26, 8:26:27 a. m., Paraguay**.

## Cambios aplicados en Ubuntu

1. Autenticación directa SSH/sudo autorizada, host SSH verificado. Las contraseñas se mantuvieron en memoria del helper y no se escribieron en scripts, argumentos de procesos o informes.
2. Precheck fresco: Fase 1.1, esquema 020, integridad, guardián y respaldo anterior del 28/11 presentes. Paquete r4 transferido, hash completo verificado y copia root 0600 conservada en staging root 0700. Recibo nativo auténtico, vigente, vinculado al instalador/manifiesto.
3. Se ejecutó la CLI exacta `backup-update.cjs apply --confirm=BACKUP_STREAM_ONE_FILE_ONLY`, con su manifest pin y recibo nativo. El flujo validado detuvo monitor y programador mediante el cierre del proceso y coordinó la parada de guardián y timers propios. Publicó el nuevo manifiesto, renovó la atestación mediante la autorización persistente existente y recuperó servicio y timers.
4. Única diferencia de tooling: `linux/production-6518/profile/bounded-backup.cjs`, agregando `-stream` a OpenSSL CMS. AES-256, destinatario, roles, límites, protección de secretos, permisos y guardián conservados. No se copió un archivo suelto sobre el árbol protegido.
5. El lock se examinó antes y se custodió **después de atestar el tooling**, siguiendo el orden del procedimiento probado. Se comprobó backup inactivo/fallido, PID 0, sin hijos activos de esa unidad, archivo regular root 0600 vacío y sin cambios concurrentes. Se renombró conservando inode; no se eliminó.
6. El `prepare` probado generó el nuevo CMS mediante el servicio original corregido. Esta operación no detuvo nuevamente el backend y no se ejecutó `cas/code-update.cjs apply`.
7. Se restauró dos veces el mismo CMS con `cas/restore-proof.py --run`; comparación integral por cursor, sin límite de filas ni muestreo. El clúster fue eliminado al concluir y no quedan procesos de restauración. El observador temporal de recursos se detuvo.

Lock conservado: `/run/la-plata-it-monitor-pilot/backup.lock.custody-20261130-3be1c84f1483`; inode 301308. Los locks y parciales previos adicionales no se borraron.

## Interrupción medida

- Inicio observado de la parada: **30/11/26, 5:09:07 p. m.**.
- Servicio nuevamente activo: **30/11/26, 5:09:42 p. m.**.
- Desde `deactivating` hasta `active`: **35.253 segundos**, con muestreo cada 0,5 segundos.
- Hasta completar la verificación HTTPS/programador posterior: como máximo **38.972 segundos** desde el primer estado de parada observado.
- CLI completa, incluyendo preflight anterior: 40.499 segundos.

La ventana incluye el cierre ordenado del proceso anterior. Los timestamps exactos y estados systemd están en APPLY-RESULT.json y APPLY-TIMELINE.json. No se provocaron reinicios de PostgreSQL, Nginx o SSH.

## Versión y artefacto

- Backend funcional: `6.5.42-monitoring-phase1.1`, mismo código que antes.
- Nueva identidad de despliegue protegido: `20261130T200922Z-8a63665d`.
- Release anterior conservado: `20261126T210558Z-ba71ac20`.
- Tooling nuevo: `eecbb6d4a9c02556729915bc5065f972a5b5914ccf99062b0e56090c6e7b1840`.
- Paquete: `6.5.42-backup-stream-20261130-r4`.
- SHA-256 ZIP: `e47b3f1bcf6a2a4aae6482971a04fa467a34eac446adde7c5d737a595ddddbbd`.
- El esquema continúa en 020. Verificación posterior: exactamente una diferencia del tooling, código del backend idéntico, ajustes y protecciones conservados.

## Respaldo real actualizado

Archivo protegido en Ubuntu:

```text
/var/backups/la-plata-it-monitor-pilot/20261130T201059648Z-b0890956.dump.cms
```

Tamaño: **98276296 bytes (93.7 MiB)**. CMS AES-256 mediante streaming; metadata y SHA-256 verificados antes y después de ambas restauraciones.

SHA-256:

```text
ef73db4ea6ff4c07d8de4b40435e8482779dea6b8455b323ec1f0090f7a93e10
```

El respaldo se ejecutó de 17:10:59 a 17:12:00, horario de Paraguay, según systemd: aproximadamente 61 segundos. No se exportaron claves privadas ni credenciales al equipo Windows. Se utilizó en Ubuntu la clave de recuperación existente, protegida y sin mostrar su valor.

## Restauración aislada y contenido completo

Clúster PostgreSQL **16 independiente**, system identifier diferente del operativo, sin listeners TCP, red privada y socket privado. No se restauró en `laplata_monitor_pilot` ni en ninguna base del clúster operativo. No se inició un backend contra los datos restaurados ni se consultaron DVR desde el ensayo.

Se restauró íntegramente el mismo CMS en `snapshot_reference` y `snapshot_restored`: **33 tablas, 1679910 filas**, incluidas **1390110 comprobaciones históricas**, 64 dispositivos, 304 canales y 63 registros de credenciales cifradas. Todos los contenidos coincidieron por SHA-256, fila a fila mediante cursores de 256 filas y bloques de 64 KiB; también columnas, restricciones, índices, funciones, secuencias y objetos grandes.

No se comparó el historial contra producción mientras cambiaba. La referencia corresponde exclusivamente al **mismo respaldo consistente**, restaurado dos veces. Las credenciales se conservaron como ciphertext; no se descifraron para probar su uso en DVR. No se escribió un dump sin cifrar a disco; las bases temporales restauradas tuvieron datos materializados dentro del clúster privado hasta su limpieza.

Tiempos de restauración más comparación: 2335.787 s y 2136.908 s. Clúster temporal retirado: true. Procesos temporales restantes: 0.

| Tabla | Filas | Resultado |
|---|---:|---|
| public.admin_authorization_audit | 1037 | Coincidente en todas las filas |
| public.admin_authorizations | 2 | Coincidente en todas las filas |
| public.admin_sessions | 1034 | Coincidente en todas las filas |
| public.branches | 65 | Coincidente en todas las filas |
| public.channel_recording_evidence | 12 | Coincidente en todas las filas |
| public.channel_recording_expectations | 0 | Coincidente en todas las filas |
| public.checks | 1390110 | Coincidente en todas las filas |
| public.device_clock_monitoring | 63 | Coincidente en todas las filas |
| public.device_credentials | 63 | Coincidente en todas las filas |
| public.device_manual_isapi_targets | 62 | Coincidente en todas las filas |
| public.device_monitoring | 64 | Coincidente en todas las filas |
| public.device_onboarding | 61 | Coincidente en todas las filas |
| public.device_recording_monitoring | 3 | Coincidente en todas las filas |
| public.device_registrations | 62 | Coincidente en todas las filas |
| public.device_target_audit | 150 | Coincidente en todas las filas |
| public.device_target_permissions | 63 | Coincidente en todas las filas |
| public.device_target_requests | 87 | Coincidente en todas las filas |
| public.devices | 64 | Coincidente en todas las filas |
| public.dvr_channels | 304 | Coincidente en todas las filas |
| public.dvr_hdd_event_evidence | 0 | Coincidente en todas las filas |
| public.incident_device_cursor | 64 | Coincidente en todas las filas |
| public.incident_evaluations | 127262 | Coincidente en todas las filas |
| public.incident_events | 58339 | Coincidente en todas las filas |
| public.incident_recording_cursor | 2 | Coincidente en todas las filas |
| public.incident_rules_state | 389 | Coincidente en todas las filas |
| public.incidents | 311 | Coincidente en todas las filas |
| public.monitoring_audit | 348 | Coincidente en todas las filas |
| public.monitoring_control | 1 | Coincidente en todas las filas |
| public.monitoring_executions | 98581 | Coincidente en todas las filas |
| public.notification_incident_scope | 311 | Coincidente en todas las filas |
| public.notification_read_audit | 383 | Coincidente en todas las filas |
| public.notifications | 593 | Coincidente en todas las filas |
| public.schema_migrations | 20 | Coincidente en todas las filas |

## RAM, CPU e I/O

MemAvailable previo a restaurar: 3.05 GiB; disco libre 61.03 GiB. Presupuestos adicionales de mantenimiento comprobados antes de iniciar; no se ampliaron los límites del backend o del respaldo.

| Unidad | Pico observado | Límite | OOM / OOM kill |
|---|---:|---:|---:|
| la-plata-it-monitor-pilot-backup.service | 128.1 MiB | 192.0 MiB | 0 / 0 |
| laplata-backup-stream-production-restore-20261130.service | 18.6 MiB | 512.0 MiB | 0 / 0 |
| laplata-019020-restore-052b0d7d5dc7.service | 384.0 MiB | 384.0 MiB | 0 / 0 |
| laplata-019020-restore-052b0d7d5dc7-decode-snapshot_reference.service | 301.8 MiB | 1024.0 MiB | 0 / 0 |
| laplata-019020-restore-052b0d7d5dc7-decode-snapshot_restored.service | 395.6 MiB | 1024.0 MiB | 0 / 0 |

El respaldo conservó CPUQuota=15%, MemoryHigh=128 MiB y MemoryMax=192 MiB. La restauración usó decodificadores de 1 GiB, clúster de 384 MiB, clientes de comparación de 96 MiB y orquestador de 512 MiB, con CPU limitada. PostgreSQL temporal mantuvo I/O de lectura 10 MB/s y escritura 5 MB/s sobre el dispositivo aprobado por el perfil del host. Recursos efectivos y memory.events están en RESTORE-VERIFIED.json / RESOURCE-METRICS.json.

Detalle sin redondear del clúster temporal: memory.max=402653184 y memory.peak=402657280 bytes, una diferencia observada de **4096 bytes** sobre el valor configurado. memory.events registró 34799 eventos max, **oom=0 y oom_kill=0**. No se ocultó esta diferencia de contabilidad ni se aumentó el límite; el respaldo sí permaneció claramente por debajo de su MemoryMax de 192 MiB. Los demás picos y sus límites se conservan en la evidencia completa.

Estos resultados prueban el volumen real de este respaldo (93.7 MiB), no respaldos de 8 GiB. El límite ensayado de 192 MiB de ciphertext para este presupuesto de descifrado se conserva; archivos mayores deben bloquearse sin truncamiento.

## Estado final y conservación

- HTTPS: ready=true, tlsVerified=true. Programador activo y control global habilitado.
- Backend, PostgreSQL, Nginx, red propia y timers de guardián/respaldo activos. Guardián ok=true, sin fallas críticas.
- 63 DVR registrados; 60 a 15 minutos y sucursales 07, 17 y 35 a 5 minutos. DVR 01 y 03 permanecen a 15 minutos. Todos los ajustes de monitoreo, grabaciones y relojes coinciden con los anteriores a la intervención.
- Los trabajos automáticos posteriores al arranque se comprobaron mediante métricas SQL existentes; no se ejecutaron diagnósticos manuales. Sus cantidades se conservan en FINAL-VERIFIED.json.
- Historial e incidencias reales no se alteraron manualmente. Las nuevas lecturas y entradas de auditoría generadas por el funcionamiento normal no se confunden con pérdida de datos.
- Windows r5, sus accesos directos, autorizaciones DPAPI y los DVR no se modificaron.

## Continuidad hasta el 01/12 y respaldo programado

El timer existente generó automáticamente otra copia el 01/12, de **02:33:36 a 02:34:39 Paraguay**, con Result=success. Archivo: 20261201T053337065Z-4e524cca.dump.cms; tamaño 101375032 bytes; SHA-256 43c0b88da5ae35c98a6a798a76c33ae4e1e14385f68ea5b0e3abbbd171d6fc1f, recalculado y coincidente con su metadata. **Esta copia nocturna no es la restaurada en el ensayo**: las dos restauraciones integrales acreditadas corresponden al CMS del 30/11 identificado arriba. Tampoco se midió el pico de RAM de esa ejecución nocturna con el observador anterior, que ya había terminado.

Durante el cierre se investigó el nuevo PID del backend. Los registros de unattended-upgrades-dpkg confirman dos órdenes **systemctl restart postgresql@16-main.service** durante las actualizaciones de libicu74 y libsasl2, alrededor de **06:32:42 y 06:33:04** del 01/12. El journal registra las dos paradas y recuperaciones de PostgreSQL y del monitor; el backend requiere PostgreSQL y quedó nuevamente activo a **06:33:21**, NRestarts=0. No fue un reinicio del servidor: su uptime superaba 21 días y Nginx conserva el proceso iniciado el 21/11. Esos reinicios externos de mantenimiento no los ejecutó esta intervención; se distinguen de su pausa autorizada de 35.253 segundos. Evidencias: CONTINUITY.json, PACKAGE-RESTART.json, DEPENDENCIES.json y OVERNIGHT.json. No se modificó la política de actualizaciones automáticas del sistema.

El observador temporal alcanzó su RuntimeMaxSec=14400 el 30/11 a **21:10:37**, después de completarse la restauración. Por eso quedó con Result=timeout/ActiveState=failed, **sin OOM y sin procesos activos**. Se conserva ese estado histórico; no se borró el fallo con reset-failed. El cierre confirmó PID=0 y que no quedan procesos del clúster de prueba. Este timeout del observador acotado no es un timeout del respaldo ni de la restauración.

## Pruebas y observaciones auxiliares

Se reutilizaron las 75 pruebas aprobadas del paquete exacto ensayado (17 de respaldo/procedencia, 50 de integración y 8 de conservación del snapshot), sin ejecutar pruebas mutantes de la suite sobre producción. Las validaciones nuevas fueron la CLI protegida real, recuperación del monitor, respaldo CMS real, dos restauraciones completas, comparación exhaustiva, controles de memoria/OOM y postchecks de alcance/configuración.

Consultas auxiliares de progreso fallidas: 1. Una consulta de metadata al clúster temporal venció a los 15 segundos; se conservó el error y no se amplió su límite. Esa lectura auxiliar no acreditaba integridad. Las restauraciones y comparaciones obligatorias completaron después con éxito, según su recibo separado. Los errores auxiliares no se contabilizan como pruebas aprobadas ni se eliminan de la evidencia.

## Reversión y alcance pendiente

Se conservan el release anterior y el estado original en `/var/lib/la-plata-it-monitor-pilot/backup-stream-update-20261130/`, incluido `bounded-backup.original.cjs` y BEFORE.json. La reversión automática fue demostrada en laboratorio con el guardián activo; no fue necesario activarla en producción.

Si una comprobación crítica futura exige retirar el hotfix, usar únicamente la CLI protegida de rollback con el manifiesto y recibo nativo correspondiente y vigente, verificando que no haya cambios concurrentes. No editar hashes o archivos instalados a mano. El rollback recuperaría también la limitación de memoria conocida del cifrado antiguo, por lo que debe documentarse ese efecto. No se restaura una base antigua sobre la activa para revertir código.

[Procedimiento probado y comandos](../backup-stream-validation-20261130/PROCEDIMIENTO.md). La actualización CAS del backend y cualquier piloto siguen fuera de esta intervención y pendientes de autorización. **El respaldo corregido sí quedó aplicado y su restauración real completa quedó validada.**

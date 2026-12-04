FINALIZADO: ver INFORME.md y RESULTADO.json. Este archivo conserva el seguimiento histórico y no debe ejecutarse como procedimiento actual.

# Checkpoint del ensayo, no informe de aprobación

La r4 se está ensayando en el invitado `updater019020-finalpilot`, Ubuntu 24.04/PostgreSQL16, aislado sin rutas externas. No se contactó ni modificó producción en esta etapa. No hay credenciales reales en estos archivos.

Paquete r4 inmutable: `artifacts/la-plata-linux-backup-stream-20261130-r4.zip`, SHA-256 `e47b3f1bcf6a2a4aae6482971a04fa467a34eac446adde7c5d737a595ddddbbd`. Manifiesto exterior `2b6bb98610aa3739515ff68f8e74cc04987baeb427ac4353fa7407622d2dce89`; CAS `5d61c9af3d7cf7ffc35359df4e95cec51ac189dd49b9607f0217f2b9a81c3ddc`. Tooling nuevo `eecbb6d4a9c02556729915bc5065f972a5b5914ccf99062b0e56090c6e7b1840` (solo la bandera -stream de bounded-backup.cjs). Original y versiones previas conservados.

## Estado

- Fixture de 1.400.000 checks, 65 sucursales, 63 DVR, 304 canales, 63 sobres AES válidos ficticios, 68 incidencias, 341 eventos, una notificación.
- R3: respaldo exitoso, pico exacto systemd 128,2 MiB con límite192; CMS121.723.674 bytes. Primera restauración venció tras1800s durante índices. No OOM. Cleanup eliminó el directorio de ese ensayo. Evidencia en R3-EVIDENCE/ y R3-RESTORE-FAILURE.json.
- Un PIDfile antiguo de otra prueba no correspondía a un proceso activo; se conservó. restore-leftovers.sh.log lo demuestra.
- Se restableció únicamente la fixture del tooling viejo mediante el publicador y autorización originales. SQL y evidencias preservadas. Registro RESET-R3.log y directorios remotos *-r3-trial.
- R4: 17 pruebas específicas aprobadas, rollback automático real del tooling ante manipulación del guardián aprobado, instalación estática del tooling correcto aprobada, segundo respaldo completado sin OOM. Restauración integral empezada 18:02:55 UTC del30/11; plazo3600s por restore y10800s de vida del cluster, CPU/RAM/I/O idénticos a R3.
- NO declarar aprobación hasta COMPLETE.json, pruebas nativas/backend, rollback CAS y CLI final terminados y verificados.

## Recolección y continuación

En C:\Proyectos\la-plata-it-monitor (PowerShell sin perfil, evitando el cwd UNC):

```
node deployment/linux/backup-stream-validation-20261130/collect.cjs
node deployment/linux/backup-stream-validation-20261130/lab-command.cjs deployment/linux/backup-stream-validation-20261130/restore-status.sh
```

El proceso remoto vive en la unidad `laplata-backup-stream-full.service`, control512MiB CPU25% Tasks96 Runtime14400. Métricas separadas laplata-backup-stream-metrics. No volver a lanzar start-rehearsal.cjs sobre los workspaces existentes. Ante fallo leer FAILED.json; no forzar integridad.

Rutas remotas: staging `/var/lib/la-plata-it-monitor-pilot/staging/backup-stream-r4`; resultados `/var/lib/la-plata-it-monitor-pilot/backup-stream-rehearsal`; CASworkspace `/var/lib/la-plata-it-monitor-pilot/pilot-cas-stream-update-20261130`; hotfixworkspace `/var/lib/la-plata-it-monitor-pilot/backup-stream-update-20261130`.

full-rehearsal.cjs completa automáticamente: dos restores del mismo CMS en cluster independiente con solo socket; todas las filas por cursor256; comparación SHA con fuente congelada antes/después; actualización CAS, restart, guard tamper y rollback automático; 50 regresiones funcionales; recibo nativo; rollback del tooling por CLI y reinstalación por CLI; nuevo hash de toda la fuente y COMPLETE. Las dos claves de recibo native se validan sin modificar fechas. No hay consultas ISAPI.

## Al terminar el ensayo principal

1. Recoger COMPLETE, recibos nativos, recursos, CLI-INSTALL/CLI-ROLLBACK, hashes fuente. Corregir fallos reales antes de finalizar.
2. Pendiente ensayo sintético cercano al límite192MiB: cms-cap.cjs y run-cap-lab.cjs están preparados, aún NO ejecutados. Copiarlos a /home/lab/backup-stream-tests/ y ejecutar el controlador en una unidad temporal acotada. Requiere COMPLETE. Encode192MiBCPU15 y Decode1GiBCPU25; clave/cert ficticios existentes; compara hash y tamaño sin dump plano. No forma parte del paquete operativo. Si falla investigar, no ocultarlo.
3. Pendiente arranque en frío: guardar BOOT-BEFORE.json con bootId actual en OUT; transferir post-boot.cjs. Apagar invitado ordenadamente, esperar launcher QEMU (sesión1108) exit0. Relanzar launch-lab.cjs con LAPLATA_LAB_REBOOT_USED=1. SSH helper usa exclusivamente localhost22442, clave y known_hosts del laboratorio. Ejecutar post-boot.cjs con pin exterior; debe generar POST-BOOT.json y verificar autoarranque, TLS, guard, timers, settings. source-proof.py con OUT/SOURCE-POSTBOOT.json y comparar hash completo con SOURCE-BEFORE. No tocar producción.
4. collect.cjs ya recoge POSTBOOT/SOURCEPOSTBOOT. finalize.cjs exige esos datos, 17+50 tests, recursos, fuentes y pruebasCLI. Aún puede necesitar pulido de texto de R3/R4 y reporte de prueba del límite. PACKAGE.json corresponde aR4. No editar el ZIP ensayado.
5. Procedimiento PRO CEDIMIENTO.md ya actualizado aR4 y CLIrollback. El registro global SHA256SUMS se genera solo tras aprobar todo. Actualizar/eliminar el carácter de 'en curso' de este checkpoint al finalizar, conservando evidencia.
6. Apagar laboratorio al concluir, conservar discos y respaldos, no forzar borrados. Sin push, sin actualizaciones Windows r5 o Ubuntu producción, sin activar piloto/intervalos.

## Límites declarados

Backup192MiB, decoder1GiB, PGtemporal384MiB, cliente de comparación96MiB. Cifrado30min; restore60min; cluster3h. Admision del CMS192MiB sin truncamiento: los archivos mayores quedan bloqueados; no se afirma restore8GiB. Presupuesto agregado y respaldo real siguen siendo prechecks de una futura instalación. Las pruebas completas backend/cliente anteriores se reutilizan; no afirmar que se repitieron completas. Laboratorio kernel6.8 frente a7.0 de producción.

## Actualización 18:43 UTC

La primera restauración r4 y su comparación terminaron; segunda iniciada18:42:36UTC. Esperar ~40min adicionales. El ensayo r4 se mantiene activo, sin OOM.

Se descubrió que monitoring_audit agrega filas al reiniciar. Se corrigió el arnés, sin tocar ZIP ni backup: el SOURCE-BEFORE inicial54 filas se conservó como SOURCE-PRE-STATIC. Se capturó SOURCE-BEFORE consistente63 filas tras mantenimiento; las últimas nueve filas son runtime_stop/restart/restore, todas anteriores al inicio del backup18:01:19. SHA de todo el contenido original verificado. REFERENCE-CORRECTION.json y REFERENCE-TRANSITION.log prueban54→63 sin modificar filas originales.

source-proof.py v2 usa snapshot_preservation.py: hash completo de TODAS las tablas actuales en archivos *-FULL.json; prefijo histórico inmutable de monitoring_audit verificado por SHA, y TODAS las nuevas filas contadas/hasheadas, permitiendo exclusivamente eventos de ciclo de vida sin branch/device/interval. SOURCE-AFTER/CLI-AFTER/POSTBOOT.json contienen la proyección verificada de TODAS las filas del snapshot, no un conteo literal de la tabla viva; los archivos *-SCOPE.json explican los añadidos. No se excluye ninguna tabla ni se muestrea. Ocho tests de cambios/borrados/filas omitidas/eventos inesperados aprobados (REFERENCE-TESTS.log). No afirmar que la auditoría viva quedó con el mismo número de filas. El runtime del paquete y su helper de doble restore no cambiaron.

El controlador local full-rehearsal.cjs para futuras reproducciones ahora captura SOURCE-PRE-STATIC antes de H.apply y SOURCE-BEFORE después, antes del backup. El proceso r4 actualmente en memoria tenía el orden inicial y su referencia se corrigió conservando ambas versiones; antes de terminar ambos restores verificará el snapshot63 contra el backup. Los scripts de proyección v2 fueron actualizados en el invitado antes de que se invoquen AFTER/CLI/POSTBOOT.

El ensayo de límite CMS YA aprobó durante índices de la segunda restauración: CMS201.313.706 bytes (191,99MiB), encodePeak134.627.328 (128,4MiB) bajo192MiB, decodePeak734.150.656 (700,1MiB) bajo1GiB, hash y longitud de201.116.876 bytes originales coinciden. Sin dump plano ni OOM. Recibo main-CMS-CAP-VERIFIED.json. run-cap-lab.cjs espera backup exitoso/tooling corregido y ausencia de decodificadores de restore activos; por eso se ejecutó tras terminar el COPY de la segunda base. Sus unidades quedaron detenidas. NO volver a lanzarlo sobre el archivo sintético existente.

Se reforzó el build para fijar también el SHA del manifiesto del CAS anterior398c... y se reprodujo de nuevo el ZIP: idéntico SHA e47b... (REPRODUCIBILITY-VERIFIED.json). PACKAGE.json apunta al ZIP r4 original, no a la copia de reproducción.

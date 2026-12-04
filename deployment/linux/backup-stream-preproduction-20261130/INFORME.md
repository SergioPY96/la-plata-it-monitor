# Validación previa a producción — 30/11/2026

## Dictamen

**Validación parcial: no está autorizada técnicamente la instalación completa.** Se accedió directamente por SSH y sudo como root a partir de la autenticación autorizada. La inspección de producción fue exclusivamente de lectura. El paquete coincide con la base instalada y los controles están conformes, pero no se generó ni restauró un respaldo actualizado. El bloqueo está en el paso 4: el tooling instalado conserva el cifrado CMS anterior que ya terminó por OOM.

No se detuvo ni reinició el monitor, no se aplicó el hotfix, no se cambiaron unidades, permisos, locks, timers o manifiestos, y no se copiaron secretos. No se modificaron PostgreSQL, Windows, DVR, intervalos ni incidencias. Las credenciales SSH no están en los archivos de evidencia.

## Evidencia actual de Ubuntu

Lectura final: **30/11/26, 4:55:21 p. m., Paraguay**. SSH y sudo funcionaron con el helper de autenticación vigente. El helper antiguo rechazó un primer intento; no se realizaron intentos repetidos contra DVR. El transporte del precheck se verificó mediante SHA-256 del gzip recibido.

| Comprobación | Resultado observado |
|---|---|
| Ubuntu / Node / PostgreSQL | Ubuntu 24.04; Node v24.18.1; 16.15 (Ubuntu 16.15-0ubuntu0.24.04.1) |
| Kernel | 7.0.0-42-generic |
| CPU | 2 vCPU; carga 0.15 / 0.16 / 0.20; uso 0.33% en muestra puntual de 3 segundos |
| RAM total / disponible | 3.82 / 3.03 GiB |
| Disco disponible | 61.14 GiB (65650638848 bytes) |
| PostgreSQL / Nginx | Activos; 3 conexiones a la base al consultar |
| Backend | Activo; PID 2350118; NRestarts=0; inicio observado 27/11/2026 06:25:18 -03 |
| RAM backend | 62.6 MiB actuales; 87.9 MiB de pico; límite 512 MiB |
| HTTPS | ready=true; tlsVerified=true; cadena e IP verificadas con CA; sin excepciones TLS |
| Certificado | SAN IP 10.0.111.140 y 127.0.0.1; vence 02/02/2027 19:39:26 UTC |
| Guardián | ok=true, sin razones de bloqueo; timer activo |
| Programador / monitoreo | scheduler_status=active; control global habilitado |
| Respaldo programado | Timer activo; próxima ejecución 01/12/2026 02:30:34 -03; último servicio failed/oom-kill |

Las cifras de CPU y conexiones son muestras puntuales; no constituyen una medición de capacidad de 24 horas. La RAM disponible permite considerar el presupuesto del ensayo (respaldo 192 MiB; decodificador 1 GiB; PostgreSQL temporal 384 MiB; cliente 96 MiB), pero debe volver a comprobarse antes de ejecutarlo. No se han reservado estos recursos ni confirmado límites de un proceso real nuevo en producción.

## Versión, esquema e inventario

- Release instalado: `20261126T210558Z-ba71ac20`.
- Etapa instalada: `6.5.42-monitoring-phase1.1`.
- Tooling instalado: `53cf061cd7e37e51dfdf618dbf79e7de54e5900aad26145187e8b63624f1fba0`.
- Integridad instalada verificada; 20 migraciones, incluidos nombres y checksums coincidentes con el paquete. No se requieren migraciones nuevas.
- **63 DVR registrados y habilitados, 304 canales**, más una computadora: 64 dispositivos.
- Intervalos reales observados: **60 DVR a 900 segundos / 15 minutos y 3 a 300 segundos / 5 minutos**. Las excepciones actuales son sucursal 7 (ID 14, 300 s), sucursal 17 (ID 23, 300 s), sucursal 35 (ID 43, 300 s). No se modificó ninguno. Los DVR 01 y 03 siguen a 900 segundos. Relojes configurados y grabaciones sin cambios. Esto no afirma que los 63 DVR estén comunicando o normales: no se ejecutaron diagnósticos nuevos para medir su disponibilidad.
- Recuentos de la lectura consistente: 1389190 comprobaciones, 311 incidencias y 63 registros de credenciales. No se mostraron contenidos de credenciales.

## Paquete exacto

Versión: `6.5.42-backup-stream-20261130-r4`.

Archivo: `artifacts/la-plata-linux-backup-stream-20261130-r4.zip`.

SHA-256 completo:

```text
e47b3f1bcf6a2a4aae6482971a04fa467a34eac446adde7c5d737a595ddddbbd
```

Verificación local nueva: **916 archivos**, todas las entradas listadas, sin rutas inseguras ni enlaces simbólicos; hashes de cada archivo y manifiestos exterior/CAS conformes. Release y tooling de origen coinciden con producción. Recibo nativo vinculado al instalador y manifiesto, vigente por menos de 24 horas al verificar. Su vigencia debe revisarse de nuevo antes de instalar.

## Bloqueo del respaldo actualizado

1. El archivo instalado `bounded-backup.cjs` tiene SHA-256 `db87190b414f651547ec9e51bc9a6b0a65803ae83855c98593d29d7050a4fab9`: es la versión **sin -stream**. La corrección todavía no está instalada.
2. El servicio de respaldo existente conserva MemoryMax=201326592 bytes (192 MiB), y su última ejecución terminó `Result=oom-kill`, con MemoryPeak=201035776 bytes. No se provocó un OOM nuevo.
3. Existe `/run/la-plata-it-monitor-pilot/backup.lock`, regular root:root, modo 0600, vacío. No se detectaron procesos pg_dump/pg_restore/OpenSSL. El lock y los parciales se conservaron intactos; no se tomó posesión ni se eliminó nada.
4. El [procedimiento probado](../backup-stream-validation-20261130/PROCEDIMIENTO.md), sección «Sucesión protegida del tooling», indica que la sustitución estática de ese único archivo **hace una pausa controlada del backend** para publicar el manifiesto y renovar la autorización. No permite copiar el archivo suelto o alterar hashes instalados.
5. Esta etapa pide un respaldo sin interrumpir el monitoreo y confirmar requisitos antes de autorizar la instalación. Por eso no se ejecutó `backup-update.cjs apply`, ni se lanzó un cifrador alternativo sin el procedimiento atestado. Tampoco se repitió el servicio anterior que ya falló por OOM.

Último respaldo completo encontrado, **anterior a esta etapa**:

- `20261128T054012364Z-a976516b.dump.cms` (28/11/2026).
- 77506072 bytes; SHA-256 `35cf37d890c3fdb3741b0d87478e1eb7e9cde821cd93879a26f2597c5f8dc41d`.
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

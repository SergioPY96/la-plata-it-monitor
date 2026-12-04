> REGISTRO HIST?RICO SUPERADO: el despliegue se complet? el 26/11/2026. Consultar INFORME.md, PRODUCTION.json y CHECKPOINT.json para el estado final. La siguiente secci?n documenta un estado intermedio previo.

# Estado intermedio — no acredita despliegue

26/11/2026. La autorización de instalación ya fue recibida. No solicitarla nuevamente.

- Producción sigue en `6.5.42-dev-reader`, revisión 35, esquema 019. No se pausó el backend ni se aplicó 020 durante la preparación.
- El límite original de 100.000 filas estaba en la comparación, no en `pg_restore`. El verificador anterior también acumulaba conjuntos de huellas y comparaba contra una base activa.
- r4 aprobó el recorrido protegido con 1.206.300 checks ficticios y 32 tablas, incluyendo rechazo del guardián y rollback sobre 020. Su restauración real falló por el plazo de 600 s, durante construcción de índices. El clúster temporal se retiró y producción siguió activa.
- r6 amplió los plazos exclusivamente del clúster de restauración, manteniendo CPU 25%, memoria 384 MiB e I/O 10/5 MB/s. Con registros ficticios ampliados, restauró aproximadamente 1 GB, pero la consulta única de comparación excedió `statement_timeout`. El registro PostgreSQL confirmó este motivo. No produjo un recibo satisfactorio.
- r7 sustituye esa consulta por un cursor de solo lectura con `FETCH 256`. No utiliza claves de filas como parámetros, OFFSET ni listas de comandos proporcionales al historial. El cliente `psql` corre con memoria máxima 96 MiB, red privada, capacidades vacías y socket operativo oculto. Metadatos pequeños mantienen COPY; todo el contenido de las tablas se recorre por cursor y se contrasta con `count(*)`.
- Pruebas nuevas: 52 del actualizador aprobadas en Windows y 52 en Ubuntu; cuatro del cursor, incluyendo 1.200.000 filas / 1.230.000.000 bytes y pico de asignaciones Python de 147.578 bytes; prueba nativa psql con distintos lotes y saltos de línea; prueba del cliente confinado aprobada. Las cinco pruebas de streaming anteriores se conservan. No se presentan como nuevas las pruebas anteriores del backend inalterado.

## Artefacto r7

`artifacts/la-plata-linux-phase11-019-020-20261126-r7.zip`

SHA-256: `f71c961249c1670248ea4d2468a2f838a566e913f2dd08a7938c3f5dab6b98c0`

MANIFEST: `ab7c1d0f6c361287084778e7866a292ab2be57838f7a2e6d6f4219496a9d7be8`

Árbol backend, sin cambios respecto del candidato r3: `77fa1ad15155491ece43aa7f520e07d2a1e17208956dd2104ff7b767159fdf94`.

## En ejecución

Laboratorio local QEMU/WHPX `updater019020-batched`, SSH privado `127.0.0.1:22442`. Usar `lab-ssh.cjs`; no red hacia DVR. Ensayo r7: `/home/lab/batched-r7/native-rehearsal.cjs`, manifiesto anterior. Log local `NATIVE-R7.log`. Progreso remoto: `/var/lib/la-plata-it-monitor-pilot/monitoring-update-019-020/RESTORE-PROGRESS.json`.

Producción: r7 transferido y verificado en `/var/lib/la-plata-it-monitor-pilot/staging/phase1-batched-20261126-r7`. Preflight compatible, todavía 019. `prepare` inició un respaldo nuevo el 26/11/2026, aproximadamente 16:53 Paraguay. Esperar su fin; no iniciar otra copia. La preparación r6 anterior se archivó, no se borró.

Wrapper remoto: `/home/lpsupp/laplata-phase1-batched-20261126/production-run-r7.py`. SHA-256 externo `0e98cf0d705c7b03ea0bb6e95a652d382205d2ea0fe4efcb134285f75a2fef21`. Acepta solo `stage`, `prepare`, `restore`, `apply`; invoca el actualizador protegido. No ejecutar `apply` antes de los dos recibos válidos.

## Próximos pasos obligatorios

1. Completar ensayo r7 y obtener su `NATIVE-VERIFIED.json`, ligado a los hashes exactos. Conservar rechazos y pruebas anteriores.
2. Con el respaldo nuevo terminado, ejecutar `restore` del wrapper: dos restauraciones independientes del mismo archivo cifrado, todas las filas de las 32 tablas, secuencias y metadatos. No comparar contenido con producción cambiante. Verificar recursos efectivos y retiro de clúster/clientes.
3. Copiar únicamente el recibo nativo no secreto al WORK de producción, root 0600, verificando su SHA externo y enlaces de atestación. No copiar el recibo de restauración ficticio.
4. Solo entonces invocar `apply` con el paquete r7 y la confirmación 019→020. El flujo probado conserva 020 ante rollback. Detenerse ante controles fallidos.
5. Comprobar servicios, HTTPS, guardián, protección, intervalos y datos. Observar automáticamente el DVR 28, sin diagnósticos manuales; distinguir consulta real, omisión y lectura válida.
6. `observe.py` y `start-observation.py` preparan un temporizador SQL de 24 h, de lectura, usando el rol de backup existente. Lecturas cada 15 min, ventana fija y cierre automático. El cierre con capacidades vacías ya se ensayó en Ubuntu. Instalar solo después del despliegue satisfactorio; comprobar primera muestra e informar inicio/cierre Paraguay. No declarar que las 24 h terminaron.
7. Generar INFORME final con datos reales, separar laboratorio/producción y retirar procesos del laboratorio de forma controlada. Conservar Windows r4, intervalos, respaldos y versiones anteriores.

No se guardan credenciales en estos archivos. No hacer push ni sondeos de 60 s.

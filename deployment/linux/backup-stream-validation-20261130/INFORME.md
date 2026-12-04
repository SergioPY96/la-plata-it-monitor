# Respaldo CMS por streaming — validación aislada del 30/11/2026

## Resultado

**Ensayo satisfactorio en Ubuntu/PostgreSQL 16 aislado. No se instaló en producción.** Se completaron el respaldo, dos restauraciones completas, comparación de todas las filas, actualización protegida, reinicio, rechazo del guardián y reversión automática. El ZIP r4 indicado abajo es exactamente el ensayado.

Producción, Windows r5, DVR, intervalos e incidencias permanecieron fuera de las operaciones de esta etapa. No se inició el piloto de 5 minutos ni una observación de 24 horas. No se utilizaron credenciales o datos reales de DVR; el invitado no tiene rutas externas y SSH está limitado a localhost con clave del laboratorio y host verificado.

## Corrección y controles conservados

El OOM anterior quedó identificado en el cifrado CMS sin flujo: OpenSSL acumulaba contenido dentro del cgroup de 192 MiB. La corrección operativa modifica **una sola invocación** de `bounded-backup.cjs`, agregando `-stream`. Se conservan AES-256, destinatario, identidad SQL, rol de respaldo, confirmación, attestation, lock, límites de capacidad, reserva de disco, plazo y permisos. La salida continúa siendo CMS; sus longitudes BER indefinidas son aceptadas por el lector OpenSSL utilizado, como demuestran ambas restauraciones.

El actualizador suma hashing incremental de archivos de 64 KiB, evitando cargar el CMS entero en Node. El decodificador se ejecuta en un cgroup separado, máximo 1 GiB, sin swap, CPU 25%, red privada y filesystem protegido. La restauración conserva el cluster independiente de 384 MiB y los clientes de comparación de 96 MiB; usa cursor de 256 filas, sin truncamiento, OFFSET o muestreo. No se aumentó el límite de RAM ni CPU del respaldo y no se editó el guardián o su política.

La sucesión de tooling valida la fuente antigua exacta, todo el manifiesto instalado, el esquema 020, el release y la única diferencia permitida. Publica un nuevo manifiesto y utiliza la autorización persistente existente para atestarlo. No se falsean hashes antiguos. La aplicación CLI exige un recibo nativo protegido, vigente y vinculado al manifiesto y al instalador; recibos inexistentes, falsos o con permisos inseguros fueron rechazados.

Tooling anterior: `53cf061cd7e37e51dfdf618dbf79e7de54e5900aad26145187e8b63624f1fba0`.

Tooling corregido: `eecbb6d4a9c02556729915bc5065f972a5b5914ccf99062b0e56090c6e7b1840`.

## Volumen y comparación completa

Fixture: 65 sucursales, 63 DVR, 304 canales, 63 sobres AES-GCM ficticios válidos, 1400000 comprobaciones, 68 incidencias, 341 eventos históricos y una notificación. Tamaño físico de origen tras preparar la fixture: 2.475.441.175 bytes, incluyendo versiones de filas previas al vacuum. El volumen supera los 1,37 millones de comprobaciones observados en el precheck previo de producción; no pretende reproducir sus datos exactos ni su distribución de rendimiento.

El origen aislado conserva las agendas ficticias futuras y no consulta DVR. La referencia completa corresponde al estado estable posterior al mantenimiento estático: las 33 tablas se contrastan con ambas restauraciones del mismo CMS. Durante las paradas y arranques se agregan filas legítimas a monitoring_audit; no se confunden con cambios del inventario o pérdida de historial. Se conserva la huella completa de cada estado actual, se verifica byte a byte todo el prefijo histórico respaldado y se contabilizan y hashean separadamente TODAS las nuevas entradas, admitiendo solo runtime_stop/runtime_restart/runtime_restore sin configuraciones de dispositivos. No se excluye la tabla ni se muestrean filas. No se comparó contra producción mientras cambiaba. También se verificaron secuencias, índices, restricciones, funciones, columnas y objetos grandes entre las dos restauraciones.

| Tabla | Filas restauradas | Verificación |
|---|---:|---|
| `public.admin_authorization_audit` | 0 | SHA-256 completo coincidente |
| `public.admin_authorizations` | 0 | SHA-256 completo coincidente |
| `public.admin_sessions` | 0 | SHA-256 completo coincidente |
| `public.branches` | 65 | SHA-256 completo coincidente |
| `public.channel_recording_evidence` | 0 | SHA-256 completo coincidente |
| `public.channel_recording_expectations` | 0 | SHA-256 completo coincidente |
| `public.checks` | 1400000 | SHA-256 completo coincidente |
| `public.device_clock_monitoring` | 63 | SHA-256 completo coincidente |
| `public.device_credentials` | 63 | SHA-256 completo coincidente |
| `public.device_manual_isapi_targets` | 0 | SHA-256 completo coincidente |
| `public.device_monitoring` | 63 | SHA-256 completo coincidente |
| `public.device_onboarding` | 0 | SHA-256 completo coincidente |
| `public.device_recording_monitoring` | 2 | SHA-256 completo coincidente |
| `public.device_registrations` | 0 | SHA-256 completo coincidente |
| `public.device_target_audit` | 0 | SHA-256 completo coincidente |
| `public.device_target_permissions` | 0 | SHA-256 completo coincidente |
| `public.device_target_requests` | 0 | SHA-256 completo coincidente |
| `public.devices` | 63 | SHA-256 completo coincidente |
| `public.dvr_channels` | 304 | SHA-256 completo coincidente |
| `public.dvr_hdd_event_evidence` | 0 | SHA-256 completo coincidente |
| `public.incident_device_cursor` | 0 | SHA-256 completo coincidente |
| `public.incident_evaluations` | 0 | SHA-256 completo coincidente |
| `public.incident_events` | 341 | SHA-256 completo coincidente |
| `public.incident_recording_cursor` | 0 | SHA-256 completo coincidente |
| `public.incident_rules_state` | 0 | SHA-256 completo coincidente |
| `public.incidents` | 68 | SHA-256 completo coincidente |
| `public.monitoring_audit` | 63 | SHA-256 completo coincidente |
| `public.monitoring_control` | 1 | SHA-256 completo coincidente |
| `public.monitoring_executions` | 0 | SHA-256 completo coincidente |
| `public.notification_incident_scope` | 5 | SHA-256 completo coincidente |
| `public.notification_read_audit` | 0 | SHA-256 completo coincidente |
| `public.notifications` | 1 | SHA-256 completo coincidente |
| `public.schema_migrations` | 20 | SHA-256 completo coincidente |

Las credenciales permanecieron cifradas y coinciden byte a byte. Adicionalmente, `CREDENTIAL-READONLY.log` acredita que los 63 sobres ficticios se descifran con su clave de laboratorio y vínculo de destino correctos, usando una transacción de solo lectura, sin mostrar valores ni contactar DVR. No se exportaron claves al proyecto. La preservación de claves externas sigue siendo un requisito separado de recuperación; esta prueba no acredita custodia de claves reales.

## Respaldo, recursos y duración

- CMS completo: **121723962 bytes (116.1 MiB)**.
- SHA-256 del CMS: `0b54f2e4bbca6740b7036648966c82e77421afd12ba5a09fd5337cce3d6c072d`.
- Flujo prepare/respaldo: 115.205 segundos; incluye preflight y espera del servicio.
- Pico RAM que informó systemd para el respaldo terminado: **128.2 MiB**, frente al máximo inalterado de 192 MiB y MemoryHigh de 128 MiB. Resultado success, sin OOM.
- Tiempo CPU del respaldo: 12.767 segundos.
- Restaurar/comparar referencia: 2369.09 segundos; segunda restauración/comparación: 2358.647 segundos.
- Máximo pico de RAM observado en los decodificadores: **442.5 MiB**, bajo límite de 1.024 MiB.

| Cgroup | Pico de kernel observado | Límite | OOM kills |
|---|---:|---:|---:|
| `laplata-backup-stream-full.service` | 512.0 MiB | 512.0 MiB | 0 |
| `la-plata-it-monitor-pilot-backup.service` | 128.2 MiB | 192.0 MiB | 0 |
| `laplata-019020-restore-d6836126d850.service` | 384.0 MiB | 384.0 MiB | 0 |
| `laplata-019020-restore-d6836126d850-decode-snapshot_reference.service` | 442.5 MiB | 1024.0 MiB | 0 |
| `laplata-019020-restore-d6836126d850-decode-snapshot_restored.service` | 397.6 MiB | 1024.0 MiB | 0 |

Los picos de decodificadores y auxiliares se recopilaron cada 0,5 segundos leyendo `memory.peak`; se informa el mayor pico observado mientras existió el cgroup, no una medición continua posterior a su eliminación. Se verificó cero eventos OOM en los grupos observados y éxito de cada pipeline. El pico final del respaldo proviene adicionalmente de systemd. El límite de 512 MiB de la orquestación es exclusivo del laboratorio y sus procesos de pruebas; no cambia los límites del backend, guardián o respaldo.

**Límite explícito:** esta restauración admite archivos CMS de hasta 192 MiB con el presupuesto ensayado de 1 GiB. Un respaldo mayor se rechaza antes de descifrar; no se recortan filas. El presupuesto de creación de respaldos de 8 GiB no equivale a validación de restauración de 8 GiB. Hay que vigilar crecimiento y ensayar otro presupuesto o formato por lotes antes de superar el rango. Las cifras de tiempo son del invitado emulado, con límites de I/O/CPU; no son una predicción de duración en producción.

## Actualización protegida y reversión

1. Manipulación controlada del módulo de respaldo: el guardián rechazó `deployment_integrity_mismatch`; se recuperó automáticamente el tooling anterior, se reatestó mediante el mecanismo existente y volvieron HTTPS y programador.
2. Instalación del hotfix correcto: se modificó solo el módulo declarado, con el nuevo hash de tooling y políticas/unidades intactas.
3. El productor real de respaldo del perfil protegido creó el CMS grande y el verificador completó ambas restauraciones íntegras.
4. El actualizador CAS validó esquema 020, recibo de restauración, integridad, protección de servicios ajenos y manifiesto del paquete. Instaló el backend, verificó HTTPS y reinicio, y ejecutó las regresiones funcionales con un segundo cluster aislado.
5. Una alteración controlada del backend hizo fallar el guardián. El actualizador volvió automáticamente al backend anterior, conservando esquema 020, datos, configuraciones, intervalos y el hotfix de respaldo atestado. HTTPS, programador y guardián quedaron conformes.

El ensayo transaccional que genera los recibos nativos utiliza la API interna del actualizador, como los ensayos anteriores; se comprobó por separado la validación del recibo y el rechazo del CLI sin él. No se presenta como una instalación de producción ejecutada mediante CLI. El estado final del laboratorio es el backend anterior recuperado con tooling corregido. También se ensayaron el rollback específico del tooling y su reinstalación mediante CLI con el recibo nativo auténtico. El rollback del backend conserva el hotfix; retirar el hotfix requiere su acción específica y una comprobación de ausencia de cambios concurrentes.

## Pruebas y evidencia

- Pruebas específicas de respaldo, CMS, presupuestos, plazos, hashing, empaquetado y recibos: **17 aprobadas, 0 fallidas, 0 omitidas**.
- Regresiones funcionales/concurrencia/contrato r5/observador en PostgreSQL 16: **50 aprobadas, 0 fallidas, 0 omitidas**.
- Rechazo real del guardián y dos reversiones automáticas: acreditados por recibos separados, además de las pruebas contadas.
- Datos y configuraciones: comparación completa de 33 tablas y 1400000 comprobaciones; todas las filas respaldadas preservadas. Las nuevas entradas de auditoría del mantenimiento se cuentan y verifican por separado.
- Las suites completas backend/cliente aprobadas previamente se reutilizaron; no se afirma haberlas ejecutado completas nuevamente. No hubo cambios del frontend ni una prueba visual nueva de Windows.

Dos interrupciones del arnés se conservaron y corrigieron sin relajar controles: el primer intento esperaba TAP cuando Node produjo otro reporter (las 16 pruebas habían aprobado); el segundo detectó un `__pycache__` creado por la importación del verificador dentro del staging protegido por un manifiesto de hashes. Se fijó TAP explícito y se deshabilitó la generación de bytecode del arnés. Solo se retiró ese archivo generado del laboratorio, se archivaron los intentos y se volvió a verificar todo el paquete. Las primeras revisiones del ZIP se conservaron; r4 es la ensayada.

Entorno: Ubuntu 24.04.5, Node 24.18.1, PostgreSQL 16.15, systemd 255, cgroups v2, 2 CPU, 3 GiB y disco ext4 aislado. Kernel 6.8 del laboratorio frente a 7.0 observado en producción: no se afirma identidad del kernel. Los límites, guardián y nftables del perfil están activos; no se debilitaron para el ensayo. No se ejecutaron consultas ISAPI.

## Paquete y siguiente decisión

Versión: **6.5.42-backup-stream-20261130-r4**.

ZIP: `la-plata-linux-backup-stream-20261130-r4.zip`.

SHA-256: `e47b3f1bcf6a2a4aae6482971a04fa467a34eac446adde7c5d737a595ddddbbd`.

Manifiesto exterior: `2b6bb98610aa3739515ff68f8e74cc04987baeb427ac4353fa7407622d2dce89`.

Manifiesto CAS: `5d61c9af3d7cf7ffc35359df4e95cec51ac189dd49b9607f0217f2b9a81c3ddc`.

El ZIP se generó reproduciblemente dos veces. No contiene certificados privados, contraseñas, DPAPI, dumps ni datos de la fixture. El ZIP CAS aprobado anterior y el ejecutable Windows r5 conservan sus SHA-256 originales. Ver `PACKAGE.json`, `RESULTADO.json`, `PROCEDIMIENTO.md` y `SHA256SUMS.txt`.

**Preparado para revisión y decisión de instalación, dentro del rango de volumen validado.** Antes de producción: autorización de la ventana del hotfix estático, preflight fresco, recibos nativos auténticos vigentes (24 horas), conservación de archivos originales, capacidad conjunta de memoria y una nueva restauración íntegra del respaldo real que produzca el servicio corregido. No reutilizar el CMS ficticio o su recibo de restauración para acreditar una base real. Los sondeos de 60 segundos, el piloto de 5 minutos y la instalación de producción siguen sin ejecutarse.

## Plazo de restauración, CLI y arranque en frío

La revisión r3 agotó realmente el plazo de 1.800 segundos durante los índices del historial; no hubo OOM y su cluster temporal se eliminó. Se conserva R3-RESTORE-FAILURE.json y R3-EVIDENCE/. La r4 mantiene el plazo de cifrado de 30 minutos y todos los límites de CPU/RAM/I/O; establece 60 minutos por restauración y 3 horas de vida máxima del cluster aislado. No se saltaron índices, restricciones ni filas.

Se verificó adicionalmente la recuperación manual del tooling por CLI y su reinstalación autorizada por un recibo nativo válido (main-CLI-ROLLBACK.json y main-CLI-INSTALL.json). Después de ambas operaciones, todas las filas respaldadas seguían preservadas y las nuevas auditorías se contabilizaron aparte. Finalmente se apagó y arrancó en frío el invitado: boot ID diferente, inicio automático de PostgreSQL/backend, HTTPS, guardián y timers conformes, con todas las configuraciones y filas respaldadas preservadas (main-POST-BOOT.json y main-SOURCE-POSTBOOT.json).

El reinicio del ensayo previo encontró un postmaster.pid antiguo de otra prueba, sin proceso PostgreSQL correspondiente; se verificó su identidad y no se forzó su eliminación. El directorio temporal de la r3 de esta intervención sí había sido eliminado correctamente.

Las ocho regresiones adicionales de referencia y preservación aprobaron sin fallos ni omisiones, incluidas modificación/borrado histórico, omisión de filas, cambio de credenciales y configuración inesperada. Total automatizado de esta etapa: 75 aprobadas (17+50+8). Las pruebas integrales de restauración, manipulación del guardián, CLI y arranque se acreditan adicionalmente con sus recibos.

## Validación del límite de admisión y presupuesto conjunto

Se ensayó además un CMS sintético de 201313706 bytes (192.0 MiB), cercano al límite de admisión192MiB. Cifrado y descifrado completos coinciden en longitud y SHA de contenido, sin dump plano. Pico de cifrado: 128.4 MiB con máximo192MiB/MemoryHigh128MiB; descifrado: 700.1 MiB con máximo1024MiB. Ambos terminaron con status0, sin OOM. El ensayo criptográfico adicional corrió con límites de CPU/I/O durante los índices de la segunda restauración; las duraciones no se interpretan como comparación de velocidad entre dos cargas idénticas.

Los límites del slice permanente del monitor se mantuvieron. Las unidades temporales de restauración y pruebas se ejecutan separadas de ese slice; su consumo NO queda incluido en su límite de768MiB. Antes de producción debe autorizarse y comprobarse el presupuesto adicional de mantenimiento y la suma de memoria disponible, preservando los límites del backend, guardián y respaldo. No se ampliaron esos límites para permitir el arranque.

La referencia inicial del arnés se tomaba antes del mantenimiento estático; se conservaron sus54 filas de auditoría y se verificaron las nueve entradas legítimas posteriores, anteriores al inicio del backup. La referencia consistente de63 filas se contrastó íntegramente contra el respaldo. Los archivos SOURCE-*-FULL.json conservan las huellas de todas las filas actuales; SOURCE-*-SCOPE.json acredita el prefijo histórico intacto y todas las entradas nuevas. Esto corrige la referencia temporal, no el contenido del CMS ni los recibos del actualizador.

## Cierre del laboratorio

Después del arranque en frío se verificó nuevamente la validez de las63 credenciales ficticias en solo lectura. El respaldo quedó terminado con éxito y sin proceso activo; no quedaron procesos de clusters de restauración. Se apagó el invitado ordenadamente y QEMU terminó con código0. Se conservaron discos, versiones, CMS y evidencias. Ver COLD-BOOT-VERIFY.log, final-lab-cleanup.sh.log y LAB-SHUTDOWN-VERIFIED.json. Producción no se contactó ni modificó durante esta etapa. No se realizó push.

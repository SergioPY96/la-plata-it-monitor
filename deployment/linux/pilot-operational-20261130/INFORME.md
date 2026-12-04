# Preparación operativa del piloto 01/03 — 30/11/2026

## Resultado

**Instalación detenida antes de `apply`: el respaldo cifrado obligatorio falla por OOM en su cgroup.** No se reemplazó el backend, no se ejecutaron migraciones y no se activó el piloto. El componente CAS y el observador están ensayados en laboratorio; el observador no está instalado en producción.

La última comprobación directa de producción quedó registrada a las **11:38:19 de Paraguay, 30/11/2026** (14:38:19 UTC). Es una lectura puntual, no una garantía de disponibilidad durante todo el trabajo posterior de laboratorio.

| Elemento | Resultado comprobado |
|---|---|
| Release activo | `20261126T210558Z-ba71ac20` |
| Versión activa | `6.5.42-monitoring-phase1.1`, revisión 36 |
| Esquema | 020; sin migraciones nuevas |
| Backend / guardián | Activo / `ok: true`, sin razones ni advertencias |
| Inventario | 63 DVR y una computadora; 304 canales |
| Sucursal 01 / DVR 5 | 900 segundos; no cambiado |
| Sucursal 03 / DVR 11 | 900 segundos; no cambiado |
| Otras configuraciones | Las 64 configuraciones coinciden con el precheck, incluyendo relojes y grabaciones |
| Windows r5 | Sin actualización ni cambios de perfil, DPAPI o acceso directo |
| Observación del piloto de 24 horas | No iniciada; sin fecha de cierre asignada |

Evidencias: `PRECHECK-VERIFIED.json`, `PRODUCTION-FINAL-READONLY.json`, `INTERVAL-PRESERVATION.json`.

## Acciones ejecutadas en Ubuntu

Se utilizó SSH con host verificado y sudo autorizado. La contraseña se mantuvo solamente en memoria del proceso de autenticación; no se incorporó a archivos, argumentos, informes ni al proyecto. El intermediario expiró y no quedó activo al finalizar.

1. Lecturas de versión, manifiestos, esquema, guardián, configuración de dispositivos, recursos y respaldo. Ubuntu 24.04, Node 24.18.1, PostgreSQL 16.15; kernel de producción `7.0.0-42-generic`.
2. Transferencia SCP del ZIP aprobado; comprobación completa de SHA-256 y manifiesto. Preflight del actualizador protegido aprobado contra el release realmente instalado.
3. Preparación de directorios exclusivos root 0700 y archivos 0600. Copia congelada en `/var/lib/la-plata-it-monitor-pilot/pilot-operational-20261130/candidate.zip`; extracción en `/var/lib/la-plata-it-monitor-pilot/staging/pilot-cas-r1`.
4. Ejecución de `prepare` mediante una unidad temporal propia. Se mantuvo el productor de respaldo original; no se fabricaron recibos ni se omitieron verificaciones. El intento de restauración no llegó a comenzar.
5. Investigación del bloqueo de respaldo. Se verificó que un lock antiguo estaba vacío, protegido, sin proceso propietario ni pg_dump/openssl activos. Se conservó mediante renombrado a `/run/la-plata-it-monitor-pilot/backup.lock.stale-20261129`; se archivó el workspace vacío del primer fallo. Se reintentó una vez el flujo original.
6. El nuevo intento volvió a fallar por OOM. Se conservaron los archivos parciales protegidos y el estado fallido para diagnóstico; no se volvieron a lanzar respaldos ni se retiró el nuevo lock residual. El servicio principal no se detuvo ni reinició.

El directorio operativo contiene `CHANGE-PLAN.json`, `LOCK-RECOVERY.json`, `INITIAL-PREPARATION-RESULT.json` y los resultados del intento. No se instalaron unidades del observador en producción. No hubo consultas nuevas a DVR, escrituras de intervalos ni alteraciones manuales de incidencias o histórico. El monitoreo existente continuó produciendo sus datos normalmente.

## Bloqueo demostrado: respaldo cifrado

El kernel registró a las **11:31:39 de Paraguay** un OOM limitado a `la-plata-it-monitor-pilot-backup.service`, matando `openssl`, el proceso Node y `pg_dump`. El servicio informó `Result=oom-kill`, con pico de cgroup de 201.035.776 bytes, frente a `MemoryMax=192M`. OpenSSL tenía 157.728 KiB de RSS anónimo. No fue falta de espacio: el guardián informó aproximadamente 65,7 GB libres.

El código instalado invoca `openssl cms -encrypt -binary -aes256 -outform DER` sin procesamiento por flujo. El lock antiguo era una consecuencia adicional: una terminación forzada no ejecuta el `finally` que lo retira. Retirar únicamente el lock no resuelve la causa; el reintento lo demostró.

Evidencias: `BACKUP-DIAGNOSIS.json`, `BACKUP-GATES.json`, `BACKUP-OOM-EVIDENCE.json`, `PREPARE-STATUS-04.json`. El último respaldo completo identificado es del 28/11, de 77.506.072 bytes, SHA-256 `35cf37d890c3fdb3741b0d87478e1eb7e9cde821cd93879a26f2597c5f8dc41d`. No sustituye el respaldo previo actualizado requerido. No se afirma haber restaurado este respaldo en esta intervención.

### Investigación y propuesta local

`BACKUP-STREAM-CANDIDATE.patch` propone agregar exclusivamente `-stream` al cifrado. **No fue aplicado al tooling protegido, ni a producción, ni al paquete CAS aprobado.** `BACKUP-STREAM-CANDIDATE.json` registra los hashes de la fuente observada y de la propuesta.

OpenSSL documenta que `-stream` evita almacenar todo el contenido durante el cifrado y genera BER con longitudes indefinidas, incluso con `-outform DER`. Por eso no basta con cambiar una bandera: hay que verificar los lectores y la restauración. Referencia primaria: [OpenSSL 3.0, openssl-cms](https://docs.openssl.org/3.0/man1/openssl-cms/).

Se ejecutaron ensayos sintéticos aislados con claves ficticias del laboratorio:

| Ensayo | Resultado y límite de interpretación |
|---|---|
| Cifrado por flujo, 160 MiB, cgroup 192 MiB | Aprobado; 167.936.438 bytes cifrados, 15 segundos de reloj del laboratorio |
| Descifrado con presupuesto de 192/384 MiB | No completado; presión de memoria y límites de duración. No se considera aprobado |
| Descifrado con presupuesto de 512 MiB | OOM; no aprobado |
| Descifrado separado, máximo 1 GiB, CPU 25% | Aprobado; SHA-256 y longitud de los 167.772.160 bytes originales coinciden; sin dump en texto plano en disco |

Los presupuestos mayores se aplicaron exclusivamente a unidades efímeras del laboratorio, nunca al respaldo de producción. La decodificación mostró que su dimensionamiento debe evaluarse por separado del cifrado. Los ensayos combinados previos de 96/160 MiB conservaron sus fallos; no se utilizaron como aprobaciones. Los intentos sintéticos sin flujo agotaron el plazo en el laboratorio; la evidencia del OOM real proviene del kernel de producción.

`BACKUP-STREAM-LAB.log` conserva los resultados y tiempos del invitado. Este experimento confirma compatibilidad criptográfica del archivo sintético con el lector actual, **no** una restauración PostgreSQL del volumen real, ni una actualización protegida del tooling. La unidad exterior de preparación, limitada a 128 MiB, tampoco quedó validada para una restauración grande: debe revisarse en laboratorio antes de reintentar.

Modificar el archivo protegido directamente invalidaría el manifiesto/atestación del tooling. El hash actual es `53cf061cd7e37e51dfdf618dbf79e7de54e5900aad26145187e8b63624f1fba0`. No se lo editó para forzar el paquete existente.

## Observador operativo y reversión: implementados y ensayados

Archivos principales: `ops.cjs`, `runner.cjs`, `observer.service`, `observer.timer`, `install-observer.py`, `build-observer.cjs`. Reutilizan el observador, las decisiones y el almacenamiento atómico de la preparación anterior.

- Consulta SQL consolidada, `REPEATABLE READ READ ONLY`, timeout SQL de 10 segundos y proceso de 15 segundos, utilizando el rol de respaldo existente sin privilegios de superusuario. No crea pools por trabajo ni roles adicionales.
- Separa retraso respecto del horario programado de duración de ejecución. Recoge cola, leases vencidos, duplicados, conexiones y actividad horaria, sin convertir un intento en lectura válida del DVR.
- Compara configuraciones de todos los dispositivos, incluida la computadora TCP. Solo las dos configuraciones generales seleccionadas pueden variar durante una futura activación.
- HTTPS con CA e identidad verificadas, TLS mínimo 1.2 y destinos/rutas estrictamente enumerados. No consulta ISAPI.
- Preparado e inactivo por defecto. `--once` en estado preparado no envía solicitudes ni modifica datos. La activación exige aprobación root protegida, release coincidente, confirmación explícita e intención persistida antes de los cambios.
- Reversión individual mediante `If-Match` e idempotencia. Ante HTTP 412 conserva el cambio ajeno, registra el conflicto y continúa únicamente con dispositivos cuya versión sigue siendo propia. Reanuda operaciones interrumpidas sin duplicarlas.
- Fallos SQL/HTTPS o huecos de observación se registran como falta de evidencia. No certifica una ventana completa si faltan muestras. La vigilancia de cadencia horaria cuenta intentos del scheduler; no certifica que todos sean lecturas válidas.
- Exclusión con flock dentro de un directorio privado, estado root 0600, límite de registros de 16 MiB y ventana fija de 24 horas. Notificaciones durables en JSON/journal; no hay envío externo configurado.
- Unidad de laboratorio: CPU 5%, RAM 128 MiB, swap 0, 48 tareas, I/O acotado a 5/1 MB/s sobre el dispositivo verificado; sin capacidades, sin acceso a claves AES/TLS privadas o de restauración. Timer detenido y deshabilitado.

**Límite de privilegios declarado:** el adaptador root reutiliza el token administrativo del servidor únicamente en memoria. Ese token no es una credencial backend limitada a dos DVR; la limitación específica se implementa en el adaptador root y su código protegido. No se exporta ni se concede al cliente Dev. Con `-BPF_FRAMEWORK` no se afirma aislamiento IP efectivo por `IPAddressDeny/Allow`; se conserva la lista estricta del transporte y nftables existente, sin cambios.

El instalador exige la versión CAS desplegada antes de instalar en producción. Esa condición no se cumple actualmente, por lo que el observador quedó solo en laboratorio y en el ZIP local. No se inició una observación real de 24 horas ni una reversión automática de producción.

## Pruebas

| Validación | Resultado |
|---|---|
| Suite nativa ampliada Ubuntu/PostgreSQL 16 | **60 aprobadas, 0 fallidas, 0 omitidas**, `NATIVE.log` |
| Instalación y sandbox del observador en laboratorio | Aprobados; preparado, timer inactivo, activación sin aprobación rechazada; `NATIVE-UNIT.log` |
| Manipulación del código / ejecuciones simultáneas | Manipulación rechazada, solapamiento omitido, estado sin cambios, cero solicitudes; `NATIVE-INTEGRITY.log` |
| Reinicio, respuesta HTTP perdida, idempotencia y errores PostgreSQL | Aprobados con datos ficticios |
| Conflicto de otro administrador | DVR conflictivo conservado; otro DVR revertido de forma independiente |
| Ciclo 15→5→15 minutos | Solo en fixtures aislados; no afectó producción |
| Contrato Windows r5 | Cubierto por las pruebas del contrato API; no se actualizó ni abrió una compilación nueva de Windows |
| Cifrado/descifrado sintético grande | Resultado acotado descrito arriba; no reemplaza restauración real |

Se reutilizaron las pruebas de la preparación aprobada: 541 backend aprobadas con 42 omisiones condicionales documentadas, 251 cliente aprobadas con 4 integraciones opcionales omitidas y las pruebas previas de actualización protegida/rollback. **No se presentan como suites completas reejecutadas en esta intervención.** Las 60 nativas incluyen las regresiones de despliegue anteriores y diez comprobaciones operativas adicionales.

Laboratorio: Ubuntu 24.04.5, Node 24.18.1, PostgreSQL 16.15, systemd 255, 2 CPU y 3 GiB; kernel 6.8 frente a 7.0 de producción. Base temporal en puerto 56439, sin rutas a DVR reales. Los resultados no se confunden con pruebas sobre la base operativa.

## Artefactos y procedencia

| Artefacto | SHA-256 |
|---|---|
| `artifacts/la-plata-linux-pilot-cas-20261128-r1-final.zip` — conservado intacto | `5df5d86c2123e122c4631632aa2bb3799ec6ee7bc4af15f7c2223eb355a8b644` |
| Manifiesto del paquete CAS | `398c9d648b2fe0833cfa88c4f6f883d64de718ed09f898029a7f873124b14939` |
| `artifacts/pilot-observer-0103-20261130-r3.zip` — laboratorio, no instalado | `bada4ba9bd913edcb645dfe545f24765e709e37122cf00a98a8cc77c9e8e027c` |
| Manifiesto del observador r3 | `b151c27dfe6cd9f68ecd7e4e56d1b1450ac7f377fb9318089d0ec5b103772827` |

Las revisiones anteriores del observador se conservaron; r3 es la que corresponde a las pruebas finales. `OBSERVER-PACKAGE.json` registra `activationApproved: false`. No se modificaron entregas históricas para conseguir coincidencias de hashes.

## Procedimiento restante y reversión

1. Completar en laboratorio la corrección protegida del productor de respaldo y el dimensionamiento de restauración, manteniendo límites explícitos, cifrado, permisos, custodia y guardián. Validar el volumen real con un respaldo consistente, sin exportar secretos ni comparar contra tablas que sigan cambiando.
2. Preparar la sucesión de manifiestos/atestaciones del tooling y un paquete compatible; ensayar el flujo completo protegido y su reversión. No aplicar el parche suelto a la instalación existente ni falsear los hashes esperados.
3. Revalidar autorización, baseline, certificado y hashes al reanudar. Ejecutar el respaldo actualizado y su prueba de restauración antes de `apply`.
4. Solo con todas esas comprobaciones aprobadas: aplicar CAS, validar backend, guardián, HTTPS, timers y contrato r5; comparar las 64 configuraciones. Conservar ambas sucursales a 900 segundos.
5. Instalar el observador r3 verificado, preparado, detenido y deshabilitado. Comprobar sus lecturas sin activar el marcador ni los cambios de intervalo. Actualizar la línea base del piloto.
6. Entregar el estado preparado y solicitar/recibir la autorización de activación en una etapa posterior. Solo entonces fijar inicio/cierre de las 24 horas y activar los cambios de 01/03; no ampliar a otros DVR.

**Estado de reversión actual:** no hubo cambio de release que revertir. Mantener el backend anterior y sus intervalos; no ejecutar rollback innecesariamente. Conservar staging, copia del paquete, locks archivados, parciales y evidencia del OOM. No habilitar ni arrancar el observador. La unidad temporal de preparación quedó fallida, sin proceso de actualización activo. El servicio de respaldo conserva el fallo como evidencia; la reparación está pendiente y es relevante también para los respaldos automáticos.

Tras una futura instalación aprobada, una falla crítica exige el rollback protegido ya ensayado, sin bajar el esquema 020 ni restaurar destructivamente sobre datos actuales. La reversión de intervalos del piloto seguirá siendo individual y condicional a `If-Match`; un conflicto requiere intervención, nunca sobrescritura.

El laboratorio fue apagado de forma ordenada al finalizar; QEMU terminó con código 0. Se conservaron sus discos y evidencias. `LAB-CLEANUP.log` registra la comprobación previa al apagado. No quedó activo el intermediario local de autenticación SSH.

No se realizó push. No se modificaron Ubuntu global, firewall, Nginx, PostgreSQL de otras aplicaciones, Soporte IT, Windows r5 ni los DVR.

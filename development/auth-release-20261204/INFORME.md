# Autenticación administrativa persistente — candidato de laboratorio

Fecha: 04/12/2026, horario de Paraguay (UTC−03). **No se ha instalado en producción.**

## Resultado y alcance

Se integró un cliente nativo independiente, una única cuenta `soporte.it`, sesiones renovables protegidas con DPAPI, recuperación de un solo uso, reposición cifrada de códigos y el adaptador protegido de transición exacta 020→021. La consulta sin login requiere una identidad de cliente admitida por Ubuntu. No se habilita acceso público a cualquier computadora.

El trabajo está contenido en `development/auth-release-20261204/`; no se reemplazó el ejecutable ni el acceso directo Windows r5. El laboratorio usa un disco derivado independiente, red QEMU restringida y SSH únicamente en `127.0.0.1:22442`. No se contactó al servidor operativo ni a DVR reales durante estos ensayos.

La restauración completa posterior a 021 terminó satisfactoriamente el 04/12 a las **16:24:14 de Paraguay**. El fallo de integridad posterior quedó detectado por el guardián con el motivo exacto `deployment_integrity_mismatch`. Los recibos finales, no esta descripción del procedimiento, determinan el resultado de la reversión. Véase el apartado de cierre al final del informe.

## Artefactos sellados

| Artefacto | Identidad / SHA-256 |
|---|---|
| Backend candidato | `6.5.42-auth.20261204.11` |
| Manifiesto exacto | `49f8ec6c67a41f6b09b5aa4e33225dfa15808acd25a78ec5195303ea8a423d79` |
| `la-plata-auth-020-021-lab-r11.tar` | `9845b191d383433649c31d33f8012ec9a99b1131f2e7ad8eed5ed50ae2ec65e2` |
| Segunda exportación reproducible | Mismo SHA-256; 5.857.280 bytes en ambas |
| `LaPlataITMonitor-auth-candidate.exe` | `e5e5c878b875e7895767eab3b15fc1b7ebe132036c66c85b22fa11d07b30deb1` |
| Migración original 021 | `e0ea9bb25474f08017543d8bc55441b5ba8bd97c5a03fda6e3e8f3de676ede03` |

El paquete está vinculado al laboratorio y declara `productionApproved:false`. No es un instalador que deba copiarse directamente al servidor operativo. La identidad Windows es `com.laplata.itmonitor.authcandidate`, independiente de producción. Las exportaciones anteriores r6/r9 y los discos de ensayos intermedios se conservaron para trazabilidad; no son el candidato final.

## Componentes y protecciones

- `native/src/auth_native.rs` y `main.rs`: HTTPS nativo WinHTTP, certificado de cliente, DPAPI CurrentUser, vinculación a servidor/instalación, renovación y cierre de sesión. El renderer no recibe tokens y la contraseña no se persiste. El cierre offline deja una marca durable que bloquea administración hasta procesar la revocación pendiente.
- `frontend/`, `recovery-ui.js`: integración con los módulos habituales; formulario dentro de Administración, oculto con sesión válida; lectura sin login administrativo. No se modificó el frontend canónico de producción.
- `linux/runtime-adapter.mjs`, `client-admission.mjs`, `stored-data-permission.mjs`: autorización comprobada por el servidor; un lector no puede promoverse a administrador ni reutilizar un bearer administrativo. El certificado de producción no habilita el nuevo login desde el origen Dev. CORS continúa siendo una barrera adicional, no un permiso.
- `linux/migrate-worker.mjs`: ledger y checksums exactos de origen, migración original 021 y permisos mínimos. En PostgreSQL 16 las membresías necesarias especifican `INHERIT TRUE`, `SET FALSE`, `ADMIN FALSE`, sin habilitar login en los roles técnicos ni conceder pertenencia al propietario.
- `linux/provision-cli.cjs`: root, TTY y guardián obligatorios; cuenta única, contraseña sin eco, sobre CMS, escritura durable, preparación deshabilitada y activación únicamente después del acuse de custodia. No hay alta de usuarios por HTTP ni contraseña predeterminada. `resume` solo termina una publicación cifrada idéntica, no regenera códigos ante discrepancias.
- `linux/update.cjs`, `protected-context.cjs`: manifiesto externo fijado, contenido exacto, permisos y procedencia, atestaciones, restauración completa previa, lock común y mantenimiento del guardián. La reversión conserva 021 y la base actual. Se espera un respaldo activo antes de detener el servicio; no se mata para quitar su lock.
- `linux/auth-maintenance.mjs`: mantenimiento acotado de sesiones y pruebas expiradas sobre el pool existente, sin eliminar incidentes, historial ni auditoría. No se instala un segundo programador.

El backend mantiene el pool existente y reserva el margen previsto para el guardián; no abre un pool por trabajo ni se aumentó `max_connections`. El mecanismo anterior permanece disponible en el servidor y mediante el cliente r5 durante la transición; no se copió su DPAPI al candidato.

## Pruebas completadas

No se suman suites superpuestas para producir un total artificial. Los recibos y logs están en este directorio y `linux/`.

| Validación | Aprobadas | Fallidas | Omitidas / alcance |
|---|---:|---:|---|
| Suite backend completa (`BACKEND.log`) | 541 | 0 | 42 integraciones optativas, detalladas en `OMISIONES.md` |
| Suite cliente completa (`DESKTOP.log`) | 299 | 0 | 4 integraciones de navegador/PG optativas |
| Rust nativo (`NATIVE-FINAL.log`) | 4 | 0 | Las repeticiones del driver no se cuentan como casos nuevos |
| WinHTTP/DPAPI + Tauri, fixture Windows PostgreSQL 18 | 13 | 0 | `WINDOWS-NATIVE-RESULT.json`; no acredita PostgreSQL 16 |
| Puente nativo Windows → Ubuntu/PostgreSQL 16 | 9 | 0 | `UBUNTU-NATIVE-BRIDGE.json`, candidato r11 |
| Interfaz Tauri real → Ubuntu/PostgreSQL 16 | 6 | 0 | `TAURI-UBUNTU-RESULT.json`, captura `TAURI-UBUNTU.png` |
| Autorización heredada durante recuperación/logout nuevos | 4 | 0 | `LEGACY-r11-transition.json`, credenciales ficticias |
| Coordinación de backup + hash streaming, unitarias | 9 | 0 | `UPDATER-FINAL.log` |
| Membresías SQL reales PostgreSQL 16 | 6 | 0 | `linux/test-membership.sh.log` |
| Permisos del lector almacenado | 6 | 0 | `linux/test-reader-permission.sh.log` |
| Política de admisión y orígenes | 8 | 0 | `CLIENT-ISOLATION.log` |
| HTTPS protegido y denegaciones | 6 | 0 | `HTTP-ISOLATION-RESULT.json` |
| Router real con TLS y política Dev autorizada en fixture aislado | 6 | 0 | `ROUTER-TLS-ISOLATION.json` |
| Consultas almacenadas sin login administrativo | 13 | 0 | `STORED-VIEWER-RESULT.json`; reloj incluido, configuración administrativa denegada |
| Mantenimiento de metadatos de autenticación, PG16 | 4 | 0 | `linux/test-maintenance.sh.log` |
| Controles negativos del paquete y atestaciones | 9 | 0 | `linux/run-negatives.sh.log` |

Las pruebas de admisión protegida distinguen dos cosas: el CORS original del laboratorio ya rechaza Dev; un fixture TLS separado permite ese origen para verificar además las denegaciones del nuevo sistema. No se modificó la lista CORS real ni se comprobó su configuración operativa.

El núcleo de autenticación conserva además 16 pruebas PostgreSQL 16 aprobadas del candidato previo (`../auth-production-20261204/LINUX-RESULT.json`), reutilizadas porque ese núcleo no cambió; los adaptadores nuevos se probaron aparte. No se presentan como una ejecución nueva de las 42 integraciones omitidas.

## Datos, respaldo y restauración

El laboratorio usa Ubuntu 24.04.5, Node 24.18.1 y PostgreSQL 16.15, cgroups v2 y LVM. La base sintética tiene 63 DVR, 304 canales y 1.400.000 checks; no son nuevas lecturas de equipos reales.

La restauración previa 020 comparó **33 tablas y 1.401.146 filas**, todas, mediante dos restauraciones del mismo respaldo CMS. La referencia es ese mismo estado consistente, no la base viva posterior. Se comparan también columnas, restricciones, índices, funciones y secuencias.

- Cifrado previo SHA-256: `c74eff0334d2743ab180e0a67235b62f829892b6a67c09d40924ec30503f45b0`.
- Recibo completo SHA-256: `0c08187e272e33aa1cfefc728107af01d94dc7f74e8504c6ff2a91f356d306a9`.
- Lectura por cursores de 256 filas, bloques de 64 KiB; sin muestreo ni límite de 100.000.
- Clúster temporal independiente, sin TCP y con red privada; backend apagado en la restauración, cero solicitudes DVR.
- Límites originales: comparación 96 MiB, PostgreSQL temporal 384 MiB/CPU 25 %, decodificador 1 GiB. El recibo previo registra cero `oom_kill`; la presión del límite de memoria se conserva en la evidencia, no se oculta.
- La comprobación de la migración sobre las 33 tablas originales verificó **1.401.147 filas**; incluye un nuevo registro de auditoría anterior a la migración. No debe confundirse con pérdida o discrepancia respecto del respaldo anterior: son estados de instantes distintos y cada comparación usa su propia referencia.
- El respaldo posterior 021 terminó con pico observado de **134.447.104 bytes**, inferior al límite de 192 MiB del servicio.

La restauración posterior comprobó **44 tablas y 1.401.221 filas**, incluyendo las once tablas `monitor_auth`: cuenta, custodia inicial, códigos/batches, sesiones, renovación usada, pruebas, límites, concesiones, vinculación y auditoría. Se compararon las dos restauraciones completas en 2.380,290 y 2.382,178 segundos; las huellas globales coincidieron: `98b4ffc7e4a58755996bb7a5f47e828ca7e028f44acdee70657620d87eb82cdb`. No hubo OOM ni procesos terminados por OOM. La memoria del PostgreSQL temporal alcanzó el límite de 384 MiB y produjo presión de reclaim, registrada íntegramente en el recibo; no se amplió la cuota ni se ocultó esa presión.

- Cifrado 021: `219dac78e2867b24a72622ab7a4b8d220f33e5a5b690a83b4be229f3f255bb5e`.
- Recibo completo 021: `8ce1f1d890c7ed0d8e2ed1ed769b170977ff4f623f5612004296110ba75ef557`.
- Evidencia: `LINUX-EVIDENCE-r11-restored.json`, `POST-RESTORE-VERIFIED.json` y `post21/RESTORE-VERIFIED.json` dentro del conjunto exportado. El clúster temporal se retiró después de la comparación. No se arrancó el backend contra datos históricos restaurados.

## Fallos encontrados y correcciones

1. Copias con propietario de laboratorio: el guardián las rechazó. Se fijó publicación root y staging fuera del árbol protegido; no se relajaron permisos.
2. Hash del cifrado cargado completo en RAM: se sustituyó por streaming con `O_NOFOLLOW` y cierre garantizado. No se elevó el límite del controlador para encubrir el problema.
3. Membresía de roles con `NOINHERIT`: reproducida en PG16; se corrigió la herencia de la relación específica, manteniendo el rol global restringido.
4. Trabajador PostgreSQL sin acceso a la atestación/root: se pasa un descriptor de lectura ya abierto y solo el destinatario público por stdin; no se abre el directorio privado al trabajador.
5. Publicación interrumpida del recibo de custodia: fsync de archivo/directorio y reconciliación de un `.next` idéntico; discrepancias bloquean.
6. Cancelar un respaldo activo dejaba un lock y cifrado parcial: el actualizador ahora espera su finalización y rechaza un estado fallido/residual. No retira locks automáticamente.
7. PKI ficticia sin el SAN de la dirección local del servicio: se corrigió el certificado del laboratorio, conservando validación TLS completa. No se reemplazaron certificados reales.
8. Separación Dev/producción: restricciones adicionales en la admisión del cliente y en los permisos del lector, con pruebas HTTP/IPC y TLS.
9. Exportación: el detector confundía un encabezado PEM citado en documentación con una clave. Ahora rechaza bloques privados completos; no hay claves privadas en el paquete exportado.

Las revisiones fallidas, canceladas y sus discos se conservaron. Los errores de los primeros ensayos de interfaz y los selectores del harness se distinguen de los resultados finales; no se alteraron las reglas de seguridad para obtener aprobación.

## Producción, limpieza y pendientes

Producción comprobada por hash local: `6.5.42-visual-20261127-r5`, ejecutable SHA-256 `619776f532b009a4359c467cd35e4337cd430ceb19f084e2033785f3c8dcf3fc`, acceso directo SHA-256 `35861d70c12f9892944200d8bc6f2aa3ad13449ca5b2f4f48f288bcabf8590b9`. No se leyó ni copió DPAPI de producción.

La CA temporal `LaPlataNativeCandidateLab` y el certificado cliente de prueba se retiraron del almacén Windows; `CERTIFICATE-CLEANUP.json` registra ambos ausentes y la eliminación solicitada de la clave privada asociada. La confianza de producción no fue objetivo de la limpieza.

Antes de una instalación operativa faltan una vinculación y preflight del host real autorizados, PKI de clientes, custodia verificable real y autorización de despliegue. No hay cuenta `soporte.it` creada por este trabajo en producción. Las contraseñas y códigos usados fueron ficticios, temporales y no se publican.

Se mantienen pendientes las pruebas físicas de reinicio de Windows y segunda PC, expresamente diferidas por el usuario. Cerrar/reabrir Tauri con DPAPI sí se ensayó.

Una restauración histórica de autenticación puede reintroducir códigos usados o sesiones revocadas después del backup. Se requiere un procedimiento protegido de revocación/rotación antes de exponer una recuperación real de desastre; las restauraciones offline de este ensayo no lo sustituyen. Tampoco se acredita cada punto posible de corte eléctrico durante la publicación. Estas limitaciones impiden declarar la instalación operativa completamente aprobada sin revisión adicional.

El procedimiento de alta inicial, instalación y reversión está en `PROCEDIMIENTO.md`. No retirar el mecanismo heredado hasta verificar acceso y recuperación reales del nuevo sistema.

La independencia del mecanismo anterior también implica un riesgo operativo: recuperar la contraseña nueva no revoca una concesión antigua comprometida. Durante la transición deben revisarse y revocarse ambas autorizaciones cuando corresponda; la recuperación nueva no debe anunciarse como revocación universal.

## Cierre integral con guardián activo

La alteración deliberada se hizo exclusivamente sobre un archivo declarado del release desechable del laboratorio. El guardián rechazó su integridad el **04/12 a las 16:24:23, Paraguay**, con `deployment_integrity_mismatch`. El manejador real de fallo del actualizador recuperó el runtime anterior con 021 retenida. A las **16:24:42** el resultado integral acreditó guardián correcto, HTTPS validado y programador activo. Los aproximadamente 19,4 segundos entre ambos recibos son un intervalo entre comprobaciones, no una medición continua de indisponibilidad.

Después de la recuperación se probaron las tres operaciones del contrato heredado: emisión de sesión corta con la concesión ficticia anterior, permiso administrativo y listado de inventario. Las tres aprobaron. La concesión anterior también había sobrevivido a la recuperación y al logout del nuevo sistema durante el ensayo del candidato.

La evidencia nativa final se generó **después** de esos resultados, vinculada al hash del instalador y del manifiesto exactos, root/0600 y con referencias hash de los recibos Ubuntu y Windows. Con ella se ejecutó y aprobó la **CLI protegida de reversión**, incluyendo su lock y sus verificaciones; no se sustituyó por una llamada sin atestación. Se conservaron la cuenta de laboratorio, las 63 entradas de DVR, 304 canales, 1.400.000 checks, 68 incidencias y 341 eventos históricos; las configuraciones e intervalos coincidieron con el estado previo.

Evidencia: `LINUX-EVIDENCE-r11-final.json`, `LEGACY-r11-rollback.json` y `FINALIZATION.log`. Las pruebas de lectura de la interfaz y del contrato heredado no ejecutaron diagnósticos manuales.

## CLI exacta, segundo disco y arranque completo

Se conservó apagado el primer disco validado en `%LOCALAPPDATA%\LaPlataMonitorLabs\updater019020-authrelease-r11-validated`. Después se creó otro disco derivado limpio del mismo esquema 020 y se importó **el tar r11 exportado**, verificando su SHA-256, todos sus archivos y el pin del manifiesto. No se reconstruyó ni se modificó el payload para este segundo ensayo.

Con la evidencia nativa del ensayo completo se ejecutó el comando público `apply` del actualizador protegido, incluyendo precondiciones, atestaciones y lock. A las **16:31:23 de Paraguay** quedó aprobado con 021, guardián, HTTPS y programador. Tras esperar el respaldo activo se apagó y encendió la VM: el identificador de arranque cambió, el mismo release arrancó automáticamente y a las **16:35:07** estaban backend, red propia, temporizadores de guardián y backup activos/habilitados, con HTTPS validado e intervalos idénticos.

La reversión protegida del segundo disco quedó comprobada a las **16:36:00**. Se repitieron y aprobaron las tres comprobaciones de compatibilidad heredada. El estado posterior mantuvo 63 DVR, 304 canales, 1.400.000 checks, 68 incidencias y 341 eventos históricos, con guardián, HTTPS y programador correctos. Evidencias: `LINUX-EVIDENCE-r11-cli.json`, `LEGACY-r11-cli-rollback.json`, `linux/check-cold-boot.sh.log` y `linux/final-state.sh.log`.

El segundo disco se dejó deliberadamente sin aprovisionar la cuenta, demostrando también que instalar 021 no crea una contraseña ni habilita administración automáticamente. Su contador de cuentas 0 corresponde a ese disco nuevo; la cuenta 1, su recuperación y el respaldo/restauración de autenticación pertenecen al primer disco conservado. No se restauró una base encima de la otra.

La prueba nativa adicional de superposición de backup observó realmente el servicio activo y esperó **111,48 segundos**, con pico de **134.393.856 bytes**, finalización satisfactoria y lock retirado por el propio respaldo. No lo canceló. El recibo inicial `BACKUP-QUIESCENCE.json` había tardado 0,016 segundos y no acreditaba superposición; por eso no se utilizó para concluir esa propiedad. La evidencia válida es `BACKUP-OVERLAP-VERIFIED.json` dentro de `LINUX-EVIDENCE-r11-with-overlap.json`.

El instalador sellado tiene SHA-256 `4cec9d2d80d65c12ed75e08cff8fe572a67827a1da37d499155bfd66ebac86ae`. La verificación independiente del tar leyó los 925 archivos sin extraerlos: `PUBLIC-PACKAGE-VERIFIED.json`.

## Estado al terminar

Laboratorio apagado de forma controlada, esperando primero el respaldo activo. No quedan listeners de laboratorio en 22442, 29444, 29447 ni 29448, ni procesos del candidato/driver Windows de este ensayo. Se conservaron los discos y artefactos anteriores.

A las **16:38:16 de Paraguay** se verificó la limpieza: CA y certificado cliente temporales ausentes, cuatro archivos PEM de claves ficticias y el tar privado de fixtures retirados de la carpeta temporal exacta. Los discos aislados conservan sus datos ficticios para trazabilidad; no contienen credenciales de este trabajo entregadas a producción. No se forzó la eliminación de carpetas antiguas o respaldos. `FINAL-CLEANUP.json` acredita que el ejecutable r5 y su acceso directo mantienen sus hashes y que no se leyó ni copió DPAPI de producción.

El resultado es un **candidato validado en laboratorio**, con instalación por CLI, arranque completo, restauración íntegra, fallo de guardián y reversión demostrados. No equivale a autorización ni instalación en el host real. Permanecen los requisitos operativos y las limitaciones de recuperación de desastre descritos arriba; antes de producción deben resolverse la vinculación/PKI reales, la custodia verificable y el procedimiento de invalidación tras restaurar autenticación histórica. Los ensayos físicos Windows/segunda PC siguen diferidos.

Capturas: `TAURI-UBUNTU.png` (sesión nativa contra Ubuntu, Diagnósticos sin equipo seleccionado) y `NATIVE-TAURI.png` (fixture nativo Windows). Son datos aislados, no lecturas actuales del servidor operativo.

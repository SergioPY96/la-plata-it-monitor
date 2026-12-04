# Autenticación persistente — Etapa 4 de validación

Fecha: 02/12/2026, horario de Paraguay. Solo desarrollo y laboratorios aislados.

## Conclusión

La compatibilidad funcional quedó comprobada en **Ubuntu 24.04.5 LTS, Node 24.18.1 y PostgreSQL 16.15**, mediante un laboratorio local QEMU con disco derivado y red restringida. La suite Linux terminó con **14 pruebas aprobadas, 0 fallidas y 0 omitidas**; incluye su prueba contenedora de Node y trece casos.

El lector autorizado accede a información guardada sin contraseña administrativa; las escrituras requieren autenticación administrativa validada por el servidor. Se comprobaron sesiones, renovación concurrente, revocación, recuperación, permisos SQL y continuidad del mecanismo anterior. También se reinició realmente el **clúster PostgreSQL 16 temporal**, comprobando rechazo de escrituras durante su caída y conservación de la sesión al volver.

**El reinicio físico de Windows y la segunda PC siguen pendientes.** El usuario confirmó que todavía no hay equipos disponibles. No se sustituyen esas validaciones por cerrar/reabrir Tauri, dos identificadores de instalación o un archivo de evidencia. El despliegue continúa sin autorizar técnicamente hasta completar las verificaciones pendientes.

## Entorno utilizado y aislamiento

| Elemento | Evidencia / alcance |
| --- | --- |
| Candidato | Etapa 3 `persistent-auth-stage3-20261202-r1`, manifiesto verificado antes y después. |
| Ubuntu | 24.04.5 LTS, huésped `monitor-phase11-lab`, virtualización QEMU/TCG. |
| Node | v24.18.1 dentro de Ubuntu. |
| PostgreSQL | 16.15, clúster nuevo bajo `/var/tmp/laplata-auth4-*`, solo `127.0.0.1:25464`. |
| Base | `laplata_auth_modules`; el test verifica `current_database()` y `data_directory`. |
| Conexión SQL del fixture | `trust` exclusivamente en el clúster temporal loopback sin puerto externo; no se modificó `pg_hba.conf` existente. No sustituye el ensayo de credenciales/HBA del perfil protegido. |
| Código | Fuentes, veinte migraciones originales, dependencias y candidatos SQL transferidos por lista explícita; SHA-256 verificado. No se transfirió `.env`. |
| Red | QEMU `restrict=on`; único reenvío al anfitrión: SSH de laboratorio `127.0.0.1:22442`. PostgreSQL y backend de prueba no se publicaron en la red corporativa. |
| Identidad SSH | Clave y host key del laboratorio existente; no se utilizó acceso al servidor operativo. |
| Datos | 65 sucursales y un DVR ficticios, una comprobación guardada; sin inventario ni credenciales reales. |
| Servicios previos del huésped | Backend y guardián antiguos inactivos al comienzo. No se activaron. Se conservó el PostgreSQL previo del huésped; el ensayo usó otro clúster. |

El laboratorio fue apagado ordenadamente al terminar. El clúster temporal quedó detenido, el proceso QEMU terminó con código 0 y desapareció el listener de SSH local. Los discos y carpetas temporales se conservan; no se forzó su eliminación.

## Validación Linux/PostgreSQL 16

| Caso | Resultado |
| --- | --- |
| Roles runtime, lector y controlador sin superusuario | Aprobado; lector sin acceso a cuentas/credenciales ni UPDATE; runtime sin modificación directa de políticas de destino; controlador sin credenciales. |
| Panel, sucursales, inventario, diagnósticos guardados, historial, alertas y notificaciones | GET permitidos al lector sin login administrativo. `inventory/access` informa lectura y `write_enabled=false`. |
| Escrituras, diagnósticos manuales y creación de sesiones administrativas con lector | Rechazados desde el servidor; no se ejecuta ISAPI. |
| Admisión | El contexto no autorizado no puede obtener lector ni usar uno válido. Se rechazan HTTP, origen ajeno, cabeceras de reenvío y certificado no confiable. |
| Inicio administrativo | Contraseña validada por el servidor; edición de un dispositivo ficticio permitida. Token inventado rechazado. El contexto exclusivamente lector no puede elevar privilegios ni con contraseña correcta. |
| Renovación | Dos solicitudes concurrentes con la misma operación reciben el mismo sucesor; ACK correcto; recreación del servicio conserva la concesión. |
| Revocación | Cerrar una concesión impide usar su sesión sin revocar otra instalación independiente. No equivale a probar dos PCs físicas. |
| Función real de destinos | Contrato nuevo ejecutado en PostgreSQL 16; sesión lectora, emisor incorrecto y prueba crítica ausente rechazados; solicitud válida e idempotencia aprobadas. El controlador consulta la validez del actor. |
| Caducidad | Sesión corta vencida no autoriza escritura aunque exista material renovable. |
| Recuperación | Código de un uso; cambio de contraseña, revocación de concesiones nuevas anteriores, rechazo de renovación vieja y código consumido, login nuevo satisfactorio. Solicitud de destino pendiente pierde su actor válido. |
| Reinicio real de PostgreSQL temporal | Escritura bloqueada con HTTP 503 durante la caída. Al reiniciar el mismo clúster, sesión y permisos se conservan. |
| Respaldo legacy | Una concesión ficticia anterior renueva su sesión y conserva permisos administrativos. El lector no recibe la clave privilegiada. |
| Datos y monitoreo | Una comprobación antes y después, cero ejecuciones del programador y cero solicitudes a dispositivos. No se inició monitoreo. |

Se ejecutó la lógica y SQL reales del candidato, no una base en memoria. Los transportes DVR se sustituyeron por una función que falla y contabiliza cualquier intento. La autoridad y comprobación de seguridad de destinos son fixtures explícitos de laboratorio. **Esto no es el ensayo del guardián Linux activo ni del actualizador protegido.**

Los tiempos de transacción y bloqueo del servicio candidato no se relajaron. El cliente del ensayo Linux admite 30 segundos por solicitud para tolerar la emulación; no cambia el timeout del cliente instalado ni las políticas del guardián. `LINUX-METRICS.json` registra un hash scrypt de 3.592 ms y aproximadamente 42 segundos para la suite completa. Son tiempos de este emulador, no una estimación de p95 o capacidad del servidor operativo.

Durante la preparación se corrigió el grupo del directorio padre privado del clúster: propietario de laboratorio y grupo `postgres`, modo 0750, para permitir al proceso PostgreSQL atravesarlo. Las claves TLS ficticias permanecen 0600. Se repitió el ensayo completo con el script corregido y sin intervención adicional; ese es el resultado definitivo recopilado. No se alteraron permisos del sistema operativo de producción.

## Regresiones y Windows/Tauri

| Suite ejecutada en esta etapa | Aprobadas | Fallidas | Omitidas |
| --- | ---: | ---: | ---: |
| Backend completo en Windows/Node 22 | 541 | 0 | 42 |
| Cliente completo | 264 | 0 | 4 |
| Rust/Windows nativo | 6 | 0 | 0 |
| Tauri completo y SQL local PostgreSQL 18 | 9 | 0 | 0 |
| Compatibilidad funcional Ubuntu/PostgreSQL 16 | 14 | 0 | 0 |
| Control negativo del checkpoint de arranque | 1 | 0 | 0 |

Las omisiones existentes corresponden a integraciones optativas y escenarios no habilitados en esta ejecución. No se desactivaron verificaciones para obtener aprobación. La suite completa de backend de Windows no debe presentarse como suite completa nativa de Ubuntu: la validación específica de autenticación en Ubuntu es la fila de 14 pruebas.

Tauri utilizó el ejecutable independiente de laboratorio de la etapa 3, verificado por hash, y una copia idéntica del host/backend para guardar evidencias de esta etapa sin sobrescribir el manifiesto anterior. La prueba recorrió los módulos, consultó diagnósticos/historial, conservó el DVR seleccionado al iniciar sesión, editó un registro simulado, cerró y reabrió el proceso con auto login, cerró sesión, rechazó escritura sin autorización y probó recuperación desde el formulario. El perfil y la bóveda son ficticios e independientes; no se copiaron archivos DPAPI reales.

Las seis pruebas Rust incluyen aislamiento de Dev, rutas lectoras, vinculación al servidor y un round-trip DPAPI con bytes ficticios. **Ni eso ni el auto login después de cerrar un proceso prueban un reinicio de Windows.**

## Preparación de las pruebas físicas

`manual/PLAN-FISICO.md` define requisitos, casos de reinicio con/sin red, restablecimiento del backend de laboratorio, nueva PC, revocación independiente, recuperación y cambio de usuario Windows. No existe equipo disponible para ejecutarlos ahora.

`manual/Checkpoint-Boot.ps1` registra el inicio real del sistema y una identidad de máquina anonimizada por caso. No reinicia Windows, no instala tareas y no lee autorizaciones. Se probó que dos ejecuciones en el mismo arranque devuelven **pendiente, código 2**, y nunca aprueban el reinicio. Un cambio de arranque tampoco aprobará por sí solo DPAPI, TLS o auto login.

El orquestador actual limpia el perfil ficticio al finalizar. Para una prueba física hace falta preparar un modo de laboratorio duradero con estado, clave de envoltura y transporte estables. Para PC2 hace falta además un trayecto aprobado hacia ese mismo backend aislado; el host actual acepta solamente HTTPS loopback. El plan contempla túneles independientes con origen estable y CA pública verificada, sin abrir ni usar producción. Estas condiciones están pendientes, no se declaran implementadas.

## Seguridad, riesgos y pendientes

1. **Guardián y distribución protegida:** falta el ensayo integral con el perfil Linux activo, recursos efectivos, atestaciones, instalación/reversión y nueva migración aditiva. No se modificó el guardián ni se creó una excepción para el candidato.
2. **Admisión de clientes reales:** se verificó el contrato de política del servidor en fixtures autorizados/denegados. Falta provisionar y verificar su política corporativa definitiva. `client_id` identifica una instalación; no es por sí mismo una prueba de admisión.
3. **SQL de instalación:** `lab-roles.sql` es un fixture, no un instalador. Los ensayos completan sus permisos mediante REVOKE explícito de tablas sensibles al lector. La migración de producción deberá consolidar esas restricciones y probarlas por sí sola; no copiar parcialmente el fixture como política definitiva.
4. **Físico:** reinicio real, arranque sin red, segunda PC y cambio de usuario Windows no ejecutados. Ningún DPAPI debe trasladarse entre equipos.
5. **Recuperación operativa:** faltan aprovisionamiento inicial definitivo, custodia externa y rotación de códigos/clave de envoltura, retención de sesiones/auditoría y restauración sin reactivar material revocado.
6. **Convivencia legacy:** recuperar la contraseña nueva no revoca automáticamente las concesiones independientes anteriores. Ante una PC comprometida deben revocarse ambas autoridades por sus procedimientos correspondientes. Se conservó el respaldo anterior tal como se solicitó.
7. **Rendimiento:** el éxito funcional bajo emulación no acredita el tiempo de respuesta bajo CPU/RAM/cgroups del perfil protegido de producción; no ajustar límites ni timeouts basándose solo en esta corrida.

**Decisión: compatibilidad funcional Ubuntu 24.04/PostgreSQL 16 aprobada para el candidato de laboratorio; despliegue productivo pendiente de las validaciones anteriores.**

No hubo conexión a `10.0.111.140`, actualización de Ubuntu operativo, modificación de PostgreSQL productivo, credenciales/autorizaciones reales, cliente instalado, accesos directos, intervalos, incidencias, DVR ni monitoreo. No se hizo push.

## Evidencias y reproducción

- `INPUT.json` y `SUPPLEMENTAL-INPUT.json`: archivo transferido y fuentes finales verificadas por SHA-256.
- `LINUX.log`, `LINUX-METRICS.json`, `LINUX-EXIT.json`: ejecución Ubuntu/PostgreSQL 16 y apagado del clúster.
- `REGRESSIONS.json`, `BACKEND.log`, `DESKTOP.log`, `NATIVE.json`: regresiones y hashes del mecanismo anterior.
- `RESULTADO.json`, `TESTS.log`, `MODULES.json`, `captures/`: ensayo Windows/Tauri con datos ficticios.
- `BOOT-CHECKPOINT.json`, `manual/`: control de arranque y procedimiento físico pendiente.
- `DELIVERY.json`, `MANIFEST.json`, `SHA256SUMS.txt`: resumen e integridad.

Reproducción Linux: verificar el manifiesto de etapa 3; iniciar exclusivamente la instancia `updater019020-auth4` con el lanzador local existente. Para una fuente nueva usar `linux/transfer.cjs`; en el disco derivado ya preparado usar `linux/control.cjs update`. Ejecutar `linux/run.sh` por el SSH de laboratorio fijado en `127.0.0.1:22442`, recopilar con `linux/control.cjs collect` y apagar con `linux/control.cjs shutdown`. Los scripts verifican huésped, virtualización, puerto y directorios. No apuntan al Ubuntu operativo.

Las suites Windows pueden repetirse con `node development/persistent-auth-stage4-20261202/test/regressions.cjs`, `test/native.cjs` y `test/run-lab.cjs` desde la raíz, usando su ruta completa correspondiente. `test/run-lab.cjs` crea y detiene un clúster PostgreSQL 18 temporal propio; no es el ensayo Linux ni el de reinicio físico.

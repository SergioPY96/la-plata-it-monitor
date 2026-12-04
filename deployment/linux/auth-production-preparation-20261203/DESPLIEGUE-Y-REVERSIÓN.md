# Plan de instalación y reversión, pendiente de autorización

**No ejecutar en producción todavía.** No existe aún un paquete instalable de este cambio ni una CLI de migración/provisión aprobada. No usar los comandos CAS antiguos con un manifiesto nuevo ni `npm run db:migrate` para saltarse el actualizador protegido.

## A. Completar el candidato, fuera de producción

1. Integrar servicio/router y controles de lectura/escritura en el backend normal, con configuración explícita del perfil. No importar `laboratoryApplication`, transportes simulados, permisos de laboratorio o el cambio de dotenv del fixture.
2. Crear una migración candidata exacta desde el esquema verificado. Si el origen sigue siendo 020, proponer **021** para auth/roles/actores; conservar 001–020 byte a byte. Consolidar `monitor_auth`, sesiones/códigos/pruebas/auditoría, binding de servidor y funciones de destinos. Revisar CREATE/ALTER/REPLACE, locks, propietarios, `search_path`, REVOKE de PUBLIC y ACL.
3. Runtime sin superusuario/CREATEDB/CREATEROLE/BYPASSRLS ni permisos de alta inicial. Lector sin acceso a hashes, códigos, credenciales DVR, grants o sesiones administrativas. Owner NOLOGIN y no asumible por runtime/lector. Bootstrap sin permisos sobre inventario, incidencias ni otras aplicaciones. Controlador de destinos sin credenciales y con ambos actores validados.
4. Implementar CLI local protegida de preparar/activar/reposición/rescate según APROVISIONAMIENTO.md. No añadir alta inicial remota ni un módulo general de usuarios.
5. Preparar política de admisión real: clientes lectores autorizados, credencial de instalación mínima y revocable o identidad corporativa verificable, HTTPS y permisos mínimos. Una UUID, CORS o una dirección conocida no bastan por sí solos. Mantener lector Dev independiente; no darle credenciales administrativas.
6. Preparar el cliente release. La opción preferida es reutilizar WinHTTP/DPAPI del nativo existente para el protocolo nuevo. No depender del Node o scripts del workspace de desarrollo. Si se utiliza un host empaquetado, debe estar incluido, verificado, con rutas fijas y sin configuración mediante variables de entorno del usuario.
7. Mantener identidad de producción, carpeta conocida de configuración y bóveda legacy intactas; usar una bóveda nueva para el refresh. Separar capacidades productivas del flag `auth-lab`; no quitar las protecciones del laboratorio ni activar ese flag en release. Conservar validación TLS/identidad y confirmación de contraseña para operaciones críticas.
8. Asignar versión propia coherente a app, paquete, lock y manifiestos. Generar dependencias reproducibles/offline con integridades y exclusiones; nada de `.env`, contraseñas, claves privadas, códigos o demos en el paquete. Sellar SHA-256 de ZIP/backend/Windows/manifiestos y la sucesión de herramientas sin editar registros anteriores.

## B. Ensayo obligatorio con el paquete exacto

Usar Ubuntu 24.04, Node 24 y PostgreSQL 16 aislados, con el perfil, cgroups, LVM/I/O, TLS, nftables, cuentas técnicas y guardián equivalentes al servidor. No usar la base operativa ni ejecutar sondeos a DVR reales.

1. Restaurar una copia de prueba representativa y obtener baseline consistente: todas las tablas/filas, ledger, inventario, credenciales cifradas, incidencias/eventos, configuración e intervalos. Capturar también concesiones legacy y grants de prueba nuevos.
2. Ensayar transición exacta y ledger/checksums. Medir bloqueos SQL; ante timeout o conflicto abortar, no cambiar migraciones para forzarlas. Probar nuevas ACL por sí solas, sin depender de REVOKE auxiliares del fixture.
3. Arrancar backend con guardián activo, nftables y límites efectivos. Medir scrypt/login/recuperación junto a 65 DVR simulados, cachés, grabaciones y planificador existentes; no cambiar frecuencias. El núcleo limita la derivación a una a la vez; exceso produce `AUTH_BUSY`. Validar que rate limits y carga de autenticación no retrasen el monitoreo.
4. Ejercitar lector, login, refresh/ACK con respuesta perdida, logout offline, caducidad, revocación, contraseña crítica, bootstrap concurrente, custodia simulada, recuperación y reposición. Rechazar usuario/cliente no admitidos, lector que intenta elevar permisos y sesión no verificable.
5. Probar destinos con actores antiguo/nuevo, revocación previa a aplicar y requests pendientes. Utilizar red/DVR simulados. El mock del controlador no acredita nftables ni el guardián real: repetir las funciones protegidas en el huésped aislado.
6. Generar backup CMS con el servicio streaming y restaurarlo realmente. El `pg_dump` actual no restringe esquema, pero el rol backup debe poder leer las tablas nuevas. Verificar roles/ACL aparte: la copia usa `--no-owner --no-acl`. Comparar toda la información del mismo snapshot, incluidos `monitor_auth`, secuencias y binarios cifrados; sin límite de cien mil filas ni muestreo.
7. Claves: preservar AES de dispositivos y secretos legacy; nueva clave de envoltura estable y custodiada para respuestas de refresh pendientes. No confundir certificado de servidor, CA Windows, destinatario CMS de backup y destinatario de códigos: tienen funciones/custodias distintas.
8. Provocar alteración controlada y fallo de arranque: exigir rechazo del guardián y reversión automática. Comprobar backend anterior con el esquema nuevo retenido y con requests de actor nuevo pendientes. No declarar retrocompatibilidad solo por añadir tablas.
9. Ejecutar el cliente Windows release contra el laboratorio. Validar navegación, panel, alertas/historial por categoría, lectores, login, auto login, recuperación y aislamiento Dev. Repetir pruebas físicas pendientes antes de retirar legacy.
10. Emitir recibos ligados a los hashes exactos, sistema y resultado, con vigencia real. El JSON de esta revisión no los sustituye.

## C. Preflight productivo futuro, inicialmente de lectura

Con autorización específica, leer y registrar:

- Host, versiones reales, deployment/release, tooling/schema hashes, ledger completo, estado de las unidades y orden de arranque.
- HTTPS: SAN IP, cadena, caducidad, confianza Windows, origen, permisos y ausencia de excepciones TLS.
- Guardián/atestaciones, CPU/RAM/procesos/I/O efectivos y `memory.events`; no aumentar cuotas sin mediciones. La plantilla conservada declara CPUQuota 25%, MemoryHigh 256M, MemoryMax 512M y heap 192 MiB: los valores efectivos actuales deben leerse, no asumirse.
- PostgreSQL, roles/HBA/SSL y pools; backup streaming, espacio, retención, custodia y restauración vigente.
- Tabla/reglas propias nftables, UID, ACL de entrada, destinos aprobados y huellas de servicios externos. No abrir redes ni tocar reglas generales.
- Todos los dispositivos y configuraciones: intervalo, habilitación, método, grabaciones, relojes, estado global y piloto/observador. No asumir que continúan los números del 01/12. El cambio no autoriza activar pilotos ni intervalos nuevos.
- Estado y vigencia del acceso legacy de recuperación y r5/shortcut. Si no hay una vía fallback válida, bloquear la instalación.

Cualquier divergencia del baseline del paquete exige nueva revisión y ensayo; no sobrescribir hashes ni ampliar condiciones del actualizador para aceptar lo desconocido.

## D. Intervención propuesta, solo después de autorización

1. Crear backup cifrado previo mediante el servicio existente, sin parar innecesariamente monitoreo. Conservar release, manifiestos, configuración y ejecutable/enlace Windows previos; verificar SHA-256. Obtener recibo de restauración del snapshot autorizado y consistente conforme al gate del actualizador.
2. Mantener la autorización backend permanente independiente de los usuarios administrativos. Coordinar guardián y timers propios mediante el actualizador probado. Una pausa mínima del backend/programador puede ser necesaria; no detener PostgreSQL, Nginx o SSH sin necesidad y autorización adicionales. Registrar inicio y final de la pausa.
3. Aplicar la transición nueva exclusivamente al monitor, con bloqueo, timeout y ledger. Instalar backend con el método nuevo deshabilitado o restringido al operador de comisión y legacy disponible. Reautorizar el release por el flujo del guardián; no editar herramientas instaladas a mano.
4. Verificar servicio, PostgreSQL, HTTPS, guardián, red propia, planificador y temporizadores antes de continuar. Comparar todas las configuraciones/intervalos con el baseline, distinguiendo nuevas lecturas normales de pérdida de datos.
5. Ejecutar provisión, entrega cifrada y activación de la cuenta inicial según APROVISIONAMIENTO.md. Confirmar login y recuperación controlada, reponer/custodiar lote y probar nuevo login. No retirar legacy.
6. Instalar el cliente release verificado conservando perfiles/DPAPI. Probar primero el candidato y después abrirlo desde el acceso habitual, sin accesos duplicados. GET reales para validar datos; no ejecutar diagnósticos masivos o cambiar intervalos para demostrar permisos.
7. Confirmar lecturas sin login en clientes admitidos, escrituras bloqueadas sin sesión/ante desconexión, sesiones renovables protegidas y operaciones críticas con contraseña reciente. Conservar filtros, selecciones, incidencias e historial.
8. Observar 24 horas con métricas existentes: salud/guardián, colas, duración vs retraso, trabajos vencidos/duplicados, pools, recursos, intentos de autenticación y errores. Definir límites numéricos con baseline fresca; no reutilizar el umbral de un piloto anterior ni inventar una mejora.
9. Solicitar aceptación final y autorización separada de retiro legacy. Sin pruebas de recuperación/custodia y evidencia física pendiente, mantenerlo disponible y protegido.

## E. Criterios para continuar o detener

Continuar únicamente con: hashes/ledger exactos; migración y backups verificados; cero acceso lector de escritura; cuenta única habilitada tras custodia; login/recuperación/reposición efectivos; guardián sin fallas; HTTPS válido; configuración completa e intervalos idénticos; servicios y planificador saludables; recursos dentro de presupuestos; sin nuevos timeouts/saturación atribuibles al candidato.

Detener y revertir ante: corrupción, divergencia no autorizada, fallo de guardián/TLS, permiso excesivo, credencial expuesta, migración parcial, recuperación/custodia fallida, cambio de intervalos, pérdida de configuración o degradación sostenida por encima de los límites aprobados. No aumentar timeouts o desactivar controles para conseguir disponibilidad.

## F. Reversión y recuperación

- Antes de migrar: retirar únicamente el candidato; producción permanece igual.
- Error de migración: rollback transaccional; no publicar el nuevo release. Conservar recibos y copia cifrada.
- Error del backend tras migrar: usar la reversión protegida ensayada y el release anterior, **reteniendo el esquema nuevo y datos**. Su manifiesto/atestación debe reconocer ese esquema: nunca etiquetar 021 como 020 ni esconder una migración del ledger.
- Actores nuevos pendientes: suspender únicamente nuevas operaciones administrativas y reconciliar por el adaptador dual aprobado. Conservar y auditar requests; no suprimirlos ni permitir que el controlador antiguo interprete un actor nulo como autorizado.
- Error Windows: cerrar normalmente el candidato, recuperar r5 y el destino del acceso conservado; mantener bóvedas separadas. No restaurar/copyar DPAPI de otra máquina.
- El fallback legacy debe estar vigente. Concesiones nuevas no se convierten en grants de treinta días y los métodos tienen revocaciones independientes.
- No restaurar una base antigua sobre la activa para revertir código: perdería lecturas/eventos posteriores. Restauración real solo ante desastre autorizado, en destino aislado primero, con reconciliación y revocación administrativa para no revivir sesiones/códigos gastados.
- Si una falla crítica impide mantener garantías de seguridad, conservar el estado seguro del monitor y escalar el bloqueo; no desactivar el guardián. La continuidad sin pausa alguna no puede prometerse antes del ensayo.

Este procedimiento conserva la arquitectura de un único Ubuntu. No requiere otro servidor permanente, dominio nuevo ni modificación de DVR.

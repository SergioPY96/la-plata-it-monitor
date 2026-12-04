# Etapa 6.5.28 — Autorización administrativa simplificada

Fecha: 05/11/2026, America/Asuncion. Backend: https://10.0.111.140:9443. Instancia y base exclusivas: la-plata-it-monitor-pilot / laplata_monitor_pilot.

## Resultado

La aplicación Windows recupera automáticamente una autorización cifrada de este usuario, sin buscar archivos, ejecutar admin-client.cjs ni copiar claves en cada apertura. El panel conserva su acceso directo sin login interactivo y el backend valida las operaciones administrativas.

La computadora real **172.168.165.6:5900** se registró desde Tauri como **Computadora sucursal 65, ID 4**, se autorizó específicamente en Ubuntu y quedó configurada para TCP cada 15 minutos. El DVR 65 conserva su monitoreo TCP. Solo la sucursal 65 está habilitada; no se ampliaron permisos a las otras 64.

## Causa y solución

La versión anterior guardaba la clave administrativa cifrada en Documentos, pero Tauri no tenía integración para recuperarla. El ayudante admin-client.cjs dependía de metadatos con una ruta absoluta y debía ejecutarse manualmente para copiar la clave. El formulario de la aplicación conservaba su autorización solo en memoria.

Se reemplazó ese uso habitual por comandos nativos de Tauri:

- Resolución de Documentos mediante la API de carpetas conocidas usada por Tauri, respetando su redirección UNC. Se comprobó el acceso real a la entrega cifrada con el usuario Windows correspondiente.
- Descifrado DPAPI CurrentUser en Rust. La clave principal no pasa por JavaScript, el portapapeles ni parámetros de procesos.
- Solicitudes HTTPS nativas WinHTTP, con validación normal de certificados, TLS 1.2/1.3 y redirecciones deshabilitadas. La clave solo se utiliza contra el origen vinculado de forma cifrada.
- Guardado de una autorización del cliente en AppLocalData/administration/authorization.dpapi y una vinculación de servidor en server.dpapi. No se copió la clave principal a esa carpeta.
- ACL protegida de la carpeta local, con dos principales: usuario Windows y SYSTEM. Las aperturas posteriores usan la autorización local y no dependen de leer nuevamente Documentos de red.

La carpeta de red no estaba corrupta: la nueva integración logró leer y descifrar la clave. No se modificó ni eliminó la entrega original de Documentos.

## Vigencia y revocación

La autorización del cliente tiene vencimiento fijo de **30 días**. El servidor emite sesiones de **15 minutos**, renovadas por la aplicación cada 12 minutos mientras el permiso siga válido. Renovar una sesión no extiende la autorización del cliente.

PostgreSQL guarda hashes SHA-256, fechas y auditoría; no guarda los tokens en texto plano. Cada operación con una sesión consulta su vigencia, la autorización asociada, su revocación y la clave principal que la emitió. Las sesiones y autorizaciones sobreviven a reinicios porque su estado está en PostgreSQL. La rotación de la clave principal invalida las delegaciones anteriores al aplicar el cambio seguro del servidor.

**Revocar este equipo** invalida también las sesiones emitidas y borra la autorización local. Una revocación o vencimiento no dispara una nueva inscripción silenciosa: hace falta una acción explícita del administrador. El poseedor de la clave principal puede autorizar nuevamente; ante compromiso del perfil o de esa clave se requiere además rotación y revisión de accesos.

El permiso nativo reutilizable nunca se devuelve a JavaScript: la interfaz recibe únicamente la sesión corta. No se almacenan tokens en localStorage/sessionStorage ni en archivos del proyecto. Se conservó la autorización temporal avanzada como compatibilidad, no como procedimiento habitual.

El monitoreo central tiene su autorización operativa persistente independiente. Vencer o revocar una autorización Windows no detiene el backend ni sus sondeos.

## Backend y PostgreSQL

Nuevas tablas mediante **013_administrative_authorizations.sql**:

- admin_authorizations: hashes, emisor, cliente, vencimiento y revocación.
- admin_sessions: hash de sesión, autorización y vencimiento corto.
- admin_authorization_audit: autorización, emisión y revocación, sin secretos.

La migración se aplicó exclusivamente a laplata_monitor_pilot, en transacción y con bloqueo. Se cotejaron las doce migraciones anteriores y no se modificaron. Se preservaron inventario, checks, incidencias, notificaciones y sus fechas.

El runtime puede SELECT/INSERT en las tablas nuevas y UPDATE únicamente de revoked_at en autorizaciones. No puede modificar vencimientos, borrar autorizaciones ni borrar auditoría. El rol de respaldo recibió SELECT sobre las tablas nuevas. Los roles y bases de otras aplicaciones se conservaron.

Nuevas API: POST /api/admin/authorizations, POST /api/admin/sessions, POST /api/admin/authorizations/revoke-self, GET /api/admin/authorizations y POST /api/admin/authorizations/:id/revoke. Crear/listar/revocar administrativamente otros permisos exige la autorización principal; una sesión delegada no puede crear otros clientes. Los permisos nuevos no autorizan destinos de red arbitrarios.

Se mantiene CORS con orígenes exactos, HTTPS, protección de errores, límites de cuerpo y solicitudes de sesión. La indisponibilidad de PostgreSQL no concede autorización.

## Operaciones reales en Ubuntu

1. Se verificaron servicio, HTTPS, esquema 012 e inventario previo. El monitoreo del DVR seguía activo.
2. Se transfirió y verificó el paquete sin secretos, y se ejecutaron las pruebas nativas con PostgreSQL temporal y red privada.
3. Se respaldó la base del monitor, aplicó la migración 013 y actualizó un release independiente y el adaptador de autorización.
4. La comprobación inicial de permisos consultó erróneamente como postgres y detuvo el piloto de forma segura. Se repitió explícitamente como lp_monitor_pilot_runtime: todos los privilegios mínimos eran correctos. Se verificaron manifiesto, esquema e integridad antes de reanudar, sin conceder permisos adicionales ni repetir la migración. RECOVERY.json documenta la corrección; server-attempt1.py conserva el auxiliar original y server.py corrige la consulta.
5. Se probó el alta de la computadora en Tauri, inicialmente deshabilitada. Una conexión TCP limitada a 172.168.165.6:5900 respondió en **6 ms**, sin credenciales ni bytes de aplicación.
6. Se agregó exclusivamente el destino registrado ID 4/IP/puerto a las políticas protegidas y a la tabla nftables propia. No se cambiaron reglas ajenas, SSH, Nginx, rutas ni PostgreSQL de otras aplicaciones.
7. Desde Tauri, con la autorización guardada, se seleccionó TCP, intervalo 900 s y habilitación del dispositivo. Para validar el primer resultado se adelantó únicamente su primer vencimiento a 10 s, con evidencia y auditoría; el intervalo normal permanece en 900 s.
8. El backend guardó una primera comprobación automática de **34 ms** y otra 15 minutos después de **33 ms**. Ambas son TCP sin credenciales ni datos VNC. Tauri mostró resultado, fecha e historial.
9. Se generó un nuevo respaldo cifrado del esquema 013, incluidas las tablas administrativas, conservando todos los anteriores. No se ejecutó otra restauración en esta etapa. RESTORE-SAFETY.sql está preparado para pausar una copia restaurada y revocar permisos recuperados de respaldos antiguos; rechaza el nombre de la base activa.

## Estado final verificado

05/11/2026 **14:09:36 Paraguay**: servicio activo/habilitado, PID 48477, guardián y timer de respaldo activos; HTTPS validado. Autorización operativa persistente revisión 9, sin vencimiento administrativo temporal del backend.

| Equipo | Método / intervalo | Última observación al cierre |
| --- | --- | --- |
| DVR 65, ID 1, 172.168.165.8:80 | TCP / 900 s | 14:07:29, satisfactorio, 7 ms |
| Computadora 65, ID 4, 172.168.165.6:5900 | TCP / 900 s | 14:05:46, satisfactorio, 33 ms |

Hay 21 checks conservados y dos dispositivos habilitados en una sucursal. Una autorización Windows de prueba quedó revocada y la autorización final está vigente hasta **05/12/2026 13:46 Paraguay**. Las credenciales DVR siguen exclusivamente en el servidor; no se configuraron nuevas ni se realizaron consultas ISAPI autenticadas.

TCP disponible no confirma HDD, cámaras, grabaciones, métricas del sistema operativo ni autenticación VNC. ISAPI continúa bloqueado hasta validar transporte cifrado. ICMP y las otras sucursales no se habilitaron en esta etapa.

## Pruebas

| Validación | Resultado |
| --- | --- |
| Backend y regresiones, PostgreSQL independiente | 431 aprobadas; 0 fallos/omitidas |
| Frontend, integración y Edge | 142 aprobadas; 0 fallos/omitidas |
| Ubuntu/Node 24 y PostgreSQL temporal aislado | 9 aprobadas, sin equipos reales |
| Rust/Windows: DPAPI y origen HTTPS | 2 aprobadas |
| Tauri nativo contra Ubuntu | 10 comprobaciones aprobadas |
| Computadora real | Dos checks automáticos satisfactorios, separados por 15 minutos |

Tauri comprobó Documentos UNC, autorización única, reapertura en otro proceso, revocación de una sesión ya emitida, persistencia de la revocación, nueva inscripción explícita, rechazo de otro servidor y de HTTP, ausencia de tokens en Web Storage, alta/configuración del equipo y visualización de historial/panel.

La prueba de reapertura utiliza perfiles WebView separados para aislar el canal de automatización; la autorización nativa permanece en los datos del mismo usuario. El cliente normal se entrega sin parámetros de depuración remota.

## Entrega e integridad

Paquete servidor: **package.zip**, 871 archivos de manifiesto, SHA-256 **f44fef719851604a1669c1e0c77a7e52fafdbdfe9bb63c613ff9c712f5a606cb**. Excluye .env, credenciales, frontend, Tauri, pruebas y claves privadas. No reemplaza los paquetes anteriores.

Cliente: **artifacts/LaPlataITMonitor-6528.exe**, SHA-256 **9fbb5e873185d25a6138d4fa8d735fae0438a27298e05eb766050733ff8e00eb**. Compilado con política de producción; no es un instalador firmado.

Nuevas dependencias Rust explícitas: serde, serde_json y windows-sys, reutilizadas desde la caché local. No se instalaron servicios Windows, paquetes del sistema Ubuntu ni dependencias npm nuevas. Se utilizan las bibliotecas Windows DPAPI/WinHTTP y WebView2 existente.

Evidencia pública exportada desde Ubuntu, sin tokens ni claves: SHA-256 **82fbf6b4ca7101b2c34e218e00c7356680dc3a79494e87898c953b5a46ffea76**. Se verifica también cada entrada por manifiesto. Evidencia local: native-enroll.json, native-configure.json, native-observe.json, windows-storage.json, capturas, automated-tests.log y rust-tests.log.

## Archivos principales

- desktop/src-tauri/src/admin_auth.rs (nuevo), main.rs, Cargo.toml y Cargo.lock.
- frontend/js/admin-native.js (nuevo), inventory-app.js e index.html.
- backend/src/inventory/authorizations.js y routes/admin-authorizations.js (nuevos); inventory/admin.js, routes/inventory.js y app.js.
- database/migrations/013_administrative_authorizations.sql (nueva).
- Pruebas de autorización PostgreSQL y frontend; compatibilidad del E2E con la nueva migración.
- Adaptaciones de procedencia/exclusiones del empaquetado y deployment/linux/production-6528, con perfil, scripts, paquetes, evidencia, procedimientos e INTEGRITY.json.
- README y aviso de sustitución del procedimiento manual en production-6526/OPERACION.md.

## Uso y pendientes

Usar el cliente 6528 con este mismo usuario Windows. La autorización se recupera automáticamente; no hace falta abrir archivos DPAPI ni usar el ayudante del portapapeles. Ver [OPERACION.md](OPERACION.md).

Para otros usuarios/equipos se requiere aprovisionamiento y autorización de red específicos; no basta con copiar el ejecutable o los archivos cifrados. Continúan pendientes el transporte ISAPI seguro y el inventario/autorizaciones del resto de equipos y sucursales. Renovar el certificado HTTPS antes del 03/01/2027, sin desactivar su validación.

La reversión debe pausar escrituras, preservar esquema 013 e históricos y mantener coherentes código, manifiesto y aprobación de integridad. Un cliente anterior puede usar la autorización temporal de compatibilidad; no borrar las tablas nuevas para retroceder. Para una restauración, trabajar primero sobre una copia y revocar las autorizaciones restauradas antes de abrirla a clientes.

No hubo push, cambios de DVR, acceso VNC ni envío de contraseñas a dispositivos. Se conservaron las bases y servicios anteriores de Soporte IT.
Referencias de la integración nativa: [carpetas conocidas y redirección en Windows](https://learn.microsoft.com/en-us/windows/win32/shell/known-folders), [opciones WinHTTP](https://learn.microsoft.com/en-us/windows/win32/winhttp/option-flags).

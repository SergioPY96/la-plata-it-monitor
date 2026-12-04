# Instalación y rollback del piloto 6.5.18 — pendiente de autorización

No ejecutar instalación, SQL, reglas de red, Nginx ni servicios durante la preparación. Instancia exclusiva: usuario laplata-monitor-pilot; servicio la-plata-it-monitor-pilot.service; slice laplatamonitor-pilot.slice; HTTPS loopback127.0.0.1:9443; base laplata_monitor_pilot/roles lp_monitor_pilot_*; tabla inet laplata_monitor_pilot. Mantener intactos Soporte IT, monitor anterior y perfiles/ZIP 6510–6517.

## Verificar y transferir, tras autorización específica

En PowerShell local verificar la huella ED25519 SHA256:gMI6Vkuk+oNwckZivmmUTmjWLSjb1ate9pLcos/Py0A en el known_hosts aprobado. Reutilizar las opciones estrictas SSH de production-6517/PILOTO.md; cambiar únicamente los nombres de ZIP/staging a la-plata-linux-6518. Comprobar ausencia del ZIP, sidecar y directorio destino, incluidos enlaces rotos, antes de SCP. Contraseñas solo en prompt; nunca archivos/comandos. No se realizó transferencia en esta etapa.

En Ubuntu, luego de comparar SHA por canal independiente y revisar rutas ZIP sin enlaces/duplicados, extraer solo a directorio NUEVO y verificar sin privilegios:

~~~bash
cd /home/lpsupp
sha256sum --check la-plata-linux-6518-r3.zip.sha256
test ! -e la-plata-linux-6518 && test ! -L la-plata-linux-6518
umask 077
mkdir la-plata-linux-6518
unzip -q la-plata-linux-6518-r3.zip -d la-plata-linux-6518
/usr/bin/node la-plata-linux-6518/linux/production-6518/verify.cjs "$PWD/la-plata-linux-6518"
/usr/bin/node la-plata-linux-6518/linux/production-6518/profile/manage.cjs plan "$PWD/la-plata-linux-6518"
~~~

El plan exige start/enable/migrate/nginxChanges/firewallChanges=false. No acredita condiciones nativas. No ejecutar sudo desde home escribible por terceros. Tras autorización un administrador prepara staging NUEVO root-owned con padres seguros bajo /var/lib/la-plata-it-monitor-pilot/staging/la-plata-linux-6518; cotejar el manifiesto y permisos antes de privilegiar código.

## Preparación permanente futura

Revisar conflictos de cuenta, rutas, unidades, puerto9443, FQDN y base/roles. Comprobar espacio >=56GiB e inodos, PostgreSQL16/Node24 oficiales, cgroupsv2 e I/O. El generador reutiliza el perfil6512 mediante sustituciones explícitas, sin cambiar sus archivos originales; los scripts generados se verifican por manifiesto y pruebas. No actualizar otra instalación con este perfil.

~~~bash
BUNDLE=/var/lib/la-plata-it-monitor-pilot/staging/la-plata-linux-6518
sudo /usr/bin/node "$BUNDLE/linux/production-6518/profile/manage.cjs" install "$BUNDLE" --apply --confirm=PREPARE_MANUAL_PILOT_6518
~~~

Solo prepara cuenta/unidades/rutas y daemon-reload; no start/enable, SQL, nft o Nginx. Verificar que backend, guard.timer y backup.timer propios permanezcan inactive/disabled; no habilitar timers por instalar. Si falla parcialmente conservar expediente y revisar sin borrar ni reintentar a ciegas.

DBA autorizado ejecuta postgresql/01-create.sql únicamente contra postgres: aborta si existen nombres piloto; contraseñas distintas por \password. Crear roles de propietario sin login, migrador, administrador, runtime y backup. Las bases existentes no se alteran. Resolver autenticación/HBA por usuario y base para impedir accesos del nuevo rol a otras bases con PUBLIC CONNECT; no revocar permisos globales improvisadamente.

Provisionar configuración privada desde templates, nunca .env: /etc/la-plata-it-monitor-pilot/private (root:laplata-monitor-pilot 0750, archivos0640) y admin (root0700/archivos0600). HOST127.0.0.1/PORT9443/PGHOST127.0.0.1/PGPORT5432/PGDATABASElaplata_monitor_pilot/PGUSERlp_monitor_pilot_runtime. Nuevos AES32bytes, token administrativo/hash, CA/certificado/key HTTPS con SAN monitor-pilot-backend.internal y permisos mínimos. No reutilizar claves/credenciales del monitor actual. ISAPI_ALLOWED_TARGETS=[] siempre. No hay secretos utilizables en el paquete.

Futura migración autorizada con servicio detenido, usando admin/migration.json del piloto, nunca el rol runtime:

~~~bash
sudo /usr/bin/node "$BUNDLE/linux/production-6518/migrate.cjs" "$BUNDLE" --apply --confirm=MIGRATE_EXCLUSIVE_MONITOR_DB
~~~

Ejecutar después 02-policy.sql,03-role-limits.sql,04-smoke-runtime.sql y **05-manual-only.sql** en laplata_monitor_pilot como propietario autorizado. Este último añade CHECKs global/sucursal/dispositivo enabled=false, único DVR activo, IP172.168.165.8 y sucursal65, y revoca escrituras del planificador al runtime. No es una migración de la aplicación ni debe aplicarse a otra base. No omitirlo; la guardia debe comprobar sus restricciones antes de arrancar. Sin migraciones nuevas en database/migrations.

## Aprobación y red limitadas

pilot.json.template es deliberadamente NOT_AUTHORIZED/blocked. Un administrador debe registrar aprobación y vencimiento UTC de máximo siete días, inicialmente transport=blocked e ISAPI_DISCOVERY_TARGETS=[]. Copiar la misma identidad de política a private/pilot.json y admin/host-approval.json; el segundo agrega UID real, SHA de Node, ioDevice real, nftSha256 y ruta WAL comprobada. La guardia compara ambas políticas y la atestación expira a los120s; no editar hashes para lograr un verde.

En v2, adem?s de la autorizaci?n de operaci?n, cualquier transporte exige una aprobaci?n diferente, de alcance dvr65_transport, activa, ligada por SHA-256 al destino y a su evidencia; el CLI de operaci?n no la concede. transport=https solo tras demostrar HTTPS del DVR con CA verificada en private/dvr-ca.pem y SAN/IP correcto. transport=protected_http exige channelApprovalReference no vacía y channelEvidenceSha256 de evidencia aprobada de un canal cifrado; esto es una aprobación humana root-owned, NO una verificación automática del VPN. Debe cubrir Ubuntu–sucursal y evaluar el último tramo. No se aceptó ese riesgo ni se configuró túnel en esta etapa. Digest no cifra HTTP; TLS cliente–Ubuntu no cifra el tramo DVR. Si no existe canal aprobado, conservar blocked y no ingresar credenciales DVR.

Después de autorización segura, ISAPI_DISCOVERY_TARGETS contiene exactamente una entrada con branch_number65,ip172.168.165.8,puerto443/protocolohttps/ca_file verificada o80/http/allow_insecure_http=true solo bajo aprobación protected_http; approval_reference coincide con la política. Ningún frontend puede aprobar destinos. Cambios requieren volver a revisar configuración, reiniciar solo el piloto y renovar atestación; no activar monitoreo.

network.cjs render(uid,approval) genera únicamente loopbackPG/respuestaHTTPS9443 y, si está aprobado, UN par destino/puerto. Prohibido flush ruleset. Preparar admin/monitor.nft0600, validar nft --check y efectos reales con simuladores antes de cargar la tabla propia mediante autorización independiente. El ensure-network solo acepta el render exacto/hash aprobado. Con blocked no hay egress DVR. IPv6 y DNS del UID quedan rechazados. No se modificaron reglas durante esta etapa.

## Validación nativa pendiente antes del arranque

Crear drop-in de la slice con IOReadBandwidthMax20MB/s, IOWriteBandwidthMax10MB/s, IOReadIOPSMax500 e IOWriteIOPSMax250 en el dispositivo LVM comprobado. Validar io.max y efecto real con una prueba temporal autorizada, sin presionar disco/OOM. La ausencia de BPF no se elude: usar nftables y pruebas de paquetes. CPU/RAM/pids se comprueban leyendo cgroups efectivos; no basta systemctl show. Sin instalación/ejecución autorizada no se ha demostrado la efectividad de I/O de esta instancia.

Guardias mantienen presupuesto56GiB, libre mínimo12GiB/aviso20GiB, límites de crecimiento por área y logs propios; no son cuotas duras ni límites de PostgreSQL compartido. Preparar logs namespace piloto y CA/SNI de Nginx. Solo vhost NUEVO desde nginx.conf.template, snippet proxy.conf.template propio y nginx -t antes de reload autorizado. Sin HTTP administrativo, comodines CORS o TLSdesactivado. Las escrituras permitidas son las manuales; la aplicación y PostgreSQL bloquean monitoreo incluso por acceso directo al backend.

Completar restauración satisfactoria en PostgreSQL temporal independiente, custodia AES/backup y procedimiento de recuperación antes de guardar credenciales reales. No restaurar sobre bases existentes. No ejecutar el laboratorio656 en producción.

## Primer arranque y diagnóstico: otra autorización

Una vez satisfechos SQL05, permisos, TLS, cgroup/I/O, nft y guardia, autorizar start de la unidad piloto (puede iniciar guard/network/journal propios), mantener enable=false. No arrancar en esta etapa. Consultar salud con token/CA externos, sin secretos en argv:

~~~bash
sudo /usr/bin/node /opt/la-plata-it-monitor-pilot/tools/production-6518/health.cjs
systemctl is-active la-plata-it-monitor-pilot.service
systemctl is-enabled la-plata-it-monitor-pilot.service
~~~

Esperado ready=true/scheduler_status=disabled y servicio disabled para autostart. La entrada piloto nunca inicia el motor; tampoco se expone tick. Probar intento de activación rechazado y globalfalse sin leases. Con blocked verificar inventario, lectura e información del bloqueo, sin enviar credenciales a detección.

Con transporte aprobado, abrir Tauri actualizado y configurar URL HTTPS del FQDN piloto; autorizar la sesión administrativa sin persistir el token. Seleccionar sucursal65; «Detectar equipo» con la única IP/puerto aprobados, credenciales en el formulario protegido; confirmar modelo/canales/HDD antes del registro. Luego «Verificar ahora» una vez y consultar historial/fechaParaguay. Error o desconocido no es falla física. «Verificar grabaciones» es otra acción explícita (15min primero,24h/7d solo si hace falta); no descargar vídeo. Mantener sucursal y DVR deshabilitados para monitoreo.

No registrar los65 DVR en esta base piloto ni reemplazar equipos; el paquete mantiene el backend general, pero SQL/gates del perfil acotan este ensayo a un DVR. La capacidad general65 queda cubierta por las simulaciones existentes. No detener ni importar datos de la instancia actual por probar manualmente.

## Rollback y limpieza

Si no se instaló nada, no hay cambios del servidor que revertir. Tras futura autorización, detener/deshabilitar exclusivamente unidades piloto y timers propios; preservar base/secretos/backups/historia. El gestor update/rollback exige servicio detenido/deshabilitado y schemaHash/toolingHash compatibles; sin release previo no hay rollback de código. No revierte SQL05 ni elimina bases. Un tooling distinto requiere plan aparte, no flags para forzarlo.

Para retirar el piloto, inventariar y respaldar primero, retirar solo su vhost/snippet/unidades tras revisión/nginx -t y autorización de reload/daemon-reload. Mantener la tabla nft piloto mientras exista un proceso del UID; retirar solo esa tabla tras comprobar ausencia de procesos/socket y autorización de red. No borrar código/datos/roles hasta autorizarlo por separado; no tocar Soporte IT ni activar su servicio automáticamente. La limpieza del ensayo automatizado elimina únicamente su base/roles dentro del clúster temporal local, nunca en Ubuntu.

## Renderizado para revisión, sin aplicación

Los siguientes comandos solo imprimen configuración; no cambian nftables ni límites. Capturar la salida únicamente en archivos nuevos protegidos después de autorización. DEVICE debe ser el major:minor ya comprobado, no copiar el ejemplo como aprobación de I/O.

~~~bash
# Ejemplo lógico observado, todavía pendiente de validar efecto real:
/usr/bin/node "$BUNDLE/linux/production-6518/prepare.cjs" io 252:0
# Exige aprobación real root0600; no usar el template NOT_AUTHORIZED:
sudo /usr/bin/node "$BUNDLE/linux/production-6518/prepare.cjs" network /etc/la-plata-it-monitor-pilot/admin/host-approval.json
~~~

El drop-in revisado corresponde a /etc/systemd/system/laplatamonitor-pilot.slice.d/20-io.conf. No ejecutar redirecciones hacia /etc o carga de reglas durante esta etapa. Los bytes/s del render son números decimales explícitos para que io.max coincida con la política.

El proceso piloto usa pool máximo cuatro, dejando una quinta conexión del rol runtime para guardias/commissioning. El límite de rol cinco requiere comprobarse con login real en PostgreSQL16; la prueba local de permisos usa SET ROLE y no demuestra autenticación HBA o límites de login. No usar el backend genérico con pool cinco como entrada de este piloto.

HTTP protegido exige encryptedInterface con nombre wg/tun/vti/ipsec (por ejemplo wg65), evidencia de que esa interfaz cifra el transporte y aprobación root. No se admite ens18 u otra interfaz LAN como sustituto. La regla del UID incluye oifname: si el destino sale por otra interfaz, se rechaza. Probar ese rechazo y verificar el túnel criptográfico real antes de aprobar el modo. No crear interfaces/túneles en esta etapa.


## Actualizaci?n 6.5.24

Para la instancia existente preparada en 6.5.20?23, seguir ../production-6524/OPERACION.md. No repetir instalaci?n ni migraciones. El perfil generado nuevo permanece sin autorizaci?n; su arranque depende de revisi?n administrativa del despliegue y configuraci?n completos. Para una instalaci?n nueva, terminar primero la preparaci?n y aprobaci?n de red en una ventana controlada; no inventar hashes ni usar el CLI para aprobar cambios todav?a no verificados.

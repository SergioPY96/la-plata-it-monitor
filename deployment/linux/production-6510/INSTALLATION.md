# Procedimiento controlado 6.5.10

## Fase A — revisión y transferencia futura, sin instalar

El ZIP puede transferirse solo después de acordar la ruta de staging y disponer de autorización de copia. No ejecutar SCP/SSH automáticamente durante esta preparación. Usar autenticación interactiva; nunca introducir contraseñas en parámetros. Huella ED25519 previamente confirmada: `SHA256:gMI6Vkuk+oNwckZivmmUTmjWLSjb1ate9pLcos/Py0A`. Si cambia, detenerse y verificar por canal independiente. Los comandos exigen el known_hosts privado de la auditoría anterior; si falta, no crear aceptación automática ni desactivar StrictHostKeyChecking.

PowerShell local:

```powershell
Set-Location 'C:\Proyectos\la-plata-it-monitor'
$zip=Join-Path (Get-Location) 'artifacts\la-plata-linux-6510.zip'
$known=Join-Path $env:TEMP 'laplata-653-known-hosts'
$expected=(Get-Content ($zip+'.sha256') -Raw).Trim().Split(' ')[0]
if((Get-FileHash -LiteralPath $zip -Algorithm SHA256).Hash -ne $expected){throw 'SHA local no coincide'}
if(!(Test-Path -LiteralPath $known)){throw 'Falta known_hosts aprobado'}
$fingerprint=& ssh-keygen.exe -lf $known -E sha256
if($LASTEXITCODE -ne 0 -or $fingerprint -notmatch 'SHA256:gMI6Vkuk\+oNwckZivmmUTmjWLSjb1ate9pLcos/Py0A(?:\s|$)'){throw 'Huella no aprobada'}
$sshOptions=@('-o','StrictHostKeyChecking=yes','-o',('UserKnownHostsFile='+$known),'-o','GlobalKnownHostsFile=NUL','-o','KexAlgorithms=curve25519-sha256','-o','HostKeyAlgorithms=ssh-ed25519')
# Solo inspecciona disponibilidad; no instala paquetes ni crea rutas:
& ssh.exe @sshOptions lpsupp@10.0.111.140 'command -v unzip && command -v sha256sum && test ! -e /home/lpsupp/la-plata-linux-6510.zip && test ! -e /home/lpsupp/la-plata-linux-6510'
if($LASTEXITCODE -ne 0){throw 'Revisar herramientas/rutas; no sobrescribir staging'}
# Tras autorizar la copia a estas rutas nuevas:
& scp.exe @sshOptions $zip ($zip+'.sha256') 'lpsupp@10.0.111.140:/home/lpsupp/'
if($LASTEXITCODE -ne 0){throw 'Transferencia incompleta'}
& ssh.exe @sshOptions lpsupp@10.0.111.140
```

Dentro de SSH, después de cotejar el hash esperado por canal independiente:

```bash
cd /home/lpsupp
sha256sum --check la-plata-linux-6510.zip.sha256
# Solo si la verificacion anterior pasa y el ZIP es el aprobado:
test ! -e /home/lpsupp/la-plata-linux-6510
umask 077
mkdir /home/lpsupp/la-plata-linux-6510
unzip -q /home/lpsupp/la-plata-linux-6510.zip -d /home/lpsupp/la-plata-linux-6510
/usr/bin/node /home/lpsupp/la-plata-linux-6510/linux/production-6510/verify.cjs /home/lpsupp/la-plata-linux-6510 --require-target-runtime
```

Ejecutar línea por línea y detenerse ante cualquier error; el bloque no es un instalador. Si falta unzip o Node24 en la ruta aprobada, no instalar/cambiar globalmente: registrar el bloqueo. `verify` solo comprueba archivos, lock y versión/plataforma del proceso, sin conectarse a SQL, HTTP o DVR ni ejecutar dependencias. `installationApproved:false` es el resultado correcto; no cambiarlo a true. La comprobación de plataforma no prueba systemd, Nginx ni la compatibilidad funcional completa.

No ejecutar herramientas con sudo desde staging propiedad de lpsupp. Antes de cualquier fase privilegiada, el administrador debe copiar/verificar el paquete en una ruta nueva root-owned, sin symlinks ni escritura ajena, con hash externo ya aprobado. Eliminar staging posteriormente requiere verificar ruta exacta y conservar expediente/hash; no se entrega limpieza recursiva automática.

## Fase B — prerrequisitos de instalación, NO EJECUTAR AHORA

Cerrar todos los bloqueos del README. Autorizar ventana, responsable, storage y rollback. No ejecutar el laboratorio en este servidor. Verificar de nuevo `ss -ltn`, `df -h`, `free -m`, runtime y estado de Soporte; son observaciones, no reservas de recursos. Mantener sus respaldos y `lp_soporte` intactos. Ningún comando de esta fase está autorizado por la preparación.

El administrador aprovisiona los volúmenes/quotas y bind del journal según 6.5.8, con dispositivos y machine-id reales. No sustituirlos por directorios en raíz para evitar los gates. Verificar usuario/grupo `laplata-monitor` inexistentes o abortar por colisión; crear exclusivamente cuenta sin home/login, sin sudo y sin acceso a datos de Soporte. Directorios/rutas y permisos están en el README. No aplicar chown/chmod sobre árboles de otras aplicaciones ni sobre PostgreSQL.

Publicar release inmutable y runtime aprobado bajo `/opt/la-plata-it-monitor/releases/ID` y `runtimes/VERSION`; seleccionar `current` y `node-current` solamente dentro de esos árboles root-owned. Copiar herramientas lib/health/backup y check-limits/resource-policy/commissioning-check a tools manteniendo dependencias relativas. Registrar ID, hashes de archivos/unidades y esquema antes de modificar cualquier enlace. No utilizar `manage.cjs` 6.5.5, que no se distribuye.

Crear archivos privados desde plantillas, con revisión local protegida: backend.env, service.json, commissioning.json `phase=empty`; AES nueva de 32 bytes solo para instalación vacía; token aleatorio con únicamente hash en backend.env y valor bajo admin/operator.json. ISAPI targets vacíos, NODE_ENV=production, HOST=127.0.0.1, PORT=8443. No copiar `.env`, AES ni token del desarrollo/instancia22. No almacenar secretos en el ZIP ni shell history.

Certificados: DNS público/corporativo exclusivo y certificado confiable para el cliente; leaf backend y CA pública verificada por Nginx con SAN `monitor-backend.internal`. Claves privadas protegidas según su lector, CA firmante fuera del servidor runtime. Ninguna comprobación deshabilita TLS. Resolver previamente renovación y permisos de lectura Nginx sin dar acceso al directorio AES/admin.

## Fase C — DBA, SOLO TRAS AUTORIZACION DE INSTALACION

Los siguientes comandos asumen un bundle aprobado **root-owned** exactamente en `/var/lib/la-plata-it-monitor/staging/la-plata-linux-6510`, y los archivos privados preparados. No crean esa ruta ni autorizan su provisión.

```bash
BUNDLE=/var/lib/la-plata-it-monitor/staging/la-plata-linux-6510
# Nueva base y roles exclusivos; aborta por colision. No seleccionar lp_soporte.
sudo -u postgres /usr/bin/psql -X -v ON_ERROR_STOP=1 -d postgres -f "$BUNDLE/linux/postgresql/01-create.sql"
# Asignacion interactiva de contrasenas: abrir psql y usar \password para
# lp_monitor_migrator, lp_monitor_admin, lp_monitor_runtime y lp_monitor_backup.
sudo -u postgres /usr/bin/psql -X -v ON_ERROR_STOP=1 -d postgres
```

Salir de psql después de las cuatro asignaciones y de revisar ACL/auth. No cambiar roles existentes. Preparar admin/migration.json 0600 para el migrador, nunca para runtime. Después:

```bash
# Ejecuta exclusivamente SQL originales en laplata_monitor_prod, con servicio detenido:
sudo /usr/bin/node "$BUNDLE/linux/migrate.cjs" "$BUNDLE" --apply --confirm=MIGRATE_EXCLUSIVE_MONITOR_DB
sudo -u postgres /usr/bin/psql -X -v ON_ERROR_STOP=1 -d laplata_monitor_prod -f "$BUNDLE/linux/postgresql/02-policy.sql"
sudo -u postgres /usr/bin/psql -X -v ON_ERROR_STOP=1 -d laplata_monitor_prod -f "$BUNDLE/linux/production-658/postgresql/03-role-limits.sql"
# psql solicita contrasena de runtime directamente; smoke de lectura y permisos:
/usr/bin/psql -X -W -h 127.0.0.1 -U lp_monitor_runtime -d laplata_monitor_prod -v ON_ERROR_STOP=1 -f "$BUNDLE/linux/production-658/postgresql/04-smoke-runtime.sql"
```

Registrar resultado; ante fallo parcial no hacer DROP ni reutilizar nombres automáticamente. Reaplicar/revisar políticas tras futuras migraciones. No hay migraciones nuevas en 6.5.10.

## Fase D — unidades y HTTPS, SOLO TRAS AUTORIZACION

Instalación manual revisada: copiar slice/backend/backup desde production-658/units; renderizar drop-ins del journal (machine-id/bind real) e I/O (dispositivo aprobado); configurar namespace de journal, nuevo logrotate y mounts antes de cargar unidades. El backup no tiene timer y no se inicia. Validar con `systemd-analyze verify` los archivos renderizados, revisar permisos y cargar exclusivamente las nuevas unidades mediante `daemon-reload` autorizado. Verificar que backend permanezca inactive/disabled. No ejecutar enable/start por esta preparación.

Renderizar `linux/production-658/nginx-commissioning.conf.template` con DNS y rutas TLS aprobados en un archivo nuevo. Preservar sitios deshabilitados de Soporte. Copiar solo CA backend pública a `/etc/nginx/la-plata-it-monitor/backend-ca.pem`; mantener `proxy_ssl_verify on`, SNI correcto, upstream loopback8443 y API de solo lectura. Validar configuración con `nginx -t` antes de un reload autorizado; no reiniciar Nginx ni tocar otros vhosts. Un template con MONITOR_FQDN o FRONTEND_CERT no se puede instalar literalmente.

El primer start requerirá autorización adicional de puesta en marcha, no activación de monitoreo. Antes deben comprobarse empty/globalfalse, inventario/credenciales/targets vacíos, filtros de red/IP/socket, límites reales y certificados. El servicio puede fallar cerrado por mounts/cgroups/configuración; no borrar ExecStartPre para arrancarlo.

## Fase E — salud y aceptación futura, sin DVR

Después del primer start explícitamente autorizado:

```bash
sudo /opt/la-plata-it-monitor/node-current/bin/node /opt/la-plata-it-monitor/tools/health.cjs
sudo /opt/la-plata-it-monitor/node-current/bin/node /opt/la-plata-it-monitor/tools/check-limits.cjs live
systemctl is-active la-plata-it-monitor.service
systemctl is-enabled la-plata-it-monitor.service
ss -ltn '( sport = :8443 )'
```

Health exige certificado/CA válidos, token administrativo desde archivo protegido y PostgreSQL listo. Resultado esperado scheduler disabled/paused y global false, nunca active. `check-limits live` comprueba límites presentes; unidades manuales de backup pueden faltar si nunca iniciaron y se documenta como pendiente, sin arrancarlas para conseguir un verde. Comprobar loopback exclusivo y HTTPS externo con cliente corporativo, API de lectura, 401 sin token en endpoints administrativos y escrituras bloqueadas por Nginx. No llamar endpoints de diagnóstico/grabaciones para probar salud.

Validar SIGTERM y recuperación controlada con simulados en entorno independiente; no matar PostgreSQL ni inducir OOM/fallos en el host para probarlos. Un reinicio/logoff del servidor requiere ventana aparte. No hay enable ni monitoreo autorizado por estos checks.

## Respaldo, mantenimiento y rollback

Antes de cargar datos: configurar backup del monitor cifrado y copia externa, custodia de AES/TLS/roles, catálogo/hash y restauración funcional en PostgreSQL16 independiente. `backup.cjs plan` solo muestra diseño; backup real requiere autorización y su destino limitado. No usar bases/restauraciones de Soporte para ensayar. No ejecutar restauración en este servidor en esta etapa.

Actualización posterior: pausa administrativa global explícita, esperar leases/cierre, verificar respaldo, detener solo el nuevo servicio en ventana, comprobar esquema y hashes y seleccionar un release anterior/nuevo atómicamente dentro de releases aprobados. Versionar herramientas, unidad, runtime y configuración junto al release; no mezclar check-limits con otra resource-policy. Cambios de esquema requieren plan específico, no rollback de binarios sobre esquema incompatible. Conservar al menos release anterior y su runtime en el presupuesto de 2 GiB.

Rollback de instalación inicial vacía: mantener global false, detener/deshabilitar solo el monitor si llegó a iniciarse/habilitarse; retirar únicamente el enlace del nuevo sitio después de resguardar configuración y validar antes del reload; recuperar estados de enlaces/units del monitor conforme al expediente. No habilitar Soporte automáticamente, no borrar bases, secretos, respaldos o releases y no detener PG/Nginx globales. Si no llegó a instalarse nada, no hay cambio operativo que revertir. Ante falta de espacio, fallo de custodia/restauración, destino SQL inesperado o efecto en otros consumidores, abortar y escalar sin eliminar archivos.
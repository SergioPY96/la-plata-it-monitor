# Piloto 6.5.17: procedimiento condicionado, NO ejecutado

Entrega 6.5.17, aplicación 6.5.16, perfil de seguridad 6.5.12. Estos números son intencionales: se incorpora el backend nuevo conservando los gestores, unidades y guardias aprobados. El manifiesto sigue con installationApproved=false, nativeValidation=pending, monitoringEnabled=false y realPilotApproved=false. No son permisos de instalación ni de arranque.

## 1. Condiciones de parada

**Este paquete permite preparar la instalación vacía, pero todavía no autoriza ni implementa el cambio de política para un piloto con escrituras e ISAPI real.** El proxy 6512 rechaza POST/PATCH; commissioning empty rechaza dispositivos/credenciales y el filtro nftables del UID solo permite loopback. El permiso ISAPI de la aplicación no abre nftables. No cambiar flags, suprimir guardias o relajar reglas para hacer funcionar un diagnóstico.

Antes del piloto se requiere otra revisión del perfil operativo: commissioning exclusivo para piloto manual con global deshabilitado, permisos Nginx limitados a inventario/credenciales/diagnóstico manual e historial, bloqueo de activaciones del programador y cambios de monitoreo, egress por UID únicamente al destino/puerto aprobados y guardia/attestation coherentes con esas políticas. La configuración phase=operational no sirve para certificar un piloto sin monitoreo. Paused_import valida global false al arrancar, pero por sí solo no abre la red ni las escrituras del proxy. No se presenta ninguna de estas opciones como atajo.

El transporte servidor–DVR sigue siendo un gate independiente. Requiere HTTPS del DVR con CA verificada o canal cifrado de administración aprobado hasta la red del equipo, con revisión del último tramo y riesgo residual. Un proxy TLS instalado solo en Ubuntu, Digest sobre HTTP, o el túnel SSH del cliente al servidor no protegen por sí solos el tramo Ubuntu–DVR. No enviar credenciales reales por HTTP sin esa protección aprobada. No modificar el DVR ni usar rejectUnauthorized=false/curl -k.

También faltan validaciones nativas del backend completo Node.js 24/PostgreSQL 16, límites cgroup/I/O, nftables efectivo, autenticación SQL exclusiva, DNS/certificados y restauración satisfactoria. Si falta cualquiera de estas evidencias, detenerse antes de instalar/arrancar. Mantener la instancia actual de monitoreo funcionando.

## 2. Verificación local y transferencia futura, sin instalación

Desde PowerShell local, después de autorizar específicamente la transferencia. La contraseña solo se escribe en el prompt de SSH/SCP, nunca en comandos o archivos. El paquete no contiene frontend/Tauri, pruebas, .env, contraseñas o claves privadas; usar el cliente local actualizado 6.5.16. El manifiesto identifica las fuentes del backend de esa versión.

Comandos (líneas completas, sin ejecutarlos dentro del shell Ubuntu):

~~~powershell
Set-Location 'C:\Proyectos\la-plata-it-monitor'
$known = Join-Path $env:TEMP 'laplata-653-known-hosts'
if (!(Test-Path -LiteralPath $known)) { throw 'Falta identidad SSH aprobada' }
$identity = @(& ssh-keygen.exe -lf $known -E sha256)
if ($LASTEXITCODE -ne 0 -or $identity.Count -ne 1 -or $identity[0] -notmatch 'SHA256:gMI6Vkuk\+oNwckZivmmUTmjWLSjb1ate9pLcos/Py0A(?:\s|$)') { throw 'Huella no aprobada' }
$options = @('-o','StrictHostKeyChecking=yes','-o',('UserKnownHostsFile='+$known),'-o','GlobalKnownHostsFile=NUL','-o','KexAlgorithms=curve25519-sha256','-o','HostKeyAlgorithms=ssh-ed25519')
$zip = Join-Path (Get-Location) 'artifacts/la-plata-linux-6517.zip'
$expected = (Get-Content -LiteralPath ($zip+'.sha256') -Raw).Trim().Split(' ')[0]
if ((Get-FileHash -LiteralPath $zip -Algorithm SHA256).Hash -ne $expected) { throw 'SHA local no coincide' }
& ssh.exe @options lpsupp@10.0.111.140 'test ! -e /home/lpsupp/la-plata-linux-6517.zip && test ! -L /home/lpsupp/la-plata-linux-6517.zip && test ! -e /home/lpsupp/la-plata-linux-6517.zip.sha256 && test ! -L /home/lpsupp/la-plata-linux-6517.zip.sha256 && test ! -e /home/lpsupp/la-plata-linux-6517 && test ! -L /home/lpsupp/la-plata-linux-6517'
if ($LASTEXITCODE -ne 0) { throw 'Destino ocupado; no sobrescribir' }
& scp.exe @options $zip ($zip+'.sha256') 'lpsupp@10.0.111.140:/home/lpsupp/'
if ($LASTEXITCODE -ne 0) { throw 'Transferencia incompleta' }
& ssh.exe @options lpsupp@10.0.111.140
~~~

Dentro de Ubuntu, cotejar primero el SHA publicado por canal independiente con el sidecar. Inspeccionar ZIP sin extraer, rechazar rutas absolutas, ../, enlaces y duplicados; luego extraer a directorio nuevo. No ejecutar código del ZIP con sudo desde home.

~~~bash
set -eu
cd /home/lpsupp
sha256sum --check la-plata-linux-6517.zip.sha256
unzip -l la-plata-linux-6517.zip
# Tras aprobar la lista y comparar el SHA publicado:
test ! -e la-plata-linux-6517 && test ! -L la-plata-linux-6517
umask 077
mkdir la-plata-linux-6517
unzip -q la-plata-linux-6517.zip -d la-plata-linux-6517
/usr/bin/node la-plata-linux-6517/linux/production-6517/verify.cjs "$PWD/la-plata-linux-6517" --require-target-runtime
/usr/bin/node la-plata-linux-6517/linux/production-6512/manage.cjs plan "$PWD/la-plata-linux-6517"
~~~

El plan debe mostrar start=false, enable=false, migrate=false, nginxChanges=false, firewallChanges=false. Este punto no valida DB, TLS, nftables ni I/O y no inicia procesos del backend. **Detenerse aquí hasta completar gates y obtener autorización de instalación.** La transferencia no se ejecutó en 6.5.17.

## 3. Preparación permanente futura, con autorización de instalación separada

Un administrador prepara un staging NUEVO root-owned bajo /var/lib/la-plata-it-monitor/staging/la-plata-linux-6517, compara el manifiesto y SHA desde origen aprobado, comprueba todos los padres sin escritura ajena/enlaces y no toca staging 6510/6512. No ejecutar sudo desde un home 0775 o un bundle controlado por otro usuario.

En adelante BUNDLE debe ser exactamente ese staging protegido. Procedimiento detallado: linux/production-6512/INSTALLATION.md del ZIP, usando BUNDLE 6517; no ejecutar transferencias antiguas ni cambiar nombres dentro de las herramientas 6512. El perfil y confirmaciones siguen siendo 6512 deliberadamente.

~~~bash
BUNDLE=/var/lib/la-plata-it-monitor/staging/la-plata-linux-6517
/usr/bin/node "$BUNDLE/linux/production-6517/verify.cjs" "$BUNDLE" --require-target-runtime
/usr/bin/node "$BUNDLE/linux/production-6512/manage.cjs" plan "$BUNDLE"
# SOLO después de autorización de instalación y todos los gates:
sudo /usr/bin/node "$BUNDLE/linux/production-6512/manage.cjs" install "$BUNDLE" --apply --confirm=PREPARE_SINGLE_HOST_6512
~~~

El gestor prepara cuenta, carpetas, unidades y release; hace daemon-reload, sin start/enable, SQL, Nginx o nftables. Deben quedar servicio y timer inactive/disabled. No usar install si existe otra instalación administrada: revisar update/schemaHash/toolingHash y rollback primero. El toolingHash cambia al incorporar este procedimiento: no usar update a ciegas sobre un despliegue anterior.

DBA, bajo autorización propia, crea SOLO laplata_monitor_prod y roles lp_monitor_owner (sin login), lp_monitor_migrator, lp_monitor_admin, lp_monitor_runtime y lp_monitor_backup. Revisar linux/postgresql/01-create.sql; usar contraseñas distintas mediante \password interactivo y no reutilizar secretos. No tocar lp_soporte, su restauración, roles ni respaldos. Debe impedirse el acceso del rol del monitor a otras bases: PUBLIC CONNECT requiere una estrategia HBA/autenticación aprobada y pruebas de denegación, no revocaciones globales improvisadas.

Secretos nuevos únicamente fuera del proyecto: /etc/la-plata-it-monitor/private (root:laplata-monitor, 0750; archivos 0640) y admin (root 0700/archivos 0600). TLS backend y CA, AES aleatorio 32 bytes, token administrativo con hash de servidor y token del operador separado; claves de backup bajo custodia distinta. No mezclar AES del monitor actual ni importar credenciales de producción en la instalación vacía. Los templates no son configuración utilizable.

El migrador futuro exige base exclusiva, servicio detenido y confirmación. Nunca ejecutarlo durante esta etapa:

~~~bash
sudo /usr/bin/node "$BUNDLE/linux/migrate.cjs" "$BUNDLE" --apply --confirm=MIGRATE_EXCLUSIVE_MONITOR_DB
~~~

Después aplicar políticas 02-policy.sql, 03-role-limits.sql y 04-smoke-runtime.sql exclusivamente en la base nueva por DBA autorizado. No hay migraciones nuevas en 6.5.17. Las migraciones existentes dejan global false y sucursales deshabilitadas; no invocar seed de dispositivos. Verificar inventario vacío y ausencia de leases antes del primer start futuro.

## 4. Recursos, red, HTTPS y comprobaciones nativas

- Unidad dedicada sin login, Node absoluto /usr/bin/node, HOST=127.0.0.1 y PORT=8443, SIGTERM, TimeoutStopSec=60, RestartSec=30, StartLimitBurst=3/300s. Backend CPUQuota=25%, MemoryHigh=256M, MemoryMax=512M, TasksMax=128; slice agregada CPUQuota=50%, MemoryMax=768M, TasksMax=192. Son porcentajes de una CPU, no de las dos CPU totales.
- I/O propuesto: lectura 20 MB/s, escritura 10 MB/s, 500/250 IOPS. Verificar major:minor y efecto real en cgroup io.max sobre LVM (raíz auditada 252:0; físico 8:0); no asumir que elegir una capa garantiza el límite. No modificar LVM, montajes o fstab. PostgreSQL compartido queda fuera de esta slice; sus I/O y memoria no están acotados por la unidad Node.
- Presupuesto 56 GiB: aplicación 2, logs 1, backups 20, DB 8, WAL 8, temporales 4, reserva 12 y staging 1. Aviso libre 20 GiB y bloqueo libre 12 GiB; avisos/paradas por áreas según policy.json. Son umbrales/guardias, NO cuotas duras. Acreditar espacio e inodos actuales, retención y observación de crecimiento antes de activar. Las cifras de RAM/disco previas no son una medición de hoy.
- Ubuntu sin BPF_FRAMEWORK: usar nftables por UID dedicado, reglas exactas, verificar nft --check y tráfico de un simulador autorizado; no depender de filtros systemd BPF ni usar flush ruleset. Mantener inicialmente solo loopback y no abrir destinos DVR hasta política piloto revisada/aprobada. No cambiar nftables en esta etapa.
- Nginx exclusivo, upstream HTTPS con verify on/CA/SNI monitor-backend.internal y certificado público/interno confiable por Tauri, DNS aprobado, CORS exacto y sin comodines. El template actual es solo lectura; no sirve para el diagnóstico manual hasta la revisión indicada. No cambiar los vhosts conservados.
- Validar protecciones, attestation, servicio sin sesión SSH, rechazo de credenciales/destinos no autorizados, reinicio controlado y cierre, solo en una ventana autorizada con dispositivos simulados. No ejecutar el laboratorio 6.5.6 en el servidor definitivo.

Tras autorización de primer arranque vacío y gates completos, la salud usa la CA y token externos sin ponerlos en argv:

~~~bash
sudo /usr/bin/node /opt/la-plata-it-monitor/tools/health.cjs
systemctl is-active la-plata-it-monitor.service
systemctl is-enabled la-plata-it-monitor.service
~~~

Aceptar únicamente ready=true, TLS verificado y scheduler_status disabled/paused. health.cjs también permite active por diseño general: el operador debe rechazarlo para este piloto. Verificar base correcta y global false por separado. No habilitar arranque automático para probarlo. Cualquier start debe estar autorizado y puede arrancar dependencias propias guard/network/journal: no ejecutar ahora.

## 5. Primer diagnóstico real, solo tras cerrar todos los bloqueos

1. Aprobar el perfil piloto acotado y transporte servidor–DVR. Mantener global, sucursal y DVR deshabilitados para monitoreo automático. Configurar únicamente la aprobación de servidor del destino 172.168.165.8 y puerto/transporte realmente validados; no permitir subredes enteras ni aprobarse desde el cliente.
2. Configurar en Tauri actualizado la URL HTTPS del monitor con certificado verificado, comprobar conexión y autorizar una sesión administrativa. La URL puede conservarse; el token no debe persistirse.
3. Ejecutar «Registrar sucursales 01–65» explícitamente; verificar deshabilitadas y sin DVR inventados. Detectar el DVR 65 usando credenciales introducidas en el flujo HTTPS administrativo hacia el backend, nunca por chat/repositorio. Confirmar modelo/firmware/canales/HDD antes de registrar. Conservar credenciales cifradas solo en servidor.
4. «Verificar ahora» del único DVR, una vez. Comprobar ID, fecha en Paraguay, señal por canal, HDD y resultados desconocidos sin inventar fallas; abrir historial, cerrar/reabrir el cliente y comprobar persistencia. Ninguna señal confirma grabación.
5. Por acción distinta, «Verificar grabaciones» de 15 minutos; luego 24 horas y 7 días solo si hace falta y autorizando cada consulta. Sin descargas, respetando límites y páginas; ausencia por movimiento no es una falla y búsqueda parcial no confirma ausencia.
6. Observar logs saneados, duración, errores, DB/CPU/RAM/disco; no repetir en ráfaga. Registrar evidencias sin playbackURI, contraseñas ni XML completo sensible. No habilitar monitoreo ni registrar en bloque los 65 DVR.

## 6. Respaldo, recuperación y reversión

Antes del piloto: backup cifrado exclusivo, hash, tamaño acotado, cadena de custodia de claves y restauración satisfactoria en PostgreSQL temporal independiente con red DVR bloqueada/global false. No restaurar sobre la base operativa ni sobre lp_soporte. Recuperar DB y AES como conjunto compatible; no mezclar bases y claves de entornos distintos. Una lista pg_restore no sustituye una restauración comprobada. Preparar retención sin borrado automático de respaldos conservados.

Si no se instaló nada no hay cambios de servidor que revertir. Si falla una futura preparación, conservar staging/artefactos y revisar sin limpiezas masivas. Tras instalación autorizada, detener/deshabilitar únicamente unidades propias, pausar global antes de cambio y conservar DB/secretos/historia; no detener el monitor actual por probar. El gestor rollback requiere instalación administrada, servicio disabled/detenido, release previo verificado y schemaHash/toolingHash compatibles; no revierte esquema. Con tooling distinto se necesita plan específico. No borrar usuarios, tablas nft o sitios anteriores, ni arrancar Soporte IT automáticamente.

El corte desde el monitor existente requiere otra autorización y evidencia de que hay un solo programador real. Este piloto manual no exige detenerlo ni importar sus datos.

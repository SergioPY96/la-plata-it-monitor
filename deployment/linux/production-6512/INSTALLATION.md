# Procedimiento 6.5.12 — NO EJECUTADO / requiere autorización

Todos los comandos sobre Ubuntu son para una ventana posterior. Este trabajo no se conecta al host. No ejecutar las fases C–E de 6.5.10 con el nuevo perfil; solo se reutilizan las herramientas expresamente listadas. El paquete 6.5.10/staging y los datos de Soporte no se modifican.

## 1. Transferir y verificar un staging NUEVO

Cotejar el SHA publicado fuera del ZIP y la huella SSH ya verificada ED25519 SHA256:gMI6Vkuk+oNwckZivmmUTmjWLSjb1ate9pLcos/Py0A. Usar el mismo known_hosts privado y opciones StrictHostKeyChecking/Kex/HostKeyAlgorithms de6.5.11, con credenciales interactivas, nunca parámetros. La transferencia se hará a una ruta nueva la-plata-linux-6512, sin sobrescribir6510. No ejecutar el helper6511: fija intencionalmente el hash anterior.

```powershell
Set-Location 'C:\Proyectos\la-plata-it-monitor'
$known=Join-Path $env:TEMP 'laplata-653-known-hosts'
if(!(Test-Path -LiteralPath $known)){throw 'Falta known_hosts aprobado'}
$fp=@(& ssh-keygen.exe -lf $known -E sha256)
if($LASTEXITCODE -ne 0 -or $fp.Count -ne 1 -or $fp[0] -notmatch 'SHA256:gMI6Vkuk\+oNwckZivmmUTmjWLSjb1ate9pLcos/Py0A(?:\s|$)'){throw 'Identidad no aprobada'}
$options=@('-o','StrictHostKeyChecking=yes','-o',('UserKnownHostsFile='+$known),'-o','GlobalKnownHostsFile=NUL','-o','KexAlgorithms=curve25519-sha256','-o','HostKeyAlgorithms=ssh-ed25519')
$zip=Join-Path (Get-Location) 'artifacts/la-plata-linux-6512.zip'
$expected=(Get-Content ($zip+'.sha256') -Raw).Trim().Split(' ')[0]
if((Get-FileHash -LiteralPath $zip -Algorithm SHA256).Hash -ne $expected){throw 'SHA local no coincide'}
# Tras aprobar copia, solo a destino nuevo. Verificar ausencia antes de SCP:
& ssh.exe @options lpsupp@10.0.111.140 'test ! -e /home/lpsupp/la-plata-linux-6512.zip && test ! -L /home/lpsupp/la-plata-linux-6512.zip && test ! -e /home/lpsupp/la-plata-linux-6512'
if($LASTEXITCODE -ne 0){throw 'Revisar destino; no sobrescribir'}
& scp.exe @options $zip ($zip+'.sha256') 'lpsupp@10.0.111.140:/home/lpsupp/'
if($LASTEXITCODE -ne 0){throw 'Copia incompleta'}
& ssh.exe @options lpsupp@10.0.111.140
```

En Ubuntu, cotejar además el SHA contra el publicado en el informe final por canal separado; luego:

```bash
set -eu
cd /home/lpsupp
sha256sum --check la-plata-linux-6512.zip.sha256
test ! -e la-plata-linux-6512
test ! -L la-plata-linux-6512
umask 077
mkdir la-plata-linux-6512
unzip -q la-plata-linux-6512.zip -d la-plata-linux-6512
/usr/bin/node la-plata-linux-6512/linux/production-6512/verify.cjs "$PWD/la-plata-linux-6512" --require-target-runtime
```

No privilegios desde home. Un administrador copia a staging nuevo root-owned `/var/lib/la-plata-it-monitor/staging/la-plata-linux-6512`, coteja SHA/manifiesto y propietarios sin enlaces/escritura ajena; no cambia el staging6510. Si ya existe, no sobreescribir ni mezclar.

## 2. Inspección antes de archivos de instalación

Leer README/policy, confirmar todos los pendientes y aceptación de almacenamiento sin cuota dura. `df -B1 /`, `df -i /`, `findmnt -T /`, `systemd --version`, `node --version`, existencia nft, id disponible, ss sin listener8443 y servicios Soporte aún preservados. No instalar paquetes ni alterar reglas para obtener un verde.

```bash
BUNDLE=/var/lib/la-plata-it-monitor/staging/la-plata-linux-6512
/usr/bin/node "$BUNDLE/linux/production-6512/manage.cjs" plan "$BUNDLE"
```

plan solo verifica archivos y devuelve start/enable/migrate/nginx/firewall=false. Los comandos de escritura siguientes necesitan autorización de instalación distinta de transferir.

## 3. Preparación de archivos (futura, con autorización)

```bash
sudo /usr/bin/node "$BUNDLE/linux/production-6512/manage.cjs" install "$BUNDLE" --apply --confirm=PREPARE_SINGLE_HOST_6512
```

El gestor comprueba Linux/root, bundle protegido, servicio parado, ausencia de nombres/unidades/rutas colisionadas y al menos56GiB libres en ext4. Crea solo la cuenta sin login laplata-monitor, directorios propios y release/tools/unidades/drop-in propio/journal config. Hace daemon-reload; **no start, enable, nft, SQL, Nginx, particiones o mounts**. private/admin quedan vacíos. Conserva deployment.json root0600 y current hacia release. Si hay fallo parcial, conservar evidencias y revisar; no borrar carpetas/bases ni reintentar como si fuera una instalación nueva.

Preparar secretos nuevos desde templates externos del bundle: backend.env/service.json/commissioning.json phase=empty, AES32bytes, TLSleaf/CA y token hash/operador separado. HOST127.0.0.1,PORT8443,PGHOST127.0.0.1,PGPORT5432,PGDATABASElaplata_monitor_prod,PGUSERlp_monitor_runtime; ISAPI targets vacíos. Archivos private0640 root:laplata-monitor, admin0600root. No usar .env ni copiar AES del monitor anterior.

DBA autoriza aparte creación SOLO de base/roles nuevos mediante linux/postgresql/01-create.sql, contraseñas por \password y migrate.cjs con confirmación MIGRATE_EXCLUSIVE_MONITOR_DB. Luego02-policy,03-role-limits y04-smoke-runtime conectados exclusivamente a laplata_monitor_prod. Los comandos concretos usan los scripts originales y el BUNDLE nuevo, nunca lp_soporte o su restauración. No importar datos, cambiar ACL/auth globales o migrar bases antiguas por esta instalación. No hay SQL nuevo de esquema.

## 4. Política efectiva y aprobación de host, todavía antes del backend

Instalar el drop-in io-limits renderizado en laplatamonitor.slice.d con dispositivo real del ext4/LVM; conservar sus datos, major:minor y evidencia io.max/rendimiento. No cambiar LVM/particiones/fstab. Sin ese drop-in no arranca la guardia. Cgroups/IO deben comprobarse con prueba temporal autorizada del mismo host antes del backend, con CPU/RAM acotados, no un test que llene disco o fuerce OOM.

Obtener UID de laplata-monitor, renderizar exclusivamente la tabla nueva (output a admin/monitor.nft0600), revisar y comprobar con nft --check --file. La primera carga para probar reglas es una operación de red autorizada por separado. No usar flush ruleset ni eliminar otras tablas. Guardar copia del estado de la tabla propia antes de cualquier cambio posterior.

```bash
# Sustituir APPROVED_UID por el UID numerico real ya revisado; comando solo renderiza:
/usr/bin/node "$BUNDLE/linux/production-6512/network.cjs" render APPROVED_UID
```

Native pruebas mínimas de red: únicamente UID dedicado puede conectar PG127.0.0.1:5432; TLSloopback8443 funciona, acceso externo8443 y egress a un simulador loopback no aprobado se rechazan; IPv6/DNS no pasan. No enviar un paquete de prueba a DVR reales ni a servicios ajenos. Comprobar también listeners y reglas globales que puedan negar el flujo. El nftCLI/modelo de build no sustituye pruebas de paquetes.

Calcular hash normalizado del JSON de `nft -j -nn list table inet laplata_monitor` con network.normalized/hash, SHA binario real `/usr/bin/node`, UID, dispositivo major:minor y ruta WAL confirmada. Guardar host-approval.json root0600 desde template, con referencia real de aprobación/sondas. No aprobar un hash de tabla sin revisar su semántica. El template NOT_AUTHORIZED no funciona. Ensure-network solo reconoce el render exacto phase=empty y ese hash; después de reinicio recrea solo su tabla ausente y la valida, nunca reemplaza otra distinta.

Renderizar vhost nuevo nginx.conf.template con FQDN/certs aprobados, root/CA exclusivo, API solo lectura, upstream HTTPS127.0.0.1:8443 verifyon/SNI monitor-backend.internal. Certificados frontend confiables para Tauri, renovación y permisos root protegidos. Syslog del proxy al namespacejournal propio (validar socket/permisos/AppArmor; no crear logrotate global); no copiar templates literales. `nginx -t` antes de reload autorizado, sin modificar sitios conservados.

## 5. Estado de entrega y primer start separado

Antes de autorizar start, registrar todos los resultados SQL/host/rutas/I/O/red/TLS y verificar:

```bash
systemctl is-active la-plata-it-monitor.service
systemctl is-enabled la-plata-it-monitor.service
systemctl is-active la-plata-it-monitor-guard.timer
systemctl is-enabled la-plata-it-monitor-guard.timer
```

Esperado inactive/disabled. No lanzar enable/start para comprobarlo. No hay prueba de salud HTTP con backend detenido.

Un primer start posterior, explícitamente autorizado, activará solo dependencias propias network/journal/guard/timer y backend; guardia puede cargar la tabla propia previamente aprobada si falta. No se habilita autostart por instalar archivos. Guardia debe pasar y renovar estado; backend requiere attestation y initial-check empty. `health.cjs` compartido usa token desde admin y CA desde private, devuelve schedulerdisabled/paused y TLSverificado. No aceptar active. Comprobar fecha, loopback, lecturas API y rechazo de escrituras; no disparar ISAPI/grabaciones.

El timer revisa recursos/seguridad, no diagnósticos de equipos. Activar inventario/egress DVR/monitoreo o hacer corte desde sucursal22 es una fase posterior independiente, con pares IP/puerto aprobados en servidor, revisión del modo inicial y destinoSSRFinventariado. No editar JSON para eludir gates.

## Backup y recuperación en servidor único

Preparar PGbackup perfil separado, passfile0600 y destinatarioCMS. Unidad manual bounded-backup, sin timer ni autostart. Solo ejecuta contra DB/rol exclusivos y stream acotado; jamás la CLI histórica backup.cjs. Custodiar AES/TLS/roles y clave de descifrado fuera del runtime y conservar copia cifrada recuperable fuera del dominio de fallo del disco, mediante el procedimiento corporativo autorizado, sin requerir otro servidor de la aplicación.

La restauración de ensayo se planifica en el mismo Ubuntu únicamente en ventana autorizada, clúster temporal/directorio/puerto alto propios y cuotas de procesos/I/O/tiempo, sin alterar clúster16/main, sin iniciar el backend y sin DVR. Debe presupuestarse aparte su pico de disco. No se ejecuta el laboratorio6.5.6 ni se exige VM nueva. En esta etapa no se ejecutó restauración nativa; es pendiente real de producción.

## Actualización y rollback

Instalación no iniciada: no hay cambio operativo que revertir; conservar staging y hashes, sin limpieza automática. Si una futura instalación parcial falla, revisar artefactos/usuario/unidades exactos del expediente; no borrar por comodines ni retirar datos de Soporte.

Update/rollback del gestor exigen backend parado y explícitamente disabled, schemaHash y toolingHash idénticos. No migran ni arrancan, conservan release anterior y cambian current por rename atómico. No intercambian políticas/units con el gestor6.5.10. Si cambia toolingHash (unidades, red, guardias o docs), requiere plan de actualización de políticas y autorización aparte; no copiar scripts sueltos sobre los activos. El rollback automático de esquema no existe.

```bash
sudo /usr/bin/node "$BUNDLE/linux/production-6512/manage.cjs" update "$BUNDLE" --apply --confirm=PREPARE_SINGLE_HOST_6512
sudo /usr/bin/node "$BUNDLE/linux/production-6512/manage.cjs" rollback "$BUNDLE" --apply --confirm=PREPARE_SINGLE_HOST_6512
```

Solo ejecutar la acción correspondiente, no ambas como receta. Paradas/disable previos son acciones administrativas autorizadas por separado. Para retirar una instalación inicial en una futura ventana: detener/deshabilitar solo backend y timer propios, mantener datos/secretos/backups, restaurar únicamente el vhost nuevo y unidades propias según expediente y validar antes de reload. Conservar la tabla nft dedicada mientras exista cualquier proceso/socket del UID; su eliminación requiere autorización específica y comprobar alcance. Nunca flush global ni arrancar Soporte automáticamente. Ante duda mantener parado y escalar.
### Observación administrativa para host-approval (futura, solo lectura)

Con herramientas ya instaladas/protegidas y tabla nueva revisada/cargada en una ventana autorizada, este comando imprime únicamente UID y hashes, sin credenciales; no firma ni habilita el host:

```bash
sudo /usr/bin/node -e 'const fs=require("node:fs"),c=require("node:child_process"),n=require("/opt/la-plata-it-monitor/tools/production-6512/network.cjs"),g=require("/opt/la-plata-it-monitor/tools/production-6512/guard.cjs");console.log(JSON.stringify({uid:Number(c.execFileSync("/usr/bin/id",["-u","laplata-monitor"],{encoding:"utf8"}).trim()),nodeSha256:g.fileHash("/usr/bin/node"),nftSha256:n.hash(n.normalized(c.execFileSync("/usr/sbin/nft",["-j","-nn","list","table","inet","laplata_monitor"],{encoding:"utf8"})))}));'
findmnt -n -o MAJ:MIN -T /
```

El MAJ:MIN del filesystem no prueba por sí solo qué capa LVM limita efectivamente I/O: cotejar con io.max y evidencia de rendimiento antes de aprobar ioDevice. Guardar aprobación0600root con referencia de las sondas y confirmar rutaWAL, sin tocar otras bases/servicios. No modificar el JSON para conseguir un verde sin pruebas.
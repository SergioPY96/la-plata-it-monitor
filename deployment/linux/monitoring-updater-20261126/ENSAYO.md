# Repetición del ensayo aislado

Estado del ensayo del 26/11/2026: **bloqueado en el arranque protegido**. La emulación local TCG no completó la autenticación PostgreSQL dentro de los 2 s del guardián con CPU 5 %. No aumentar su cuota, cambiar el método de autenticación, extender sus deadlines ni sustituir sus atestaciones para declarar aprobado el ensayo.

El disco del ensayo conserva las evidencias SQL; ya contiene 020 y no debe reutilizarse como origen 019. Para repetir desde cero se crea otro overlay con nombre distinto, sin borrar el anterior. No usar estos comandos contra el servidor de producción.

## Fuentes y aislamiento

- Base local: `%LOCALAPPDATA%\LaPlataMonitorLabs\phase11`, conservada, Ubuntu 24.04, Node 24.18.1 y PostgreSQL 16.15.
- QEMU portátil e imagen Ubuntu verificados por los hashes fijados en `start-lab.cjs`; no se instala un servicio Windows.
- `restrict=on`, único host-forward SSH `127.0.0.1:22442`. La única salida auxiliar es un proxy de paquetes públicos Ubuntu por un reverse-forward SSH; no acepta otros destinos ni escrituras.
- Overlay ext4 de 72 GiB **virtuales y dispersos**: no reserva 72 GiB del host ni crea cuotas. Revisar espacio real en C:; el ensayo pequeño no debe ampliarse a cargas de disco no acotadas. Este disco no reproduce la topología LVM de producción.
- Los nombres de base, usuario y direcciones 10.0.111.140/ens18 se reproducen **dentro del invitado**; no se contacta esa IP real. Los 63 DVR usan direcciones documentales, no tienen permisos ISAPI activos y sus vencimientos son futuros.
- Solo claves, CA y contraseñas nuevas ficticias en el invitado; no se instala confianza en Windows ni se leen archivos DPAPI.

## Preparación local

En PowerShell local, con el ensayo anterior apagado:

```powershell
Set-Location 'C:\Proyectos\la-plata-it-monitor'
$env:LAPLATA_LAB_INSTANCE='updater019020-try2'
node deployment/linux/monitoring-updater-20261126/start-lab.cjs
```

Dejar ese proceso abierto. En otra terminal con el mismo `LAPLATA_LAB_INSTANCE`, iniciar `lab-package-proxy.cjs`. El proxy escribe su puerto local en `proxy.json` de esa instancia. Establecer el reverse-forward con la clave **exclusiva del laboratorio**, sin usar credenciales de producción:

```powershell
$env:LAPLATA_LAB_INSTANCE='updater019020-try2'
$labDir=Join-Path $env:LOCALAPPDATA 'LaPlataMonitorLabs\updater019020-try2'
$proxy=Get-Content (Join-Path $labDir 'proxy.json') -Raw | ConvertFrom-Json
ssh -N -R "18080:127.0.0.1:$($proxy.port)" -p 22442 -i (Join-Path $labDir 'lab-key') -o BatchMode=yes -o StrictHostKeyChecking=yes -o "UserKnownHostsFile=$(Join-Path $labDir 'known_hosts')" lab@127.0.0.1
```

En una tercera terminal con la misma variable:

```powershell
node deployment/linux/monitoring-updater-20261126/lab-ssh.cjs deployment/linux/monitoring-updater-20261126/lab-host-prepare.sh
node deployment/linux/monitoring-updater-20261126/lab-input.cjs
```

`lab-host-prepare.sh` actúa exclusivamente sobre el invitado conocido: amplía su partición virtual, instala nftables desde Ubuntu y protege la distribución Node ya verificada como root. No aplica esos cambios al host ni al servidor Ubuntu real.

Empaquetar y transferir las entradas de esa instancia, junto con `lab-provision.py` y `native-rehearsal.cjs`, mediante SCP al único destino local `lab@127.0.0.1`, puerto 22442 y los mismos parámetros de clave/known_hosts. Extraer `input.tar.gz` en una carpeta nueva `/home/lab/updater-input`. Ejecutar dentro del invitado:

```sh
test "$(hostname)" = monitor-phase11-lab
sudo python3 /home/lab/lab-provision.py
```

Si falla, **detener el ensayo** y registrar journal/status; no aplicar el paquete ni generar NATIVE-VERIFIED.json. El aprovisionador exige una raíz de aplicación inexistente para no sobrescribir un ensayo anterior.

## Ensayo completo pendiente

Si el perfil protegido arranca, copiar el paquete a una carpeta root nueva `/var/lib/la-plata-it-monitor-pilot/staging/updater019020`; todos los directorios y archivos deben quedar protegidos según README.md. Verificar el manifiesto externo antes de ejecutar:

```sh
sudo /usr/bin/node /home/lab/native-rehearsal.cjs 46466dc1db1b00bd89d47134a70218aa989e4f0f8e22907cec6c29884ca2d310
```

Este harness usa las operaciones reales del adaptador y el guardián real; no devuelve atestaciones falsas. Debe preparar/restaurar el respaldo protegido, migrar, publicar y arrancar el backend nuevo, comprobar datos e intervalos, alterar **solo el release nuevo del laboratorio**, demostrar el rechazo del guardián y recuperar el backend anterior sobre 020. Después debe comprobarse también el flujo CLI completo en otra instancia 019 limpia, utilizando evidencia nativa revisada; no restaurar destructivamente producción para repetirlo.

`native-sql-updater.cjs` y `restore-lab-fixture.py` son ensayos separados de SQL/publicación y restauración ficticia. Sus resultados **no autorizan** el arranque protegido ni sirven como recibo nativo. No ejecutar el ensayo SQL parcial antes del completo en una misma base: consume la transición 019→020.

## Finalización

Antes de apagar, exportar exclusivamente evidencias sin secretos. En el invitado conocido:

```sh
test "$(hostname)" = monitor-phase11-lab
sudo systemctl stop la-plata-it-monitor-pilot.service la-plata-it-monitor-pilot-guard.timer la-plata-it-monitor-pilot-backup.timer la-plata-it-monitor-pilot-guard.service
sudo systemctl poweroff
```

Confirmar que termina QEMU y desaparece el listener 22442. Cerrar el reverse-forward y el proxy identificados de esa instancia. Conservar el overlay, el paquete, los respaldos cifrados y evidencias; no forzar borrados ni tocar el disco base phase11.

# Etapa 6.5.2 — Guía manual de laboratorio (VM 10.0.111.9)

Copiar/ejecutar cada comando individual dentro de la VM por RDP, en PowerShell 5.1 elevado. No incluir el texto del prompt `PS C:\...>`. Si aparece `>>` por un pegado incompleto, Ctrl+C y volver a copiar la línea completa. No cambiar ExecutionPolicy, SSH, WinRM, firewall ni confianza TLS global. Revisar y firmar los scripts según la política de IT.

Esta guía prepara e instala **solo cuando el operador ejecuta los comandos manuales**. No se ejecutó ninguna instalación en la VM desde Codex. El backend operativo/sucursal 22 no forma parte del laboratorio.

## Contenido y aislamiento

- `release/`: backend original, migrador/SQL existentes y dependencias de producción fijadas; sin frontend, Tauri, `.env`, claves ni archivos de pruebas. Sus scripts de negocio no fueron cambiados.
- `management/`: copias exactas de los scripts ya existentes de 6.5/6.5.1; no se duplica el administrador de servicios.
- `lab/`: preparador manual de certificado/clúster, cliente de validación y simulador en memoria. No son adaptadores de producción ni se incorporan al release.
- `bundle-manifest.json`: hashes de todos los archivos; el ZIP se entrega con un SHA-256 aparte que IT debe aprobar por otro canal.

Los secretos de laboratorio se generan al ejecutar Prepare: nuevas contraseñas aleatorias, nueva AES de 32 bytes y token nuevo. Nunca se copian claves, datos o credenciales de producción. HTTPS y PostgreSQL escuchan exclusivamente en loopback, con puertos libres guardados en `lab-state.json`. El servicio queda sin dispositivos y con monitoreo deshabilitado. La simulación crea otro esquema efímero, usa los módulos reales y un transporte inyectado sin sockets; no concede permisos ISAPI persistidos. El esquema público del servicio no se habilita ni recibe DVR.

## 1. Node.js x64 — primer paso

Obtener un MSI x64 **aprobado de la serie Node.js 22.x** (o versión posterior compatible ya validada por IT) desde [nodejs.org](https://nodejs.org/en/download). Contrastar el SHA-256 con el archivo SHASUMS256 firmado de esa publicación y registrar el hash aprobado. No usar mirrors ni enlaces recibidos sin verificar. Las publicaciones oficiales incluyen MSI y sumas, por ejemplo [archivo de publicaciones](https://nodejs.org/download/release/).

Copiarlo a `C:\Transfer\node-x64-approved.msi`. No se incluye un instalador externo dentro del paquete ni se inventa un hash.

```powershell
$nodeMsi = 'C:\Transfer\node-x64-approved.msi'
$nodeHash = Read-Host 'SHA-256 aprobado del MSI de Node'
if ($nodeHash -notmatch '^[A-Fa-f0-9]{64}$' -or (Get-FileHash -LiteralPath $nodeMsi -Algorithm SHA256).Hash -ne $nodeHash) { throw 'MSI no aprobado' }
if ((Get-AuthenticodeSignature -LiteralPath $nodeMsi).Status -ne 'Valid') { throw 'Firma del MSI no válida' }
Start-Process msiexec.exe -ArgumentList @('/i',('"'+$nodeMsi+'"')) -Wait
```

En el asistente, instalar Node/npm x64. No seleccionar herramientas opcionales que descarguen Chocolatey, Python o compiladores: el backend utiliza dependencias JavaScript. Cerrar y abrir PowerShell elevado y comprobar:

```powershell
node.exe --version
npm.cmd --version
```

## 2. Descomprimir el paquete aprobado

Copiar ZIP y su SHA-256 aprobado a `C:\Transfer`. Revisar el hash antes de extraer. El directorio de salida debe ser nuevo.

```powershell
$zip = 'C:\Transfer\la-plata-vm-652.zip'
$zipHash = Read-Host 'SHA-256 aprobado del paquete La Plata'
if ($zipHash -notmatch '^[A-Fa-f0-9]{64}$' -or (Get-FileHash -LiteralPath $zip -Algorithm SHA256).Hash -ne $zipHash) { throw 'Paquete no aprobado' }
if (Test-Path -LiteralPath 'C:\LaPlataBundle652') { throw 'La carpeta de salida debe ser nueva' }
Expand-Archive -LiteralPath $zip -DestinationPath 'C:\LaPlataBundle652'
$bundle = 'C:\LaPlataBundle652'
$lab = 'C:\LaPlataLab652'
node.exe "$bundle\lab\lab.cjs" verify-bundle
if ($LASTEXITCODE -ne 0) { throw 'Detener: paquete modificado o incompleto' }
```

No ejecutar npm install dentro del release: se entrega `node_modules` de producción instalado desde el lock, offline y sin scripts de instalación. No copiar el proyecto operativo ni un `.env` existente.

## 3. PostgreSQL exclusivo del laboratorio

Obtener ZIP x64 de binarios PostgreSQL aprobado, preferentemente la serie 18 utilizada para validar esta entrega. La [página oficial de Windows](https://www.postgresql.org/download/windows/) enlaza los [binarios de EDB](https://www.enterprisedb.com/download-postgresql-binaries). Revisar procedencia y SHA-256 por el canal aprobado de IT; no usar un instalador que registre el servicio PostgreSQL habitual. No apuntar al PostgreSQL operativo.

```powershell
$pgZip = 'C:\Transfer\postgresql-x64-approved.zip'
$pgHash = Read-Host 'SHA-256 aprobado del ZIP PostgreSQL'
if ($pgHash -notmatch '^[A-Fa-f0-9]{64}$' -or (Get-FileHash -LiteralPath $pgZip -Algorithm SHA256).Hash -ne $pgHash) { throw 'Binarios PostgreSQL no aprobados' }
if (Test-Path -LiteralPath 'C:\LaPlataPg652') { throw 'La carpeta PostgreSQL debe ser nueva' }
Expand-Archive -LiteralPath $pgZip -DestinationPath 'C:\LaPlataPg652'
$pgBin = 'C:\LaPlataPg652\pgsql\bin'
& "$pgBin\initdb.exe" --version
& "$pgBin\pg_ctl.exe" --version
```

Si el ZIP tiene otra estructura, ajustar únicamente `$pgBin` al directorio que contiene ambos ejecutables. Si falta una DLL de Microsoft Visual C++, detener y aprovisionar el runtime oficial aprobado correspondiente; no descargar DLL sueltas. No se cambia una instalación PostgreSQL existente.

## 4. Crear el laboratorio y HTTPS ficticio

```powershell
& "$bundle\lab\Lab.ps1" -Action Prepare -LabRoot $lab -PgBin $pgBin -Apply
if ($LASTEXITCODE -ne 0) { throw 'No continuar si falló Prepare' }
$state = Get-Content -LiteralPath "$lab\lab-state.json" -Raw | ConvertFrom-Json
```

El script reutiliza `ServiceTools.psm1` para proteger carpetas antes de escribir secretos. Genera un certificado RSA/SHA-256 de 30 días con SAN localhost/127.0.0.1, sin instalarlo en ningún almacén. La serialización PEM no implementa un cifrador nuevo: usa RSA/.NET y codifica el formato PKCS#1 para el backend existente. AES y credenciales son nuevas y ficticias. Los directorios quedan separados:

```text
C:\LaPlataBundle652\release        backend limpio, lectura/ejecución
C:\LaPlataLab652\private           configuración, AES ficticia y HTTPS
C:\LaPlataLab652\admin             administración SQL/token de laboratorio; solo administradores/SYSTEM
C:\LaPlataLab652\pgdata            clúster NUEVO independiente
C:\LaPlataLab652\pglog             logs PostgreSQL
C:\LaPlataLab652\service           wrapper futuro; aún no existe
C:\LaPlataLab652\logs              logs backend futuros; aún no existe
```

Prepare usa initdb y arranca temporalmente **solo su clúster** para reutilizar el migrador SQL existente. Crea una base `laplata_lab_652_<hex>` y un rol runtime sin superusuario, CREATE/DROP ni DELETE. Elimina exclusivamente las sucursales de semilla en esa base nueva y crea la sucursal ficticia 64, sin dispositivos. Conserva el monitoreo deshabilitado. Luego detiene PostgreSQL. No registra servicios ni cambia datos operativos. Si falla, conservar el laboratorio parcial protegido para revisión; no repetir sobre la misma carpeta ni iniciar un servicio.

No imprimir `private\backend.env`, claves o `admin\*.json`. Los comandos de validación leen esos archivos en memoria y nunca presentan los secretos.

## 5. PostgreSQL disponible tras reinicio/cierre de sesión

Para esta prueba, no basta iniciar pg_ctl desde una consola de usuario. Se requiere registrar **manualmente un segundo servicio exclusivamente de laboratorio**, `LaPlataITMonitorPgLab652`, usando LocalService sin contraseña Windows. La sintaxis de registro y desregistro pertenece a [pg_ctl oficial](https://www.postgresql.org/docs/18/app-pg-ctl.html). No ejecutar si IT no autoriza registrar este servicio de laboratorio.

```powershell
if (Get-Service LaPlataITMonitorPgLab652 -ErrorAction SilentlyContinue) { throw 'Ya existe; no reemplazar' }
& "$pgBin\pg_ctl.exe" register -N LaPlataITMonitorPgLab652 -D "$lab\pgdata" -U 'NT AUTHORITY\LocalService' -S auto
if ($LASTEXITCODE -ne 0) { throw 'No continuar; revisar registro PostgreSQL' }
sc.exe sidtype LaPlataITMonitorPgLab652 unrestricted
if ($LASTEXITCODE -ne 0) { throw 'No continuar; falló el SID de PostgreSQL' }
$pgSid = ([Security.Principal.NTAccount]::new('NT SERVICE','LaPlataITMonitorPgLab652')).Translate([Security.Principal.SecurityIdentifier]).Value
icacls.exe "$lab\pgdata" /grant ('*'+$pgSid+':(OI)(CI)M') /T /Q
if ($LASTEXITCODE -ne 0) { throw 'No continuar; revisar ACL de pgdata' }
icacls.exe "$lab\pglog" /grant ('*'+$pgSid+':(OI)(CI)M') /T /Q
Start-Service LaPlataITMonitorPgLab652
Get-CimInstance Win32_Service -Filter "Name='LaPlataITMonitorPgLab652'" | Select-Object Name,State,StartName,StartMode
```

Las ACL recursivas se aplican únicamente a los directorios NUEVOS indicados, nunca a otro pgdata ni a Program Files/Windows. Verificar LocalService y estado Running. La cuenta común LocalService no recibe permisos generales: la escritura se concede al SID específico del servicio PG. El servidor escucha solo 127.0.0.1, con puerto propio y SCRAM; no requiere reglas de firewall. Los administradores tienen acceso para mantenerlo.

## 6. Validación de diagnósticos simulados — antes de instalar backend

```powershell
node.exe "$bundle\lab\lab.cjs" simulate $lab
if ($LASTEXITCODE -ne 0) { throw 'No instalar backend; simulación fallida' }
```

Comprueba 16 canales, apertura tras dos fallas, seguimiento concurrente, dos éxitos para recuperación, tres notificaciones, reservas entre instancias y reinicio sin duplicados. Usa factories existentes de diagnóstico/monitoreo/incidencias con un transporte en memoria. No abre sockets ISAPI, no busca grabaciones y no convierte direcciones documentales en destinos autorizados del servicio. Opera en un esquema `lab_sim_<hex>` separado y lo borra al finalizar. No modifica el inventario público. Si se fuerza una terminación, ese esquema puede quedar para revisión, pero el servicio no tiene USAGE sobre él ni autorizaciones ISAPI para esos dispositivos.

## 7. WinSW 2.12.0 aprobado y Plan del backend

Obtener WinSW-x64.exe exclusivamente de la [publicación oficial 2.12.0](https://github.com/winsw/winsw/releases/tag/v2.12.0). Guardarlo como `C:\Transfer\WinSW-x64.exe`. Registrar SHA-256 aprobado independiente: calcularlo del mismo archivo sin validación de procedencia no lo convierte en confiable. Revisar `management\THIRD-PARTY.md`. .NET Framework 4.8.1 está detectado en la VM; confirmar el artefacto elegido. No se incluye un EXE no verificado en el ZIP.

```powershell
$winswHash = Read-Host 'SHA-256 aprobado de WinSW 2.12.0 x64'
$manage = "$bundle\management\Manage-Service.ps1"
& $manage -Action Plan -ServiceRoot "$lab\service" -ReleaseRoot "$bundle\release" -NodePath 'C:\Program Files\nodejs\node.exe' -ConfigFile "$lab\private\service.json" -LogRoot "$lab\logs"
```

Revisar que el XML use LocalService, Node/entry del release correcto, configuración privada de laboratorio, inicio automático retrasado, timeout de 60 s, recuperación 30/120 s y luego ninguna acción, logs rotados 10 MiB/ocho archivos. No contiene valores secretos. No cambiar el script ni XML para permitir HTTP, LocalSystem, URLs arbitrarias o parámetros secretos.

## 8. Instalar backend manualmente — queda detenido

```powershell
$secretFiles = Get-ChildItem -LiteralPath "$lab\private" -File | Select-Object -ExpandProperty FullName
& $manage -Action Install -ServiceRoot "$lab\service" -ReleaseRoot "$bundle\release" -NodePath 'C:\Program Files\nodejs\node.exe' -ConfigFile "$lab\private\service.json" -LogRoot "$lab\logs" -WrapperSource 'C:\Transfer\WinSW-x64.exe' -ApprovedWrapperSha256 $winswHash -SecretFiles $secretFiles -Apply
& $manage -Action Status -ServiceRoot "$lab\service"
```

Se reutiliza el administrador original; rechaza servicios existentes, hashes no aprobados, carpetas de servicio/logs existentes y releases con `.env`. Deja detenido y valida manifiesto/identidad antes de acciones posteriores. Revisar ACL con `Get-Acl`: administradores/SYSTEM control total; SID del backend RX al código/wrapper, R a archivos privados y M solo a sus logs. **No** conceder al backend acceso a `admin`, `pgdata` o `pglog`, ni escritura al código. Su rol SQL solo permite operaciones de aplicación, no DDL/borrado.

## 9. Iniciar, salud y logs

```powershell
& $manage -Action Start -ServiceRoot "$lab\service" -Apply
node.exe "$bundle\lab\lab.cjs" health $lab
Get-CimInstance Win32_Service -Filter "Name='LaPlataITMonitor'" | Select-Object Name,State,StartName,StartMode
sc.exe qc LaPlataITMonitor
sc.exe qfailure LaPlataITMonitor
Get-ChildItem -LiteralPath "$lab\logs" -File
```

Health valida el propietario del listener PostgreSQL, data_directory, identificador del clúster y base de laboratorio antes de operar; el cliente HTTPS confía explícitamente solo en el certificado ficticio y usa el token desde admin en memoria. Debe informar ready=true, scheduler=disabled, certificado validado e inventario vacío. No instalar el certificado en Windows ni desactivar TLS para que pase. El backend se prueba como servicio con inventario vacío; la detección simulada se validó aparte, no se afirma que esos DVR ficticios estén monitoreados por SCM.

## 10. Reinicio, recuperación y ausencia de sesión

1. Registrar fecha/hora UTC y logs actuales. Ejecutar Restart y repetir Health:

```powershell
& $manage -Action Restart -ServiceRoot "$lab\service" -Apply
node.exe "$bundle\lab\lab.cjs" health $lab
```

2. Cerrar completamente la sesión Windows (no solo la ventana de RDP), esperar al menos un minuto, volver a entrar por RDP. Reabrir PowerShell elevado, redefinir `$bundle`, `$lab`, `$manage`, repetir Status/Health y revisar logs. Ambos servicios deben permanecer activos sin consola abierta.
3. Reiniciar **solo la VM de laboratorio**, si está autorizado. Después del arranque entrar por RDP y repetir Status/Health. PostgreSQL arranca automáticamente; backend, retrasado. Si PG tarda, Health puede dar 503 y luego recuperarse; no activar DVR para probarlo.
4. Para comprobar recuperación por caída, en una ventana de mantenimiento exclusiva de la VM, obtener el PID de Node desde el JSON `service_started` del log, verificar con CIM que su ExecutablePath es el Node aprobado y que CommandLine contiene únicamente el entry del release, y recién entonces terminar **ese PID exacto**. No usar `taskkill /IM node.exe`, búsquedas por nombre ni PID del wrapper SCM. Verificar nuevos PID/instancia y espera de 30 s, luego 120 s; la tercera caída consecutiva debe quedar detenida. No matar procesos de otra sesión/backend. El fallo forzado es una prueba manual opcional; no está automatizado por los scripts de esta entrega.

Comandos para las pruebas manuales de sesión/reinicio, únicamente dentro de 10.0.111.9 y después de guardar el trabajo:

```powershell
# Ejecutar una prueba por vez; el primer comando cierra la sesión RDP.
shutdown.exe /l
# Tras volver a entrar, redefinir variables y comprobar salud.
$bundle = 'C:\LaPlataBundle652'
$lab = 'C:\LaPlataLab652'
$manage = "$bundle\management\Manage-Service.ps1"
$pgBin = 'C:\LaPlataPg652\pgsql\bin'
& $manage -Action Status -ServiceRoot "$lab\service"
node.exe "$bundle\lab\lab.cjs" health $lab
# Solo después de comprobar lo anterior: reinicia esta VM, con confirmación.
Restart-Computer -Confirm
```

Después del reinicio repetir las asignaciones, Status y Health. Conservar los logs con fechas anteriores y posteriores al cierre de sesión y al arranque. La prueba de caída del punto 4 requiere inspección del PID exacto y no debe copiarse como una terminación genérica de procesos.
La activación persistente ya se valida con simulación en esquema separado. El servicio de laboratorio conserva el global deshabilitado y no activa sucursales. No habilitar monitoreo público para demostrar un reinicio.

## 11. Desinstalación y limpieza manual

Desinstalar primero backend, luego PostgreSQL de laboratorio. No se elimina una base operativa ni se usa el servicio PostgreSQL habitual.

```powershell
& $manage -Action Stop -ServiceRoot "$lab\service" -Apply
& $manage -Action Uninstall -ServiceRoot "$lab\service" -Apply
Stop-Service LaPlataITMonitorPgLab652
& "$pgBin\pg_ctl.exe" unregister -N LaPlataITMonitorPgLab652
if ($LASTEXITCODE -ne 0) { throw 'No limpiar: revisar desregistro PostgreSQL' }
& "$bundle\lab\Lab.ps1" -Action Cleanup -LabRoot $lab -Apply
```

Cleanup exige ausencia de ambos servicios, carpeta local NTFS dedicada llamada LaPlataLab652, marcador propio, raíz/data/base coincidentes y PostgreSQL detenido sin postmaster.pid. Solicita confirmación y solo borra esa raíz verificada. No toca bundle, binarios Node/PG, Transfer ni otras instalaciones. Conservar logs necesarios antes de confirmar. Si algún chequeo falla, no forzar el borrado; investigar. La eliminación del bundle/binarios transferidos se hace después por la política de IT, sin borrados genéricos automatizados.

## Validación de la entrega

El paquete y scripts se preparan en el equipo de trabajo; no hay ejecución remota por WinRM/SSH. Las comprobaciones SCM, ACL efectivas de LocalService, registro PG, cierre de sesión y reinicio real requieren ejecutar esta guía manualmente en la VM. Los hashes de un ZIP aprobado validan transporte; no reemplazan revisión del origen de Node/PG/WinSW. No se modifican `.env`, AES/credenciales/autorizaciones reales ni se hace push.
Pruebas ejecutadas en el equipo de preparación: **435 aprobadas (301 backend y 134 escritorio), cero fallos y cero omisiones**. Incluyen ocho pruebas del paquete con clúster PostgreSQL independiente, HTTPS y certificados ficticios, arranque/reinicio del entry real, simulación de 16 canales, incidencias/notificaciones, rechazo de alteraciones y de marcador de base operativa. La suite integral existente también utilizó Edge. No se ejecutó SCM/WinSW, instalación de software, cierre de sesión ni reinicio de la VM. No hay migraciones nuevas ni dependencias npm adicionales.
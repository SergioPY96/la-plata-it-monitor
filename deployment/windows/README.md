# Servicio Windows — Etapa 6.5

Esta entrega **prepara** un servicio, sin instalarlo ni modificar la instancia actual de la sucursal 22. `npm start`, `backend/src/server.js`, Tauri, PostgreSQL, el motor persistente y los diagnósticos existentes se conservan. La entrada específica para servicio es `backend/src/windows-service/entry.js`; no requiere consola ni sesión interactiva después de una instalación autorizada. No hay migraciones nuevas ni dependencias npm nuevas.

## Herramienta y requisitos del servidor definitivo

WinSW 2.12.0 x64, publicación oficial `winsw/winsw`, MIT: procedencia, justificación y aprobación del binario en [THIRD-PARTY.md](THIRD-PARTY.md). No se incluye/descarga/ejecuta el binario en esta etapa. El administrador debe aportar un SHA-256 de referencia aprobado por un canal independiente; los scripts comprueban su coincidencia. Conservar licencia y manifiesto de procedencia. Evaluar soporte y vulnerabilidades antes del despliegue; no se afirma que exista firma/checksum upstream.

Requisitos: Windows 10/11 o Windows Server compatible con la versión aprobada de Node.js 22+, PowerShell 5.1+, runtime .NET requerido por el artefacto WinSW escogido, PostgreSQL central con esquema actual (001–010), certificados TLS válidos, conectividad autorizada y almacenamiento local NTFS. Revisar Node/WinSW en una VM con el mismo sistema operativo. No usar una carpeta UNC, unidad de red, perfil de usuario ni enlace/junction para código, wrapper, logs o secretos. La copia compartida de desarrollo no es una instalación de servicio.

Node.js debe proceder de su distribución oficial aprobada y tener lectura/ejecución para el servicio. Copiar un release verificado, con `backend/`, `package.json`, `package-lock.json` y dependencias de producción (`npm.cmd ci --omit=dev` en preparación controlada), **sin `.env`, secretos, frontend necesario para servidor, desktop, caches ni fixtures de pruebas**. No es necesario construir Tauri en el servidor. Los scripts deben revisarse y firmarse según la política corporativa; no cambian ExecutionPolicy ni requieren desactivarla.

## Directorios y secretos

Ejemplo local, ajustable y sin IP internas fijadas:

```text
C:\Program Files\LaPlataITMonitor\releases\6.5\    código inmutable y node_modules
C:\ProgramData\LaPlataITMonitor\service\          wrapper, XML y manifiesto; nuevo al instalar
C:\ProgramData\LaPlataITMonitor\logs\             nuevo al instalar; solo logs
C:\ProgramData\LaPlataITMonitor\private\          archivos externos aprobados, sin subcarpetas
```

El directorio `private` debe contener solo `service.json`, `backend.env`, la misma clave AES externa de 32 bytes, certificados/clave privada TLS y, si corresponde, la CA de PostgreSQL. Prepararlo bajo ACL de Administradores/SYSTEM antes de escribir secretos. Usar `service-config.example.json` y `backend.env.template` solo como plantillas para **archivos nuevos externos**. No copiar/modificar automáticamente el `.env` operativo. No generar una AES nueva: cambiar sus bytes impediría descifrar las credenciales históricas. Preservar los valores autorizados existentes y respaldar la clave con el procedimiento de secretos de IT.

El archivo JSON contiene únicamente la ruta al archivo de entorno; no contiene contraseñas. La entrada carga exclusivamente las variables admitidas, fuerza una configuración de producción y rechaza variables ejecutables como `NODE_OPTIONS`, `.env` dentro del release, destinos de archivos UNC, secretos dentro del código y archivos fuera del directorio privado. El XML y los parámetros del servicio contienen solo rutas, nunca contraseñas, tokens, AES ni cadenas de conexión. El entorno privado no se imprime. La conexión de PostgreSQL remoto requiere TLS verificado (`PGSSL=true`); solo loopback permite `PGSSL=false`. El servicio atiende siempre HTTPS directo; no utiliza la excepción HTTP local de desarrollo.

La plantilla de destinos `[]` es segura para preparación, pero no debe sustituir silenciosamente autorizaciones existentes al desplegar: revisar con el responsable las listas aprobadas y los permisos persistidos, sin ampliarlos. Los permisos por DVR y credenciales se siguen comprobando antes de cada consulta automática.

## Identidad y permisos mínimos

Se configura explícitamente **NT AUTHORITY\LocalService**, nunca LocalSystem ni un administrador. `sc.exe sidtype LaPlataITMonitor unrestricted` agrega el SID específico `NT SERVICE\LaPlataITMonitor` al token, sin convertir la cuenta en administrador. La cuenta no necesita contraseña Windows en XML ni argumentos. Se utiliza autenticación PostgreSQL propia; no se depende de una cuenta de dominio ni de unidades mapeadas.

El instalador limita ACL a Administradores y SYSTEM con control total, y al SID del servicio con:

- código y wrapper: lectura/ejecución; sin escritura;
- directorio privado: recorrido/lectura y archivos enumerados solo lectura;
- logs: modificación, necesaria para crear/rotar archivos.

Revisar también permisos de los directorios padres y de los descendientes del release; no preservar ACL permisivas al copiar código ni otorgar escritura al servicio sobre scripts, XML, manifiesto o Node. El directorio privado es dedicado, sin archivos ajenos ni subdirectorios; el instalador no opera sobre directorios existentes de wrapper/logs en una instalación nueva. No conceder inicio interactivo o RDP a la identidad. No utilizar un administrador de PostgreSQL como usuario runtime.

El DBA debe preparar por separado un rol runtime LOGIN con `NOSUPERUSER NOCREATEDB NOCREATEROLE NOREPLICATION`, CONNECT a la base revisada, USAGE de su esquema/secuencias y SELECT/INSERT/UPDATE únicamente en las tablas necesarias de las etapas actuales. Incluye las tablas de inventario/credenciales, checks/canales, monitoreo/auditoría, incidencias y notificaciones (los triggers insertan con los permisos del rol). No otorgar CREATE, DROP, TRUNCATE, propiedad de tablas ni permisos de migración al servicio. Las migraciones pertenecen a un rol de despliegue separado. Revisar grants con pruebas de preproducción, `pg_hba.conf`, CA y firewall; esta entrega no crea roles ni cambia PostgreSQL.

## Plan revisable sin instalación

Desde un release o copia local aprobada de estos scripts:

```powershell
$script = 'C:\Deploy\LaPlataITMonitor\deployment\windows\Manage-Service.ps1'
$paths = @{
  ServiceRoot = 'C:\ProgramData\LaPlataITMonitor\service'
  ReleaseRoot = 'C:\Program Files\LaPlataITMonitor\releases\6.5'
  NodePath = 'C:\Program Files\nodejs\node.exe'
  ConfigFile = 'C:\ProgramData\LaPlataITMonitor\private\service.json'
  LogRoot = 'C:\ProgramData\LaPlataITMonitor\logs'
}
& $script -Action Plan @paths
```

`Plan` devuelve XML y metadatos públicos sin escribir archivos, leer secretos, consultar SCM, ejecutar WinSW ni iniciar Node. Las rutas se validan como locales y sin puntos de reanálisis; los directorios de código/wrapper/logs/privado deben estar separados. Ningún comando de esta guía debe ejecutarse en el servidor real hasta autorizar el despliegue.

## Instalación posterior autorizada

1. Validar un release en base independiente y luego en una **VM de preproducción autorizada**. Respaldar base, clave AES y configuración con acceso restringido. No detener/reemplazar el backend que monitorea sucursal 22 como parte de esta preparación. Planificar posteriormente el corte de producción con su responsable.
2. Preparar directorios privados protegidos, configuración, certificado HTTPS y código local aprobado. No ejecutar migraciones como acción del servicio. Esta etapa no requiere ninguna.
3. Ejecutar `Plan`, revisar XML, cuenta, rutas, hash y política de recuperación. La instalación requiere PowerShell elevado, `-Apply` y confirmación. `-WhatIf` no realiza cambios.
4. Instalar sin iniciar, enumerando explícitamente todos los archivos privados:

```powershell
$approvedHash = Read-Host 'SHA-256 aprobado de WinSW 2.12.0 x64'
$privateFiles = Get-ChildItem -LiteralPath 'C:\ProgramData\LaPlataITMonitor\private' -File | Select-Object -ExpandProperty FullName
& $script -Action Install @paths -WrapperSource 'C:\Deploy\approved\WinSW-x64.exe' -ApprovedWrapperSha256 $approvedHash -SecretFiles $privateFiles -Apply
```

El comando rechaza servicios ya existentes y no los detiene. Verifica hash, release sin `.env`, Node 22+, directorios nuevos y archivos privados. Registra el servicio, asigna SID/ACL y guarda un manifiesto sin secretos. **Lo deja detenido**. Si falla parcialmente, el manifiesto queda `Prepared` y Start/Restart se bloquean hasta revisar permisos; puede inspeccionarse o desinstalarse explícitamente con el wrapper verificado. No reintentar ni borrar directorios automáticamente.

5. Revisar `Get-Acl` para archivos privados/código/logs y las propiedades del servicio. Confirmar que la cuenta real es LocalService. En preproducción, comprobar lectura de AES/certificados y conexión PostgreSQL con el rol runtime. Solo después autorizar Start:

```powershell
$managedRoot = 'C:\ProgramData\LaPlataITMonitor\service'
& $script -Action Status -ServiceRoot $managedRoot
& $script -Action Start -ServiceRoot $managedRoot -Apply
```

Las acciones posteriores verifican nombre fijo, ruta/cuenta SCM, hash del wrapper y hash del XML contra el manifiesto; no controlan un proceso cualquiera ni otro backend. Los comandos no aceptan secretos. Para un flujo de automatización **ya aprobado**, puede pasarse `-Confirm:$false` manteniendo `-Apply`; esto no reemplaza la autorización del despliegue.

## Salud, registros y mantenimiento

`GET /api/health` conserva la respuesta existente de liveness. Que responda no prueba que PostgreSQL o el motor estén listos.

La entrada de servicio agrega **GET `/api/service/health`**, autenticado, HTTPS, CORS exacto y `no-store`. Comprueba SELECT 1, seguridad y estado persistente del programador. Devuelve 200 cuando está preparado, incluido monitoreo Pausado/Deshabilitado; devuelve 503 con categorías cerradas si falta base/clave/configuración. No activa monitoreo ni ejecuta diagnósticos. No incluye claves, rutas, IP, errores SQL o respuestas ISAPI.

```powershell
& 'C:\Deploy\LaPlataITMonitor\deployment\windows\Test-ServiceHealth.ps1' -BackendUrl 'https://monitor.example.test:3443/'
```

El nombre de ejemplo debe sustituirse por el certificado/DNS autorizado. La clave administrativa se pide mediante SecureString, se usa solo en memoria como cabecera y no va en argumentos/URL. El cliente valida TLS normalmente; **no** utilizar `-SkipCertificateCheck`, callbacks permisivos ni desactivar validación global. Confiar la CA mediante el procedimiento corporativo.

WinSW captura stdout/stderr con rotación de 10 MiB y ocho archivos anteriores por flujo; sus propios mensajes SCM/wrapper quedan también bajo el directorio protegido. Node emite JSON de arranque, parada, fatalidad y cambios de disponibilidad, con fecha UTC, ID de instancia y PID. La lista de campos/categorías impide serializar excepciones, stacks, credenciales o destinos. La auditoría persistente de activación/reinicio/bloqueo sigue en PostgreSQL. Revisar Event Viewer para recuperación SCM y aplicar retención corporativa a logs del wrapper; no enviar logs a terceros en esta etapa.

```powershell
& $script -Action Stop -ServiceRoot $managedRoot -Apply
& $script -Action Restart -ServiceRoot $managedRoot -Apply
Get-ChildItem -LiteralPath 'C:\ProgramData\LaPlataITMonitor\logs' -File
```

La parada solicita cierre de HTTP, del programador y de conexiones PostgreSQL; espera hasta 40 s (entrada/fatalidad hasta 45 s), dentro de los 60 s del wrapper. Un cierre no guarda una pausa global. Si se quiere mantener detenido después de reiniciar, usar antes **Pausar programador** administrativamente. La activación persistida, flags por sucursal/DVR, autorizaciones, bloqueo asesor por equipo, dos cupos globales, leases y demora inicial existentes siguen vigentes. No se adelantan vencimientos ni se disparan búsquedas de grabaciones.

El inicio SCM es automático retrasado. Ante terminación inesperada se preparan dos reintentos (30 s y 120 s) y luego ninguna acción adicional; contador reiniciable tras una hora. No se reinicia Windows ni se entra en un bucle infinito. Una indisponibilidad temporal de PostgreSQL/AES durante funcionamiento genera salud 503 y bloquea nuevas verificaciones; el proceso permanece disponible para recuperación y diagnóstico, sin reinicios por cada fallo de base. Si no puede cargar su configuración o certificado al arrancar, sale con fallo sanitizado y aplica recuperación limitada.

**Pendiente obligatorio en VM antes de producción:** instalar y quitar el servicio real, verificar LocalService/SID/ACL, parada CTRL+C de WinSW/Node, caída/reinicio controlado del proceso, límites SCM y arranque tras reiniciar Windows sin iniciar sesión. No se realizaron esas operaciones en este equipo ni en el servidor real.

## Actualización y reversión

Preparar cada versión en una carpeta nueva aprobada; conservar la anterior. Ejecutar las pruebas aisladas, revisar hashes y compatibilidad de esquema. No copiar secretos a ninguna versión, no ejecutar `npm install` al iniciar, no sustituir código en caliente y no migrar automáticamente. Esta etapa no cambia esquema; una futura migración incompatible necesita su propio plan de rollback antes del corte.

```powershell
& $script -Action Stop -ServiceRoot $managedRoot -Apply
& $script -Action SwitchRelease -ServiceRoot $managedRoot -ReleaseRoot 'C:\Program Files\LaPlataITMonitor\releases\VERSION_APROBADA' -Apply
& $script -Action Start -ServiceRoot $managedRoot -Apply
# Validar Test-ServiceHealth y Panel general con autorización administrativa.
```

SwitchRelease exige servicio detenido, valida el nuevo release, configura permisos y cambia solo la referencia al código. Conserva una copia XML previa y la ruta anterior en el manifiesto; no inicia el servicio, migra bases, genera AES ni cambia credenciales/historial. Si falla una escritura de manifiesto/XML, dejar detenido y revisar ambas copias antes de iniciar; el hash del XML bloquea operaciones con archivos inconsistentes.

Para revertir, repetir Stop → SwitchRelease apuntando a la **ruta anterior aprobada** → Start → comprobación de salud. Mantener los archivos privados originales y la misma base/AES. No restaurar una base antigua automáticamente, porque perdería historial nuevo. Revisar que la versión anterior admita el esquema vigente. La pausa administrativa persiste durante actualización/reversión y solo una activación explícita la revoca.

Desinstalación autorizada, después de parar explícitamente:

```powershell
& $script -Action Stop -ServiceRoot $managedRoot -Apply
& $script -Action Uninstall -ServiceRoot $managedRoot -Apply
```

Solo se quita el registro SCM de este wrapper verificado. No se borra código, manifiesto, logs, secretos, PostgreSQL ni historial; no se revocan autorizaciones ISAPI ni se cambia el consentimiento global. Conservar archivos/respaldos según la política de IT y protegerlos aun después de quitar el servicio. No existe borrado recursivo automático.

## Pruebas de esta entrega

Desde la raíz del proyecto:

```powershell
npm.cmd run test:windows-service
# Alternativa UNC: node backend/scripts/test-replacement.cjs
```

El ejecutor existente crea PostgreSQL desechable separado de la operativa, copia código sin `.env`, valida hashes y ejecuta todas las suites backend/escritorio con DVR simulados y Edge. Incluye pruebas HTTPS con certificado ficticio confiado **solo en el cliente de prueba**, secretos ficticios, configuración externa, errores sanitizados, cierre/timeout, parser/Plan de PowerShell, persistencia, dos instancias, bloqueos y recuperación. Las claves PEM de `backend/test/fixtures/service-test-*` son únicamente fixtures públicos de test; no son credenciales reales, no se instalan en el almacén de certificados y nunca deben incluirse en un release.

No se registra ningún servicio SCM en las pruebas, no se ejecuta WinSW/sc.exe, no se cambia ExecutionPolicy y no se contactan DVR. Las pruebas del servicio usan puertos HTTPS efímeros de loopback. Se conserva la suite de incidencias/notificaciones y la interfaz real de Edge.

Resultado de esta preparación: **427 pruebas aprobadas (293 backend + 134 escritorio)**; cero fallos, cancelaciones u omisiones. PostgreSQL de pruebas detenido. SCM/WinSW/LocalService reales no instalados ni ejecutados; pendientes de VM autorizada. No hay migraciones nuevas ni cambios a sucursal 22.

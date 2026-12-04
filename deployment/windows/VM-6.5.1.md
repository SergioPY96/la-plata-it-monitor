# Etapa 6.5.1 — VM de validación Windows

Fecha de la comprobación: 31/10/2026 (America/Asuncion). Proyecto de trabajo: `C:\Proyectos\la-plata-it-monitor`. Destino autorizado: `10.0.111.9`.

## Conectividad comprobada desde el equipo de trabajo

| Método | Puerto | Resultado TCP |
| --- | --- | --- |
| RDP | 3389 | Accesible |
| SSH | 22 | No aceptó conexión en el plazo comprobado |
| WinRM HTTP | 5985 | No aceptó conexión en el plazo comprobado |
| WinRM HTTPS | 5986 | No aceptó conexión en el plazo comprobado |

ICMP agotó el tiempo de espera; esto no impide RDP. Un resultado TCP negativo no determina si el servicio está apagado o filtrado por firewall. No se cambiaron listeners, TrustedHosts, firewall ni políticas de autenticación. Las herramientas locales disponibles fueron mstsc, OpenSSH, Test-WSMan y New-PSSession.

Se abrió `mstsc /v:10.0.111.9 /prompt /public` sin pasar contraseña. El usuario confirmó que ingresó a la VM por RDP. **La autenticación está confirmada por el usuario, no inspeccionada por Codex.** No existe herramienta de control visual de RDP en esta sesión; WinRM/SSH no están accesibles para obtener inventario automáticamente. Ninguna contraseña fue incluida en scripts, archivos ni comandos. No se utilizaron cmdkey, credenciales guardadas ni políticas permisivas de conexión.

## Inventario de requisitos

Inventario obtenido por PowerShell dentro de la sesión RDP y compartido por el usuario:

| Requisito | Resultado en la VM |
| --- | --- |
| Windows | Microsoft Windows 10 Pro, 10.0.19045 |
| Arquitectura | 64 bits |
| PowerShell | 5.1.19041.6456 |
| Sesión elevada | Sí |
| Node.js | No encontrado en PATH ni en C:\Program Files\nodejs\node.exe |
| .NET Framework | Release 533325: 4.8.1 |
| Proyecto C:\Proyectos\la-plata-it-monitor | No existe dentro de la VM |
| PostgreSQL | No existe el directorio estándar C:\Program Files\PostgreSQL; no se comprobaron ubicaciones portables alternativas |
| Edge | Disponible en una de las ubicaciones estándar comprobadas |
| Servicio LaPlataITMonitor | No registrado según Get-Service de la sesión elevada |
| Configuración ambiental revisada | Sin PGHOST, PGDATABASE, DATABASE_URL, ISAPI_ALLOWED_TARGETS o LAPLATA_SERVICE_CONFIG en esa sesión |

La correspondencia de .NET se verificó en [Microsoft Learn](https://learn.microsoft.com/en-us/dotnet/framework/install/versions-and-dependencies). El runtime detectado permite preparar la evaluación del artefacto WinSW basado en .NET Framework; todavía se exige revisar el binario exacto aprobado y su hash, sin instalarlo. La distribución v2 está documentada por [WinSW](https://winsw.github.io/v2/).

Estos datos corresponden a la salida remitida por el usuario, no a ejecución remota automática de Codex. Se comprobó además una conexión TCP RDP establecida desde el equipo de trabajo. No sustituirlos por datos locales. El script local `Test-VmPrerequisites.ps1` amplía el inventario con binarios PostgreSQL para pruebas, Edge, .NET Framework, existencia del servicio y señales de configuración ambiental, sin mostrar valores de secretos.

El script es de solo lectura: no instala, no inicia servicios o procesos backend, no abre PostgreSQL/ISAPI, no lee `.env` ni almacena credenciales. Solo puede comprobar **presencia** de configuración; no certifica que una configuración existente de la VM esté aislada. No ejecutar `npm start`, `Start`, `Install`, `Restart` ni migraciones para obtener estos datos.

Después de revisar/copiar únicamente el script a una carpeta local aprobada de la VM, respetando la política de firma de scripts:

```powershell
.\Test-VmPrerequisites.ps1 -ProjectRoot 'C:\Proyectos\la-plata-it-monitor'
```

No utilizar Bypass ni modificar ExecutionPolicy si se rechaza el script; se puede ejecutar el bloque breve de inventario de solo lectura compartido en la conversación.

## Plan de entorno aislado — sin instalar servicios

1. **Confirmar identidad del destino e inventario.** Verificar que los resultados corresponden a la sesión RDP de `10.0.111.9`. Para la instalación posterior harán falta Windows compatible x64, PowerShell 5.1+, Node.js 22+ compatible con el proyecto y elevación administrativa. Windows, PowerShell, .NET Framework 4.8.1 y elevación ya están informados; falta resolver Node y revisar el artefacto WinSW 2.12.0 aprobado.
2. **Preparar una copia de laboratorio nueva.** No usar el release o `.env` de un backend existente. Copiar fuentes y dependencias revisadas a una carpeta nueva en disco local NTFS, con rutas separadas para código, secretos ficticios, logs y wrapper futuro. No copiar `.env`, AES operativa, tokens administrativos reales ni listas de DVR reales. Mantener la sucursal 22 y su backend fuera de este procedimiento.
3. **PostgreSQL exclusivamente de pruebas.** No se detectó la instalación estándar: aprovisionar binarios de prueba aprobados (`initdb`/`pg_ctl`) sin registrar un servicio Windows y luego verificar sus rutas. No ejecutar un instalador que registre un servicio PostgreSQL como parte de esta etapa. Usar el ejecutor aislado existente, que crea su propio clúster temporal, base aleatoria `laplata_it_monitor_test_514_<hex>`, loopback y puerto libre; sobrescribe el entorno SQL del hijo, elimina DATABASE_URL/PGOPTIONS, excluye `.env` y aplica migraciones solo a esa base. Nunca usar `laplata_it_monitor`, sus cuentas, su instancia ni su puerto por suposición. No instalar PostgreSQL como servicio en esta etapa.
4. **DVR simulados.** El ejecutor fija listas ISAPI vacías y usa transportes de prueba inyectados. No registrar las IP reales de sucursales, no importar inventario ni credenciales operativas. Los destinos documentales de fixtures no se contactan: el transporte devuelve respuestas simuladas. Mantener monitoreo global/sucursales/dispositivos deshabilitados fuera de fixtures temporales controlados.
5. **HTTPS de laboratorio.** Las suites usan `service-test-cert.pem` y `service-test-key.pem`, fixtures públicos ficticios, confiados explícitamente solo por el cliente de prueba en loopback y puertos efímeros. No instalarlos en el almacén de confianza ni usarlos en producción. Para una futura instalación de servicio en la VM, preparar otro certificado exclusivamente de laboratorio con SAN/DNS acordado y secretos ficticios bajo ACL; no desactivar validación TLS global ni reutilizar claves productivas.
6. **Prueba integral posterior.** Una vez verificados Node, dependencias, PostgreSQL de pruebas y Edge, el comando `npm.cmd run test:windows-service` ejecuta las pruebas de 6.5 con PostgreSQL independiente y DVR simulados. No ejecuta WinSW ni registra servicios. No se ejecutó ese comando dentro de la VM: Node no está disponible en PATH, el proyecto no existe allí y los binarios PostgreSQL de laboratorio no se detectaron en la ubicación estándar. Edge sí está disponible.
7. **WinSW y plan revisable.** No descargar/ejecutar un wrapper automáticamente. Revisar la procedencia documentada en THIRD-PARTY.md, aportar el binario oficial aprobado y un SHA-256 independiente cuando corresponda. `Manage-Service.ps1 -Action Plan` solo genera XML/metadatos; no instalar ni iniciar `LaPlataITMonitor` todavía. Una instalación posterior necesita autorización separada.

## Criterios para autorizar una instalación futura en la VM

- Requisitos y privilegios comprobados **en la VM**, no en el equipo local.
- Copy/release limpio sin `.env`, ubicaciones locales NTFS y archivos privados ficticios dedicados.
- Clúster/base/credenciales de pruebas identificados y sin referencias a la base operativa.
- AES, token, TLS e inventario exclusivos de laboratorio; listas reales excluidas y transporte de DVR simulado.
- Suite aislada aprobada en la VM; sin diagnósticos reales ni monitoreo operativo.
- WinSW 2.12.0 aprobado con hash, runtime requerido disponible y XML Plan revisado.
- Autorización explícita para instalar el servicio de laboratorio; ningún corte/reemplazo de la instancia de sucursal 22.

No se puede certificar todavía que la configuración existente de la VM no apunta a producción: no se inspeccionaron archivos de configuración fuera del proyecto. La ruta del proyecto no existe en la VM, por lo que no hay un .env del proyecto en esa ubicación. El inventario ampliado no detectó las variables PGHOST/PGDATABASE/DATABASE_URL/ISAPI_ALLOWED_TARGETS/LAPLATA_SERVICE_CONFIG en la sesión consultada ni el servicio LaPlataITMonitor. Esto no audita perfiles, otras sesiones, tareas o archivos ajenos; el laboratorio propuesto usará exclusivamente una copia nueva y configuración ficticia. El plan evita reutilizar esa configuración y exige una copia nueva aislada. Tampoco se habilitará administración remota adicional sin autorización.

## Alcance realizado

Se comprobaron puertos, se abrió RDP con autenticación interactiva y se confirmó ingreso por reporte del usuario. Se revisó la preparación 6.5 en la copia local y su ejecutor de pruebas. Se creó este plan y el inventario de solo lectura; se validó la sintaxis PowerShell del inventario localmente. No se afirman cambios o instalaciones dentro de la VM. No se modificaron `.env`, credenciales, autorizaciones, sucursales o red; no se accedió a PostgreSQL operativo, no se consultaron DVR ni se realizó push.

## Cierre de la preparación

Conexión RDP establecida y autenticación confirmada por el usuario; sin canal de ejecución remota automatizada de Codex. Inventario recibido mediante dos consultas PowerShell de solo lectura dentro de la VM. Pendientes concretos: Node.js compatible x64, copiar un release limpio, binarios PostgreSQL para clúster temporal, certificado/secretos exclusivamente de laboratorio, wrapper WinSW aprobado con hash y ejecutar la suite aislada. La instalación de LaPlataITMonitor queda expresamente fuera de esta etapa.

Validaciones: TCP de cuatro puertos únicamente en el destino autorizado, ICMP, conexión RDP establecida, inventario suministrado desde la VM y parser del script de inventario. La suite de backend/Edge no se ejecutó dentro de la VM por falta de requisitos. No hubo cambios de configuración ni instalación remota.

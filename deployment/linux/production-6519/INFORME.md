# Etapa 6.5.19 — Preparación realizada en Ubuntu

## Resultado y alcance

**El servidor quedó preparado para una instalación piloto posterior. No se instaló ninguna unidad ni se inició el backend.** Se transfirió y verificó el paquete6.5.18-r3, se creó la cuenta técnica solicitada y se prepararon copias protegidas de backend, herramientas, unidades y borradores de configuración. No se crearon bases/roles PostgreSQL, ejecutó SQL, cambió Nginx/SSH/firewall/rutas o contactó DVR alguno.

Ejecución: 04/11/2026,11:47:52UTC (08:47:52Paraguay). SSH directo como lpsupp con huellaED25519 fijada SHA256:gMI6Vkuk+oNwckZivmmUTmjWLSjb1ate9pLcos/Py0A. Autenticación en prompts SSH/sudo, sin contraseñas en archivos/comandos. Se invalidó el caché sudo de la sesión y se cerró SSH al terminar.

## Transferencia e integridad

Paquete original: la-plata-linux-6518-r3.zip, SHA-256 **b3c15ddf4774ca1a6ada8474f26906069b198259dc0bbada12ef3800e086a8f8**.

- SCP finalizó con código0; ZIP, sidecar y preparador quedaron en /home/lpsupp/la-plata-6519-upload, creado0700. No se sobrescribieron paquetes previos.
- Se cotejaron SHA y manifiesto: 907payloads/908entradas, sin enlaces/rutas peligrosas/duplicados. El verificador del bundle se ejecutó nativamente en Linux/Node24 y devolvió integrityVerified=true/targetRuntime=true. Conserva installationApproved=false/monitoringEnabled=false/realPilotApproved=false/nativeValidation=pending.
- Copia raíz intacta: /var/lib/la-plata-it-monitor-pilot/staging/la-plata-linux-6518-r3.zip y sidecar,0600root. Bundle original verificado: /var/lib/la-plata-it-monitor-pilot/staging/la-plata-linux-6518-r3,0700root.
- El código del preparador fue validado por SHA antes de ejecutarse con privilegios, usando Python aislado -I/-B. El ZIP se leyó una vez, verificó en memoria y extrajo a rutas nuevas; no se ejecutó código no verificado desde home.
- SHA del preparador ejecutado: 1c07d1e0f25820004455b240faec8fdc523d26642c65bcdc1eb71190461733c6.
- Evidencia raíz: /opt/la-plata-it-monitor-pilot/preparation-6519/PREPARATION-6519.json,0600root; SHA **adde15f9343693891d28d5ad3e62c46a8bdb24b42b86900d3c3d3e8c211710bb**. Se recuperó por SCP y cotejó ese hash; copia local server-evidence.json. Contiene metadatos y hashes, ninguna contraseña, clave o contenido de aplicaciones anteriores.

Los ZIP locales6510/6512/6517/6518-r3 conservan su SHA. No se eliminó ningún paquete ni respaldo.

## Usuario y directorios creados

Cuenta **laplata-monitor**, UID999/GID988, grupo propio; shell /usr/sbin/nologin, home /nonexistent sin crearlo y contraseña bloqueada (estadoL). No se modificaron cuentas existentes ni se agregaron grupos administrativos a esta cuenta.

| Directorio | Propiedad/modo y uso |
|---|---|
| /var/lib/la-plata-it-monitor-pilot | root:root0755, base separada del piloto |
| staging y bundle original | root:root0700; archivos ZIP/sidecar0600 |
| /opt/la-plata-it-monitor-pilot | root:root0755 |
| preparation-6519 | root:laplata-monitor0750; release, tools-review y units-review |
| /etc/la-plata-it-monitor-pilot/private | root:laplata-monitor0750, vacío; sin secretos/configuración operativa |
| /etc/la-plata-it-monitor-pilot/admin | root:root0700, vacío |
| configuration-review | root:laplata-monitor0750; templates*.pending0640, sin credenciales utilizables |
| /var/lib/la-plata-it-monitor-pilot/logs | root:laplata-monitor0750, vacío |
| /var/backups/la-plata-it-monitor-pilot | root:root0700, vacío; no se tocó otro respaldo |

El backend y herramientas son root-owned, directorios0755/archivos0644 dentro del padre protegido. Pruebas ejecutadas como laplata-monitor: puede leer el backend; no puede escribir package.json ni atravesar admin. No se creó current, release operativo, servicio o endpoint público. Los borradores .pending no son archivos que pueda cargar la entrada del servicio.

## Cuenta solicitada frente al paquete aprobado

El ZIP6.5.18 utiliza laplata-monitor-pilot y esta etapa autorizó laplata-monitor. Se conservó el ZIP/bundle original y se generó una **copia de revisión adaptada**, fuera del bundle firmado. Única sustitución de identidad Linux: laplata-monitor-pilot → laplata-monitor, sin cambiar nombres de servicios, rutas del piloto, base o roles SQL.

Cinco archivos de tools-review registran cambio y SHA original/preparado en accountOverlay: INSTALLATION.md; profile/ensure-network.cjs; profile/guard.cjs; profile/manage.cjs y profile/units/la-plata-it-monitor-pilot.service. Las unidades revisadas también utilizan la cuenta nueva. Los917archivos preparados tienen hashes registrados en la evidencia raíz.

**Esta copia adaptada no debe verificarse como si fuera el bundle original.** Antes de instalar se necesita aprobar/empaquetar la adaptación y un procedimiento de adopción de esta preparación. No ejecutar manage.cjs install del6518: instala unidades/daemon-reload y, además, encontrará cuenta/directorios ya existentes. No forzar ni borrar los directorios para evitar sus comprobaciones.

## Unidades y dependencias verificadas

systemd-analyze verify --generators=no --man=no, con SYSTEMD_UNIT_PATH limitado a la carpeta de revisión y directorios estándar, terminó **código0, sin mensajes**, para siete unidades:

- la-plata-it-monitor-pilot.service.
- la-plata-it-monitor-pilot-guard.service y guard.timer.
- la-plata-it-monitor-pilot-network.service.
- la-plata-it-monitor-pilot-block.service.
- la-plata-it-monitor-pilot-backup.service.
- laplatamonitor-pilot.slice.

Permanecen en /opt/la-plata-it-monitor-pilot/preparation-6519/units-review. No se copiaron a /etc/systemd/system ni /run/systemd/system; no se ejecutó daemon-reload, enable o start. La validación de sintaxis/dependencias estáticas no demuestra arranque, cgroup efectivo o corrección operativa de rutas que todavía no se han adoptado.

Versiones observadas: Node.js24.18.1, npm11.16.0, clientePostgreSQL16.15, nftables1.0.9 y systemd255. El clúster16/main sigue online en5432; no se consultaron datos ni versiónSQL del servidor. OpenSSL3.0.13 disponible. /usr/bin/node es root-owned0755.

Express, pg, dotenv y fast-xml-parser se importaron correctamente como la cuenta técnica desde el release preparado, con entorno limpio. **No se importó app/server ni se abrieron conexiones SQL o sockets del backend para esa prueba.** No se instalaron paquetes; se usaron las dependencias contenidas en el ZIP.

## Conservación de servicios y seguridad

La comparación antes/después confirmó iguales:

- Hashes y enlaces de121archivos de configuración de Nginx, PostgreSQL, SSH y systemd.
- Hash normalizado de reglas nftables y hash de rutas.
- Estados/FragmentPath de postgresql.service,nginx.service,ssh.service,lp-soporte-backend.service y la-plata-it-monitor-pilot.service.

Nginx/PostgreSQL/SSH continuaron en su estado previo. Soporte IT siguió inactivo; no se tocaron código, bases o respaldos. El piloto sigue sin unidad instalada y sin listener9443. No se activó monitoreo ni se realizaron consultas DVR. La cuenta nueva modifica los archivos de cuentas del sistema como parte de la acción autorizada; las configuraciones de servicios comparadas permanecieron iguales.

No se cambió frontend ni autenticación del panel: la aplicación conserva apertura directa y controles administrativos para operaciones restringidas. Los tokens/hashes operativos aún no están provisionados para el piloto.

## PostgreSQL y configuración preparada

Solo se prepararon scripts/templates propios bajo tools-review/production-6518 y configuration-review. Destino futuro: base laplata_monitor_pilot; roles lp_monitor_pilot_owner/migrator/admin/runtime/backup. No se creó la base ni ninguno de esos roles, no se ejecutaron migraciones ni la política adicional05-manual-only.sql.

El siguiente procedimiento DBA debe validar identidad de base/propietario, permisos mínimos y HBA por rol/base para impedir acceso a otras bases con PUBLIC CONNECT. No se debe revocar permisos globales ni cambiar lp_soporte o su restauración. Se mantiene pool propuesto4 más una conexión para guardias; todavía falta probar login real, límites y funcionamiento con PostgreSQL16.

Los templates mantienen ISAPI_ALLOWED_TARGETS=[]/ISAPI_DISCOVERY_TARGETS=[] y aprobación NOT_AUTHORIZED/blocked. Ninguna credencial real fue generada, copiada o cambiada. No se creó .env.

## Bloqueos reales antes de arrancar

1. **Adopción y paquete revisado:** resolver formalmente la cuenta laplata-monitor y las rutas preparadas, con manifiesto nuevo de la adaptación. No utilizar el instalador6518 para una instalación inicial sobre este estado.
2. **Base/roles/HBA y esquema piloto:** requieren autorización DBA posterior. Incluir restricciones SQL05 que impiden activación y acotan el DVR65; probar permisos, sin afectar bases existentes.
3. **Secretos, DNS y HTTPS:** faltan server-cert.pem/server-key.pem/backend-ca.pem/dvr-ca.pem/isapi-aes.key/service.json/backend.env operativos. No se recibió FQDN ni certificados aprobados. Solo existen placeholders no utilizables.
4. **nftables y transporteDVR:** no se cargaron reglas. Conservar blocked hasta verificar un canal cifrado. Última evidencia6518:172.168.165.8:443 rechazado. Esta etapa no contactó al DVR. HTTP protegido exige aprobación, interfaz de túnel y validación de rechazo por otra interfaz; no basta una referencia administrativa.
5. **cgroups/I/O/LVM:** controladoresv2 disponibles; subtree_control sigue cpu memory pids sinio habilitado. No se creó/ejecutó la slice. Validar límites efectivos y capaLVM en una ventana autorizada, sin eludir guardias ni modificar particiones/montajes. BPF_FRAMEWORK no disponible; mantener nftables como control previsto.
6. **Respaldos y recuperación:** preparar claves nuevas/custodia y probar restauración aislada antes de guardar credenciales reales. No se ejecutaron backups o restauraciones sobre bases existentes.
7. **Ensayo nativo funcional:** falta probar el backend completo Node24/PostgreSQL16 con simuladores, HTTPS y cierre/recuperación. Las importaciones y systemd verify no sustituyen esa prueba. No ejecutar el laboratorio656 en producción.

Se comprobó espacio libre suficiente para el mínimo56GiB del perfil antes de preparar; no se instalaron cuotas ni se certificó capacidad para monitorear65sucursales. El intervalo/globalfalse y límites de la arquitectura permanecen sin activación. Cualquier corte del monitor actual exige una fase específica posterior.

## Pruebas y evidencias de esta etapa

VALIDACION.json resume transferencia, hash,12comprobaciones de seguridad del preparador,907payloads,7unidades,4importaciones, pruebas reales de permisos y conservación de121configuraciones/nft/rutas/servicios. server-evidence.json conserva el informe raíz íntegro; additional-checks.json recoge ausencia de certificados/configuración/listener y metadatos de dependencias.

Las520pruebas de6.5.18 son evidencia anterior y no se repitieron aquí: backend/frontend no se modificaron. Se verificaron otra vez los14archivos de CHANGES6516 y los SHA de los paquetes previos. No hay dependencias nuevas ni cambios en migraciones. No hubo push.

## Próxima fase recomendada

Autorizar primero una entrega compatible con la cuenta preparada y su adopción sin sobrescrituras, junto al aprovisionamiento exclusivo de base/roles, certificados/custodia y pruebas nativas con simuladores. Autorizar por separado la futura instalación de unidades, cambios de red y primer arranque vacío cuando sus requisitos estén resueltos. **No recomiendo autorizar todavía el arranque o un diagnóstico autenticado real.** El monitoreo automático continúa fuera del alcance.

## Archivos locales y registros del servidor

Nuevos locales: deployment/linux/production-6519/prepare_server.py y SHA; server-evidence.json; additional-checks.json; VALIDACION.json; INFORME.md; REVERSIÓN.md. README.md actualizado solo como índice. ZIP originales y aplicación intactos.

Registro principal servidor: /opt/la-plata-it-monitor-pilot/preparation-6519/PREPARATION-6519.json. Validación systemd: preparation-6519/systemd-validation.txt (sin advertencias). Staging original root protegido y upload se conservaron. El preparador es de ejecución única y rechaza colisiones: **no volver a ejecutarlo para verificar o continuar**. Las verificaciones posteriores deben ser de solo lectura y cotejar el manifiesto.

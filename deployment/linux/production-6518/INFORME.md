# Etapa 6.5.18 — Perfil de piloto manual aislado

## Resultado

Se preparó una instancia técnicamente acotada al DVR de la sucursal 65 y se probó el circuito desde la interfaz con PostgreSQL temporal y transporte ISAPI simulado. El perfil permite detección, confirmación del registro, edición, diagnóstico e historial; bloquea el motor automático en aplicación y base de datos. No se instaló ni inició la instancia en Ubuntu.

**La prueba autenticada real permanece bloqueada:** el puerto443 del DVR rechazó la conexión y no existe evidencia aprobada de un canal cifrado alternativo. También faltan la validación funcional completa Node.js 24/PostgreSQL 16, permisos/TLS/HBA, restauración e I/O efectivos antes del arranque. Este informe y el ZIP no autorizan instalación, reglas de red, SQL o servicios.

## Paquete entregado

- Entrega final: **artifacts/la-plata-linux-6518-r3.zip**, 1.731.581 bytes.
- SHA-256: **b3c15ddf4774ca1a6ada8474f26906069b198259dc0bbada12ef3800e086a8f8**.
- Sidecar: artifacts/la-plata-linux-6518-r3.zip.sha256.
- Bundle: artifacts/la-plata-linux-6518-r3/.
- 908 entradas: manifiesto y 907 payloads. SHA de cada entrada ZIP comprobado; payload descomprimido4.673.024bytes. Sin enlaces, duplicados, rutas no portables, .env, claves/certificados privados, credenciales, frontend/Tauri, tests o dependencias nativas.
- Aplicación base6.5.16 intacta. Perfil/deployment6.5.18; installationApproved=false, nativeValidation=pending, monitoringEnabled=false y realPilotApproved=false.
- Los ZIP6510,6512 y6517 conservan su SHA original. Los borradores internos6518 quedaron separados en artifacts/drafts-6518; usar exclusivamente la entrega r3 enlazada arriba.

Se reutiliza buildRelease con lock/npmoffline, ignore-scripts y exclusiones. El generador adapta componentes6512 en una carpeta propia dentro del nuevo ZIP, sin editar los archivos del perfil6512. La compresión y auditoría ZIP compartidas incorporaron soporte explícito para6518, manteniendo los perfiles anteriores. El verificador debe ejecutarse desde el bundle generado: depende de su lib.cjs adaptado, no de las plantillas de trabajo.

## Separación y protecciones

| Elemento | Preparación |
|---|---|
| Cuenta y servicio | laplata-monitor-pilot sin login; la-plata-it-monitor-pilot.service; laplatamonitor-pilot.slice. No creados en Ubuntu. |
| Aplicación | /opt/la-plata-it-monitor-pilot/{releases,current,tools}; scripts y selector protegidos. |
| Configuración | /etc/la-plata-it-monitor-pilot/private root:grupo0750/archivos0640; admin root0700/0600. Nuevos AES, tokens y certificados externos al release. |
| Registros y copias | Namespacejournal piloto, /var/lib/la-plata-it-monitor-pilot/logs y /var/backups/la-plata-it-monitor-pilot; presupuesto/guardias separados. |
| PostgreSQL | Base nueva laplata_monitor_pilot, roles lp_monitor_pilot_owner/migrator/admin/runtime/backup; no usa ni altera lp_soporte, su restauración o la base del monitor actual. |
| Backend | Solo127.0.0.1:9443 por HTTPS; vhost y snippet Nginx nuevos, upstream con CA/SNI monitor-pilot-backend.internal y verifyon. |
| Inventario piloto | Un único DVR activo, IP172.168.165.8, sucursal 65. No asocia cámaras de equipos anteriores ni habilita las65 sucursales. Usar Detectar equipo y Confirmar registro para conservar el permiso ISAPI y el cifrado. |
| Red | Tabla inet laplata_monitor_pilot, UID exclusivo, solo loopbackPG5432/respuestas9443. Con aprobación, exactamente172.168.165.8:443/HTTPS o:80/HTTP protegido anclado a una interfaz de túnel aprobada. Sin subredes, DNS o tráficoIPv6 del UID; nunca flush global. |
| Monitoreo | Entrada propia que no inicia el motor, fachada sin tick/activación/configuración, filtro HTTP independiente del proxy y CHECKs/revocaciones SQL. Global/sucursal/dispositivo permanecen false. |

El perfil aplica una lista de escrituras permitidas: registro de sucursales deshabilitadas, inventario, detección/confirmación y operaciones manuales de credenciales/diagnóstico/grabaciones. Reemplazos, activación del programador y otras escrituras quedan rechazados. Los controles administrativos originales siguen aplicándose. Nginx limita los métodos por rutas; el filtro del backend funciona también ante acceso directo al loopback.

El flujo recomendado es Detectar equipo → revisar datos → Confirmar registro; un alta manual genérica no sustituye la detección y su permiso ISAPI. No precargar un DVR antes de ese flujo, para evitar colisionar con el índice de único equipo activo. El paquete general sigue conteniendo capacidad de inventario65+, comprobada en simulaciones; esta base piloto restringe deliberadamente las altas a un DVR.

## SQL exclusivo, permisos y arranque

No se cambiaron database/migrations ni se ejecutó SQL en Ubuntu. Se prepararon los scripts propios01-create/02-policy/03-role-limits/04-smoke-runtime y **05-manual-only.sql**. El último es una política adicional de esquema del piloto, no una migración para bases operativas: agrega cuatro CHECKs (global/sucursal/dispositivo deshabilitados y destinoDVR), índice de único DVRactivo, trigger de sucursal 65 y revoca al runtime escrituras del planificador/activación.

Commissioning comprueba identidad de DB/rol, globalfalse, ausencia de leases/habilitaciones, inventario/cifrado/permisos acotados y existencia validada de CHECKs/índice/trigger. No alcanza con que haya cero dispositivos: si faltaSQL05 o el rol puede activar el control, bloquea el arranque. El DBA debe aplicar01–05 exclusivamente en la base nueva y con sus roles; scripts con guardas de nombre/propietario y transacciones donde corresponde. No repetirlos a ciegas ni usar un rol del monitor anterior.

La entrada usa pool máximo **cuatro**, reservando una conexión del límite runtimecinco para las guardias. Las revisiones de commissioning/estadísticas son secuenciales. El ensayo comprueba permisos efectivos mediante SET ROLE dentro del clúster temporal; no demuestra autenticación HBA ni el límite de conexiones de login en PostgreSQL16. Se requiere validar ambos con el usuario real antes de arrancar. PUBLIC CONNECT de otras bases debe tratarse con una política HBA/autenticación por base/rol aprobada por DBA; conceder CONNECT solo a la nueva base no basta por sí solo para impedir conexiones a las otras.

## Transporte y aprobación

private/pilot.json y admin/host-approval.json son archivos protegidos del servidor, sin endpoint para que el cliente los autorice. El template NOT_AUTHORIZED/blocked no puede arrancar por sí solo. La aprobación futura registra referencia y vencimiento de máximo siete días; la guardia compara la política pública del proceso con la aprobación administrativa y publica atestación válida como máximo120segundos. Cambiar la política o vencerla bloquea operaciones sensibles. La fábrica de transporte vuelve a comprobar el destino/protocolo/puerto/CA y la vigencia antes de cada solicitud ISAPI, incluso frente a permisos antiguos guardados en PostgreSQL.

Modos preparados:

- blocked: sin egressDVR, ISAPI_DISCOVERY_TARGETS=[], ISAPI_ALLOWED_TARGETS=[]; detección autenticada/credenciales/diagnóstico/grabaciones responden503 antes de crear transporte. Inventario y consultas guardadas pueden utilizarse con autorización de piloto válida.
- https: solo puerto443 y CA protegida private/dvr-ca.pem; requiere demostrar certificado/cadena/SAN-IP correctos. No usar curl -k ni desactivar TLS.
- protected_http: solo puerto80, con channelApprovalReference y SHA256 de evidencia de canal cifrado aprobada. Exige además encryptedInterface de tipo wg/tun/vti/ipsec y la regla nftables incluye oifname. No se admite ens18: una ruta por otra interfaz queda rechazada. La aprobación debe probar que esa interfaz es un túnel cifrado real y validar el rechazo sin túnel; el nombre no demuestra criptografía por sí mismo. Es una aceptación humana root-owned, no una prueba criptográfica automática del VPN. Requiere evidencia del tramo Ubuntu–sucursal, evaluación del último tramo y riesgo residual aprobado. No existe todavía esa aprobación.

Digest por HTTP no cifra datos; HTTPS cliente–Ubuntu o un proxy localTLS no protegen el tramo al DVR. No se configuró VPN/túnel, no se cambió el DVR ni se copió contraseña alguna. ISAPI_ALLOWED_TARGETS siempre queda vacío; la detección autorizada reutiliza el mecanismo de registro y permisos cifrados del backend, evitando habilitaciones por ID/IP desde el frontend.

### Comprobación real acotada

El 03/11/2026 a las21:13:41UTC (18:13:41Paraguay) se intentó una conexión TLS con validación habilitada, únicamente a172.168.165.8:443: **ECONNREFUSED en8,73ms**. Cero credenciales, HTTP o ISAPI. La negativa no demuestra que el modelo jamás soporte HTTPS; demuestra que no fue posible validar ese canal en esta prueba. Evidencia tls-evidence.json. Último HTTP200 sin autenticación: evidencia6517; no se repitió HTTP ni se contactó otro DVR en6518.

## Recursos y validación nativa

Lectura SSH como lpsupp con huellaED25519 fijada, sin sudo ni contraseñas en archivos/argv. Evidencia host-evidence.json del03/11/2026 21:03UTC:

| Dato observado | Resultado |
|---|---|
| Sistema | Ubuntu24.04.4LTS, x64, Node.js 24.18.1, systemd255 |
| CPU/RAM | 2CPU,3,82GiB total y3,20GiB libres observados |
| Disco | 64,17GiB libres y4.919.133inodos disponibles |
| cgroups | v2; controladores cpu/io/memory/pids disponibles; subtree_control=cpu memory pids, sin io habilitado en esa observación |
| LVM | Filesystem252:0; io.stat contiene contabilidad252:0 y8:0; eso no prueba qué capa limita efectivamente |
| BPF | -BPF_FRAMEWORK; nftables es el control previsto, no filtrosBPFsystemd |
| Servicio piloto | No existe, inactive |
| Puertos | 9443libre,8443libre;5432con listener existente, preservado |

Se compilaron por stdin seis módulos propios con --check en Ubuntu/Node.js 24, hashes cotejados: entry/manual/network/commissioning/prepare/verify. No se ejecutaron imports o el backend, SQL, migraciones o servicios. Evidencia native-syntax-evidence.json. Esto no sustituye un ensayo funcional nativo completo.

Recursos preparados: backend CPUQuota25%, MemoryHigh256MiB, MemoryMax512MiB, TasksMax128; slice agregada CPUQuota50%, MemoryMax768MiB, TasksMax192 y swap0. Porcentajes de una CPU. SIGTERM, cierre60s, reinicio30s y máximo3intentos/300s. Drop-inI/O renderizable:20.000.000B/s lectura,10.000.000B/s escritura,500/250IOPS; no usa unidadesM ambiguas. prepare.cjs solo imprime, nunca aplica.

**La efectividad de límites todavía no está demostrada.** Sin instalar/ejecutar unidades no puede observarse su cgroup/io.max ni medirse throttling; las restricciones de esta etapa impiden esa prueba. La guardia exige límites reales y falla si faltan. Se necesitan autorización posterior y ensayo acotado sin llenar disco/OOM, elección de capaLVM y evidencia de paquetes nft. No se escribieron cgroups, montajes, LVM, fstab o reglas de red.

Presupuesto conservado56GiB, reserva12GiB, avisoslibre20/bloqueo12 y umbrales por aplicación/logs/backup/DB/WAL. Son guardias, no cuotas duras. PostgreSQL compartido y WAL no quedan limitados por la sliceNode. Respaldos cifrados, custodia de claves, retención y restauración satisfactoria aislada siguen siendo requisitos antes de introducir credenciales reales.

## Pruebas

**520 pruebas aprobadas, 0 fallidas y 0 omitidas: 384 backend y 136 escritorio.** Resultado final en TEST-RESULTS.json. Suite completa local: node backend/scripts/test-replacement.cjs, PostgreSQL 18 temporal independiente, Node.js 22.17.1 / Windows y Edge. No se utilizó la base operativa ni se hicieron solicitudes reales a DVR desde las pruebas.

Siete casos nuevos de política/entorno/filtro/fachada/red/commissioning/empaquetado y un ensayo con cuatro subcasos: canal bloqueado antes de transporte; interfaz → detección → registro con AES → diagnóstico/canales/HDD; SQL deniega activación/cambio de destino; errores conservan historia sin inventar normalidad. El ensayo crea laplata_monitor_pilot y roles propios **solo dentro del clúster temporal local del runner**, verifica origen/puerto/base de pruebas antes de hacerlo y elimina esos objetos al finalizar. La interfaz piloto se ejercitó con JSDOM y HTTPloopback con credenciales ficticias; los tests generales existentes siguen cubriendo Edge real. No se abrió una ventanaTauri nativa ni se ejecutó esta entrada en producción.

La suite general mantiene simulación65DVR y múltiples instancias, HDD/firmware, grabaciones, reemplazos, persistencia, incidencias/notificaciones y seguridad. La prueba nueva comprueba directamente cero checks automatic_isapi en SQL y arranca la fachada manual para demostrar que no pone en marcha el motor. El historial de detección se conserva separado del historial de diagnósticos.

Verificación reproducible local:

~~~powershell
Set-Location 'C:\Proyectos\la-plata-it-monitor'
node backend/scripts/test-replacement.cjs
node artifacts/la-plata-linux-6518-r3/linux/production-6518/verify.cjs artifacts/la-plata-linux-6518-r3
powershell.exe -NoProfile -File deployment/linux/production-6517/Audit-Package.ps1 -Zip artifacts/la-plata-linux-6518-r3.zip -ExpectedStage 6.5.18
~~~

## Procedimiento futuro y autorizaciones pendientes

[INSTALLATION.md](INSTALLATION.md), incluido también en el ZIP, contiene verificación, staging protegido, instalación sin start/enable, migración futura exclusiva, renderizadoI/O/nft, salud y rollback. La instalación de archivos es una autorización distinta del primer arranque; activar monitoreo no forma parte de ninguna fase del piloto.

Orden condicionado:

1. Autorizar transferencia del ZIP final y cotejar huellaSSH/SHA por canal independiente. No se transfirió en esta etapa.
2. Aprobar host: nueva cuenta/rutas, roles/HBA exclusivos, certificados/DNS/CORS, respaldo/restore, tablaUID propia, cgroup/I/O efectivo y plan de ensayo nativo Node.js 24/PostgreSQL 16. No usar el laboratorio656 en el servidor definitivo.
3. Autorizar instalación de archivos y creación de base nueva/migraciones/política05 por DBA. Backend/timers inicialmente stopped/disabled, inventario vacío; sin credenciales ni destinos reales.
4. Registrar aprobación de piloto temporal con transportblocked y targets[]; autorizar primer arranque vacío y salud. La guardia puede iniciar dependencias propias journal/network; no hacerlo sin autorización.
5. Solo tras transporte cifrado demostrado/aprobado, revisar configuración de único destino y renovar atestaciones. Desde el cliente HTTPS, Detectar → Confirmar → Verificar ahora una vez → historial. Mantener global/sucursal/dispositivofalse. Grabaciones son otra acción explícita,15min primero; ausencia por movimiento no implica falla.
6. Observar logs saneados, antigüedad, tiempos, CPU/RAM/DB/disco. No registrar en bloque ni activar los65DVR. Mantener el monitoreo anterior funcionando; corte/importación necesitan otra autorización y evitar dos programadores reales.

La entrega deja implementadas las correcciones que faltaban en6517 para inventario/manuales, pero la prueba autenticada y el despliegue aún dependen de los requisitos anteriores. No presentar el perfil preparado como validación nativa o aprobación de producción.

## Reversión y conservación

Sin instalación no hay cambios que revertir en Ubuntu. Tras autorización, rollback solo de unidades/releases/vhost propios y con servicio detenido/deshabilitado, schemaHash/toolingHash compatibles y release previo verificado. No revierte esquema ni elimina SQL05. Si cambia tooling/política se necesita plan específico. Conservar DB/AES/backups/historia; no borrar SoporteIT ni arrancarlo automáticamente. Retirar tabla nft propia únicamente tras comprobar ausencia de procesos/socket del UID y autorización específica de red; nunca flush global. Una instalación parcial exige revisión, no limpieza recursiva improvisada.

## Archivos

Nuevos: backend/scripts/build-linux-6518.cjs; backend/test/linux-pilot-6518.test.js; backend/test/linux-pilot-6518.integration.test.js; deployment/linux/production-6518/{manual.cjs,entry.cjs,network.cjs,commissioning-check.cjs,verify.cjs,prepare.cjs,05-manual-only.sql,nginx.conf.template,proxy.conf.template,INSTALLATION.md,host-readonly.cjs,tls-readonly.cjs,INFORME.md y evidencias/JSON}; ZIP/sidecar/bundle/REPORT6518-r3.

Modificados: backend/scripts/Compress-Linux6510.ps1 y deployment/linux/production-6517/Audit-Package.ps1 para reutilizarlos con el perfil6518; README.md para documentación. Backend/frontend6.5.16, .env, credenciales, dependencias, migraciones originales y ZIP anteriores conservados. No hubo push.

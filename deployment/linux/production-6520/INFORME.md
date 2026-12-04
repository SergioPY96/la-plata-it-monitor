# Etapa 6.5.20 — aprovisionamiento realizado

Servidor: Ubuntu 10.0.111.140. Ejecución el 04/11/2026, de 09:35 a 10:14, America/Asuncion. SSH con identidad previamente fijada. La instancia quedó preparada y detenida: el backend no arrancó, no hubo solicitudes ISAPI ni activación del monitoreo.

## Cambios y comprobaciones

| Componente | Resultado observado |
| --- | --- |
| Integridad previa | ZIP 6.5.18-r3 y 917 archivos preparados cotejados; paquetes anteriores conservados |
| PostgreSQL | Base exclusiva laplata_monitor_pilot y cinco roles nuevos; diez migraciones originales aplicadas solo a esta base |
| Aislamiento | Cuatro logins reales verificados, doce conexiones a otras bases rechazadas y cuatro pruebas negativas de privilegios aprobadas |
| Cuenta técnica | laplata-monitor, UID 999/GID 988, bloqueada y sin shell interactiva; sin privilegios administrativos |
| HTTPS | Certificado local para 127.0.0.1:9443 y monitor-pilot-backend.internal; cadena, SAN y contexto TLS de Node validados sin abrir listener |
| Secretos | AES de 256 bits, token administrativo y claves SQL generados en Ubuntu; protegidos fuera del repositorio |
| I/O | Prueba transitoria de 4 MiB de escritura y 4 MiB de lectura directa; límites efectivos comprobados y archivo eliminado |
| Red | nft --check aprobado; tabla piloto NO aplicada; rutas y reglas operativas conservadas |
| systemd | Siete unidades propias instaladas y validadas; todas inactivas; backend y timer deshabilitados |
| Respaldo | Copia cifrada del piloto y catálogo de 148 entradas verificado; restauración completa pendiente |

### PostgreSQL y migraciones

Roles exclusivos: lp_monitor_pilot_owner (NOLOGIN), lp_monitor_pilot_migrator, lp_monitor_pilot_admin, lp_monitor_pilot_runtime y lp_monitor_pilot_backup. Las contraseñas no figuran en parámetros ni informes. Se ejecutó el migrador Node original, con login migrator y SET ROLE owner; los diez checksums del ledger coinciden con el paquete aprobado. No se modificó ningún archivo de migración ni se creó una migración nueva. Se aplicaron las políticas piloto aprobadas 02, 03 y 05.

Se añadieron cuatro reglas al principio de pg_hba.conf, exclusivamente para los cuatro nuevos roles de login: rechazo local Unix, SCRAM a su propia base en 127.0.0.1, rechazo de otras bases IPv4 y rechazo IPv6. Se guardó el archivo anterior en /etc/la-plata-it-monitor-pilot/admin/backups-6520/pg_hba.before. La validación no encontró errores y se recargó PostgreSQL sin reiniciarlo. No se alteraron ACL ni permisos de roles/bases anteriores.

Las doce pruebas de aislamiento fueron rechazos de conexión antes de ejecutar SQL en lp_soporte, lp_soporte_restore_20261102 y postgres. Las pruebas negativas verificaron: DDL denegado al runtime, actualización del control global denegada al runtime, activación bloqueada incluso bajo owner por la restricción piloto y escritura denegada al backup. Estado final: global=false, cero DVR, cero checks y cero leases. Ninguna sucursal habilitada.

### Archivos, permisos y seguridad

Release adoptada: /opt/la-plata-it-monitor-pilot/releases/20261104T124031Z-9c957175. current apunta a esa release. tools, manifests y deployment.json registran la adopción de la cuenta técnica preparada en 6.5.19. El staging y el ZIP originales permanecen intactos.

Configuración de ejecución en /etc/la-plata-it-monitor-pilot/private: directorio 0750 y archivos 0640 root:grupo del servicio. La cuenta puede leer lo necesario, pero no escribirlo. Material administrativo y claves de respaldo en admin, directorio 0700 y archivos 0600, inaccesibles a la cuenta técnica. No se exportaron secretos a la evidencia local.

El certificado vence el 04/12/2026 a las 12:37:14 UTC (09:37:14 Paraguay). La aprobación temporal del host vence el 06/11/2026 a las 12:37:15 UTC; debe renovarse si caduca antes del arranque. Las listas ISAPI siguen vacías y el transporte bloqueado. La aprobación de firewall contiene NOT_AUTHORIZED_NOT_APPLIED; no constituye autorización de red ni de contacto con DVR.

Se corrigió únicamente la configuración CORS del piloto para usar los orígenes exactos http://tauri.localhost y https://tauri.localhost, aceptados por el validador existente. No hay comodines; el backend sigue siendo HTTPS. No se añadió autenticación de pantalla ni se modificó el frontend.

La configuración real se cargó como la cuenta técnica con Node 24: validación de configuración, TLS, seguridad y commissioning aprobadas. Esto NO equivale a una prueba HTTP del backend, que permaneció detenido.

### Recursos y unidades

La unidad transitoria de I/O usó CPU 10%, RAM 64 MiB, swap 0, 16 procesos y RuntimeMax 40 s. Se observaron 1 MiB/s de lectura/escritura en io.max; escritura de 4 MiB en 6,331 s y lectura en 4,029 s. systemd tradujo el dispositivo LVM configurado 252:0 al dispositivo físico efectivo 8:0. Esa normalización quedó registrada; el drop-in piloto usa 8:0 con lectura 20 MB/s, escritura 10 MB/s y 500/250 IOPS.

Los límites explícitos io.max del cgroup PostgreSQL estaban vacíos antes y después: no se limitaron ni se ejecutaron cargas sobre PostgreSQL. Solo se inició la unidad transitoria propia, ya retirada; la slice piloto sigue inactiva. Los límites efectivos de la instancia completa deberán verificarse en su primer arranque autorizado.

Unidades instaladas: la-plata-it-monitor-pilot.service, sus unidades block, backup, guard, network y guard.timer, y laplatamonitor-pilot.slice. Backend y timer: inactive/disabled. Las restantes: inactive/static. Se preparó un namespace journal propio y sus drop-ins; tampoco se inició. Se ejecutó daemon-reload, sin reiniciar servicios existentes.

### Corrección local del guardia de respaldo

La unidad de respaldo mantiene InaccessiblePaths sobre private. El guardia anterior intentaba leer allí la política al validar respaldos. Se corrigió el archivo desplegado para validar el respaldo mediante host-approval.json protegido en admin y su hash publicado en la atestación, manteniendo comprobaciones de caducidad, frescura y política. El camino del backend sigue validando private. No se debilitó el aislamiento de la unidad.

Se actualizaron los hashes de tools/manifiesto. Seis pruebas de regresión aprobaron tanto localmente como en Ubuntu/Node 24. El intento inicial terminó tras las pruebas por una expectativa de formato del reporter; se completó explícitamente con TAP y seis resultados aprobados. Los scripts de ese intento y su finalización se conservan como trazabilidad, no como instaladores reutilizables. No se inició la unidad backup.

## Respaldo y evidencia

Copia: /var/backups/la-plata-it-monitor-pilot/initial-6520.dump.cms; 76.227 bytes; cifrado CMS AES-256. SHA-256: 4879fdeebc3eb3b534ac89d523adb84d016313b019c186870c872cacdc3eac69. Se verificó el catálogo mediante descifrado en flujo, sin escribir un dump en claro. No se restauró ninguna base. La custodia externa de la clave y la restauración aislada siguen pendientes; ver RECUPERACION.md.

Evidencia raíz en Ubuntu: /opt/la-plata-it-monitor-pilot/provisioning-6520, con PLAN.json, STATE.json, eventos, resultados SQL y pruebas. Evidencia local final: evidence/STATE-final.json y guard-tests.tap. Los archivos sin sufijo final conservan observaciones anteriores a la corrección del guardia; para el resultado final usar STATE-final.json.

SHA del estado final: d0ff62292b47907c0058b60ac73fbb77e41b7d31d7187c71a2ef38391ad74add. ZIP de metadatos: 591384e3e4446c38b56894a1be4ca570ff63b8474e6a24018f0b7a0f0d83ff21. INTEGRITY.json y VALIDACION.json resumen la verificación. No contienen claves privadas ni contraseñas.

## Pruebas y límites de la entrega

Se ejecutaron las verificaciones SQL, permisos, integridad, sintaxis systemd/nft, configuración nativa Node 24, TLS sin listener, I/O acotado y catálogo cifrado descritas arriba. Las seis regresiones del guardia aprobaron en ambos entornos. Las 520 pruebas de 6.5.18 son evidencia anterior: no se declara una nueva ejecución completa de esa suite en esta etapa.

Nginx, SSH, las demás configuraciones PostgreSQL, las ACL anteriores, las rutas, el firewall operativo y los estados de servicios existentes conservaron sus valores comprobados. No hubo cambios de DVR, push ni monitoreo. No se incorporaron dependencias ni se alteraron backend/frontend/migraciones del paquete.

## Requisitos antes del primer arranque

1. Autorizar y validar la tabla exclusiva nftables con pruebas de paquetes; registrar su hash real. No retirar el bloqueo actual para forzar un arranque.
2. Revisar caducidad de certificados y aprobación de host; renovar de forma controlada si procede.
3. Custodiar fuera del servidor la clave del respaldo y probar una restauración en un clúster independiente y acotado.
4. Autorizar un primer arranque vacío para comprobar HTTPS, acceso SQL, guardias, cgroups y cierre ordenado. No habilitar el timer ni monitoreo automático.
5. Definir el acceso HTTPS del cliente: Nginx no fue modificado; 9443 sigue siendo exclusivamente loopback.
6. Aprobar un transporte cifrado al DVR 65 antes de proporcionar credenciales o ejecutar ISAPI. Esta etapa no lo habilita.

Recomendación: continuar solo con validación de red exclusiva, recuperación y primer arranque vacío autorizado. La instancia está aprovisionada, pero aún no está habilitada para producción ni para diagnosticar el DVR real.

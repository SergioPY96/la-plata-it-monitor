# Etapa 6.5.17 — Preparación del primer piloto

## Dictamen

**Paquete nuevo generado y circuito funcional demostrado con simuladores; piloto ISAPI real todavía bloqueado.** No se autoriza instalación ni arranque. La aplicación administra inventario de 65 sucursales, admite varios DVR por sucursal y ejecuta diagnósticos individuales con persistencia e historial en las pruebas. No se demostró todavía el circuito completo de la versión nueva en Ubuntu/Node.js 24/PostgreSQL 16 ni autenticación ISAPI real del DVR 65.

Se mantuvo la aplicación 6.5.16 sin cambios funcionales. Esta etapa añade empaquetado verificable, pruebas de entrega, comprobación nativa acotada y procedimiento condicionado. No se instaló/inició ningún servicio, transfirió el ZIP, ejecutó migración, abrió conexión a PostgreSQL operativo, modificó Nginx/nftables/DVR ni activó monitoreo automático. No se modificó la instancia que monitorea la sucursal 22. No hay push.

## Entrega e integridad

- ZIP: artifacts/la-plata-linux-6517.zip; sidecar: artifacts/la-plata-linux-6517.zip.sha256.
- SHA-256: **51c0ff2e229317c23dd571f7db796bcd559ddfc55d75ed2a51067af519773cdd**.
- Tamaño: 1.741.910 bytes. 907 entradas: manifiesto y 906 archivos inventariados. Payload descomprimido: 4.694.748 bytes.
- Verificación directa de cada entrada ZIP contra SHA del manifiesto, rutas portables, duplicados/enlaces y exclusiones: aprobada. Evidencia: PACKAGE-AUDIT.json. El manifiesto se valida además con los verificadores Node; un SHA aportado junto al ZIP requiere cotejo por canal independiente para autenticar procedencia.
- Sin .env, claves/certificados privados, secretos de ejecución, credenciales, frontend/Tauri, fixtures, tests o dependencias nativas. Backend y dependencias npm fijadas por lock, instaladas offline con ignore-scripts, sin descargar paquetes nuevos. El cliente actualizado se utiliza desde el proyecto local, no desde el ZIP del backend.
- ZIP 6.5.10 intacto: e3121dde2ad245aee922a9c817c2fb1b08e4863683b159839cf70ef7930d16b2.
- ZIP 6.5.12 intacto: 51f9884258e0cd566e238af63bcbaa4939f3c0cf2622c1f9417508dea5d8b889.
- Catorce fuentes funcionales/de pruebas de 6.5.16 cotejadas con CHANGES.json y once archivos protegidos de esquema/configuración sin cambios. No hay dependencias ni migraciones nuevas. SchemaHash: 8448646b8b53d0dd947d2ce446b8ec3ea8d14dd5afff02e1126221f6e26b6695.

Los metadatos distinguen deliveryStage=6.5.17, applicationStage=6.5.16 y deploymentStage=6.5.12. El campo stage=6.5.5 se conserva como contrato histórico del verificador base. El perfil de seguridad 6512 no se reescribió: installationApproved=false, monitoringEnabled=false, nativeValidation=pending y realPilotApproved=false. Verificador/gestor 6512 siguen siendo intencionales, junto al verificador adicional 6517 que exige las fuentes probadas.

## Funcionalidad comprobada

| Componente | Evidencia y límite |
|---|---|
| Sucursales 01–65 | Registro administrativo explícito, idempotente y sin habilitación; preserva nombres/flags previos. Edge verifica 65 opciones sin consultas DVR. |
| Varios DVR por local | Fixture con 66 dispositivos, dos en una sucursal; rechazo de duplicados, edición y consulta por ID sin perder historial. No se asume un DVR por sucursal. |
| Diagnóstico individual | 65 diagnósticos mediante API real/Express/PostgreSQL temporal y transporte ISAPI simulado; modelos/capacidades de 4, 8 y 16 canales. Edge verifica solicitud, resultado, detalle e historial en el flujo existente. No equivale a 65 sesiones Tauri nativas abiertas. |
| HDD, señal y grabaciones | Suite previa conservada: XML/JSON/firmware alternativo, señal independiente de grabación, HDD normal/falla/desconocido, intervalos 15 minutos/24 horas/7 días y búsquedas parciales sin falsas ausencias. No hubo vídeo descargado ni ISAPI real. |
| Planificador | Tres instancias simuladas con máximo global dos diagnósticos, sin duplicados; pausas remotas, cancelación, reinicios, fallos/recuperación y permisos. Cadencia inicial 900 segundos, DVR mínimo 60; despacho un segundo, espera inicial diez. No cambia flags de producción ni busca grabaciones automáticamente. |
| Incidencias/notificaciones | Pruebas existentes de dos fallas confirmadas/dos recuperaciones, historial y avisos internos sin duplicación siguen pasando. No se envían mensajes externos. |
| Equipos distintos de DVR | Módulo pasivo light-probes.js para router/gateway como router, computadora, teléfono IP, cámara e impresora; destinos explícitos aprobados, TCP sin autenticación/payload. Intervalo previsto 60 segundos, mínimo 30, timeout máximo dos segundos, cero reintentos. Falta integrar cola, cancelación del ejecutor, API/permisos e historial propios; presupuesto cuatro concurrentes es política, no una cola activa. |

La simulación no certifica consumo real ni capacidad ilimitada. Dos trabajos de 20 segundos estiman unos 660 segundos para 65 DVR con slots libres, más escrituras/despacho; timeouts, búsquedas manuales y consultas administrativas compiten por esos slots. El heartbeat de un segundo incrementa lecturas SQL. Observar antigüedad/pendientes y medir CPU/RAM/DB antes de ampliar por lotes. No se cambiaron límites systemd para forzar rendimiento.

## Conectividad y transporte real

SSH como lpsupp con huella fijada ED25519 SHA256:gMI6Vkuk+oNwckZivmmUTmjWLSjb1ate9pLcos/Py0A; contraseña únicamente en prompt, sin archivo de credenciales. Se reutilizó el script acotado 6515. Evidencia nueva: connectivity-evidence.json, 03/11/2026 20:35:21 UTC (17:35:21 Paraguay).

| Prueba al único DVR autorizado 172.168.165.8 | Resultado |
|---|---|
| Ruta | ens18, gateway 10.0.111.1 |
| Tracepath limitado | Destino alcanzado, cuatro saltos, PMTU 1400 |
| ICMP | Sin respuesta; un paquete transmitido observado de máximo cuatro configurados. No prueba caída. |
| TCP 80 | Conectó, 5,26 ms |
| TCP 443 | ECONNREFUSED, 5,11 ms |
| GET / sin autenticación | HTTP 200, 15 ms, 481 bytes leídos y descartados; sin redirecciones ni HTML persistido |
| ISAPI/credenciales DVR | Cero solicitudes / ninguna credencial utilizada |

No se confirmó fabricante, modelo, autenticación o datos de disco/cámaras a partir de HTTP 200. HTTPS del DVR sigue sin estar disponible en esta observación. Opciones a evaluar por redes/seguridad: HTTPS confiable ya soportado por el equipo, o canal cifrado autorizado hasta la red de la sucursal con evaluación del último tramo y aceptación formal del riesgo residual. No se implementó ni aprobó una solución de red. Digest sobre HTTP no cifra el tráfico; TLS entre Tauri y Ubuntu o un túnel SSH hacia Ubuntu no protege el tramo Ubuntu–DVR. No usar Basic por HTTP ni desactivar validación TLS global. Cualquier excepción HTTP de la aplicación requiere aprobación del servidor después de demostrar la protección, no un cambio editable por el cliente.

## Pruebas ejecutadas

**508 aprobadas, 0 fallidas, 0 omitidas: 372 backend y 136 escritorio.** Comando: node backend/scripts/test-replacement.cjs; salida final 0. PostgreSQL 18 temporal independiente y copia sin .env; Node.js local 22.17.1, Windows y Edge real. No se utilizó laplata_it_monitor operativo ni se contactaron dispositivos desde las pruebas. Resultado/hash del log: TEST-RESULTS.json.

Cinco casos nuevos de entrega incluidos en ese total: builder/contrato de fuentes 6516, plan sin efectos, exclusiones y capacidades, alteración/archivos extra, rechazo de falsas aprobaciones. La auditoría del ZIP completo se ejecutó además sobre sus 906 payloads, no solo el árbol previo a comprimir. Los checksums de los archivos aprobados se conservaron.

Comprobación nativa adicional por SSH: Node.js 24.18.1, Linux x64, cinco módulos de backend/verificador con sintaxis válida y SHA coincidente con el origen local. Se compilaron por stdin usando --check, sin ejecutar imports, backend, SQL, sockets DVR o crear archivos. Evidencia: native-syntax-evidence.json. **No es una ejecución funcional nativa ni valida dependencias, TLS, PostgreSQL, systemd o nftables.** No se ejecutó el laboratorio 6.5.6 en el servidor.

Comandos locales reproducibles:

~~~powershell
Set-Location 'C:\Proyectos\la-plata-it-monitor'
node backend/scripts/test-replacement.cjs
node deployment/linux/production-6517/verify.cjs artifacts/la-plata-linux-6517
powershell.exe -NoProfile -File deployment/linux/production-6517/Audit-Package.ps1 -Zip artifacts/la-plata-linux-6517.zip
~~~

Para otra compilación de revisión usar un nombre de salida NUEVO que comience con la-plata-linux-6517; no sobrescribir éste:

~~~powershell
node backend/scripts/build-linux-6517.cjs artifacts/la-plata-linux-6517-OTRA-REVISION
powershell.exe -NoProfile -File backend/scripts/Compress-Linux6510.ps1 -Bundle artifacts/la-plata-linux-6517-OTRA-REVISION -Zip artifacts/la-plata-linux-6517-OTRA-REVISION.zip
~~~

El compresor anterior se reutiliza sin modificaciones; reconoce deploymentStage=6.5.12. Las salidas contienen un ID nuevo; no se promete ZIP bit a bit idéntico. Las fuentes 6516 quedan fijadas por su evidencia, por lo que otros cambios requieren revisión deliberada en vez de omitir el control.

## Bloqueos y correcciones necesarias antes de autorizar

| Bloqueo | Condición para cerrarlo |
|---|---|
| Transporte DVR 65 | Seguridad/redes demuestra canal cifrado apropiado y aprueba destino/puerto, CA o excepción HTTP protegida. Falta esta evidencia y autenticación ISAPI real. |
| Perfil inicial impide piloto | Crear y revisar perfil manual acotado: Nginx permite escrituras necesarias pero deniega activaciones; nftables autoriza solo el destino aprobado; commissioning/guardia/attestation exigen global false e inventario piloto. El actual proxy solo lectura, guardia empty y egress loopback NO permiten este circuito. No alterar JSON para saltarlo. |
| Linux funcional nativo | Validar versión nueva con Node24/PG16 y simuladores sin uso de bases existentes; plan de ejecución y recursos aprobado. Sintaxis sola no lo resuelve. No iniciar servicios de producción para conseguir un verde. |
| Recursos/I/O | Confirmar CPU/RAM/espacio actuales, controladores cgroup v2, límites efectivos e io.max/rendimiento en LVM. Referencia previa: raíz 252:0/físico8:0; no se midió hoy. Backend 512MiB y slice768MiB no limitan PostgreSQL compartido. |
| Rutas/permisos | Staging nuevo root-owned, padres seguros, cuenta sin login, directorios de aplicación/configuración/admin/backups separados y secretos externos mínimos; todavía no provisionados por esta etapa. |
| PostgreSQL exclusivo | Base/roles nuevos, runtime/admin/migración/backup separados y denegación hacia DB ajenas pese a PUBLIC CONNECT. No cambiar lp_soporte ni restauración; SQL solo por DBA tras autorización. |
| nftables | Validación kernel/paquetes por UID, hash aprobado y recuperación propia sin flush global. Sin BPF_FRAMEWORK no confiar en IPAddressAllow/SocketBindDeny. No se aplicaron reglas. |
| HTTPS/CORS | DNS/certificados confiables en Tauri, backend127.0.0.1:8443 con CA/SNI, vhost exclusivo y orígenes exactos. No hay exposición HTTP administrativa aprobada. |
| Backups/recuperación | Custodia AES y claves de backup, copia cifrada acotada y restauración satisfactoria aislada. Retención y monitorización de DB/WAL/disco con umbrales reales, sin cuotas ficticias. |
| Cambio de instancia | Preservar monitor actual y evitar programadores reales simultáneos; corte/importación son otra autorización. El primer piloto debe ser únicamente manual. |

Los requisitos de host se revisaron contra 6512/6513/6516; no se volvieron a auditar con sudo, consultas PG o cambios de servidor en esta etapa. Las cifras previas de 2 CPU, 3,8 GiB de RAM y unos 64–65 GiB libres no son una medición actual de capacidad. Presupuesto conservado 56 GiB con reserva12/WAL8/backups20; guardias no equivalen a cuotas duras.

## Procedimiento del piloto y reversión

[PILOTO.md](PILOTO.md) contiene comandos exactos de transferencia futura con huella/SHA, verificación sin instalación, preparación de staging protegido y gestor de instalación vacío, creación/migración futura exclusivamente autorizada, salud, condiciones de parada, pasos desde Tauri y reversión. También se incluye dentro del ZIP. Es un procedimiento condicionado: no hay comando seguro que ejecute ahora ISAPI real sin cerrar los dos primeros bloqueos.

Secuencia autorizable: transferencia/verificación solamente; aprobación de host/TLS/roles/restore; instalación vacía detenida/deshabilitada; salud con global false; perfil piloto revisado y transporte seguro; un registro y un diagnóstico manual del DVR65; observación de historial desde la aplicación. Grabaciones son una acción separada. No activar programador, sucursales o equipos para comprobar diagnóstico manual.

Rollback no ejecutado: conservar archivos y datos, detener solo unidades propias cuando se autorice y volver a un release compatible por gestor; no revertir esquema ni borrar inventario/historial. Los hashes de tooling incluyen el perfil/procedimiento; no forzar update/rollback entre perfiles distintos. Si no hubo instalación, no hay cambios del host a deshacer. No borrar staging anterior, Soporte IT o respaldos.

## Archivos de esta etapa

Nuevos: backend/scripts/build-linux-6517.cjs; backend/test/linux-delivery-6517.test.js; deployment/linux/production-6517/{verify.cjs,Audit-Package.ps1,check-native-syntax.cjs,PILOTO.md,INFORME.md,connectivity-evidence.json,native-syntax-evidence.json,TEST-RESULTS.json,PACKAGE-AUDIT.json,INTEGRITY.json}; artifacts/la-plata-linux-6517/ y su ZIP/SHA/REPORT.

Modificado: README.md, solo documentación. Ningún archivo funcional de 6.5.16, esquema, dependencia, .env, secreto o perfil Linux 6512 se modificó.

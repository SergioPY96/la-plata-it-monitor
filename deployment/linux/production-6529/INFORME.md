Actualizacion 06/11/2026: DVR01 registrado desde la aplicacion (ID5, DS-7108HGHI-M1), permiso manual validado en Tauri y monitoreo automatico deshabilitado. DVR65 conserva ISAPI periodico. Ver [cierre de registro y pruebas](vpn-discovery/INFORME.md).

# Etapa 6.5.29 — Piloto real ISAPI mediante VPN

05/11/2026, horario de Paraguay. Se implementó y desplegó el permiso de VPN exclusivo del DVR65; se validaron diagnósticos reales y búsquedas manuales de grabaciones desde Tauri. **El piloto de conexión, HDD y señal está habilitado; la ampliación completa a eventos, grabaciones automáticas y detección de huecos sigue pendiente.**

## Resultados reales

| Comprobación | Evidencia |
| --- | --- |
| Servidor | 10.0.111.140, servicio la-plata-it-monitor-pilot.service activo y habilitado; HTTPS verificado |
| DVR autorizado | ID1, 172.168.165.8:80, exclusivamente mediante la VPN confirmada por el responsable |
| Autenticación | Digest; comprobación manual real 38 finalizada 05/11/2026 16:15:21 |
| Identidad | Hikvision DS-7104HGHI-M1/T, firmware V4.83.600, build 241230; serie conservada en resultado administrativo |
| HDD | Una unidad con estado explícito normal. Capacidad informada 953869, espacio libre 0; sin inferir unidades adicionales ni daño físico |
| Cámaras | Canales 01–04 con señal confirmada; se utilizó video_inputs como método compatible |
| Grabaciones, 15 minutos | Comprobación 47, finalizada 16:15:38: sin segmentos en los cuatro canales; no se abrió una falla por ausencia de movimiento |
| Grabaciones, 24 horas | Comprobación 57, finalizada 16:16:44: los cuatro canales con grabación encontrada y última grabación confirmada; intervalos antiguos sin recorrer, búsqueda histórica parcial |
| Monitoreo | Solo DVR65 pasó de TCP a ISAPI, cada 900 segundos. La computadora65 sigue por TCP5900; no se habilitaron otras sucursales |
| Primer ciclo automático | Comprobacion68 finalizada 05/11/2026 16:22:39: autenticacion correcta, HDD normal y cuatro canales con señal; cliente nuevo cerrado, sin adelantar next_due_at |

Las consultas reales se ejecutaron desde la aplicación nativa mediante HTTPS al backend, que emplea las credenciales cifradas del servidor para ISAPI. No se descargaron videos ni se modificó el DVR. Se consultaron identidad, canales, almacenamiento y metadatos de grabación con los endpoints y límites existentes. No se contactaron otros DVR.

En la ventana de 24 horas, la API interpretó como últimas grabaciones: canal01 05/11 08:24:15, canal02 09:15:40, canal03 12:42:28, canal04 07:10:09, horario de Paraguay. Esto identifica segmentos existentes; no demuestra grabación continua. El reloj local del DVR informó -03 y difirió aproximadamente un segundo del servidor. Su cadena heredada timeZone describe una regla DST con -02 para algunas fechas; debe contrastarse con la consola del equipo antes de usar ese campo para inferir huecos o grabación continua. No se cambió su reloj ni zona. Los valores UTC guardados y las fechas Paraguay de la interfaz se conservaron.

## Autorización y seguridad

El responsable confirmó expresamente que el trayecto completo está protegido por la VPN existente y autorizó utilizarlo. Se registró esa declaración con referencia ETAPA_6.5.29_VPN_CONFIRMADA_POR_RESPONSABLE, fecha, destino y huella de evidencia. **No se presenta como una auditoría independiente del cifrado de los gateways:** Ubuntu observa la ruta por ens18, origen10.0.111.140 y gateway10.0.111.1; no administra ni observa internamente esos gateways.

La aprobación, revocable y propiedad de root, está ligada al dispositivo, IP, puerto y archivo protegido de evidencia. El backend comprueba integridad y ruta antes de cada solicitud ISAPI. Revocación, cambio observable de ruta, pérdida de evidencia o permisos incorrectos impiden nuevas consultas. Infraestructura debe mantener el cifrado y evitar desvíos sin protección dentro de sus gateways; un cambio interno que conserve la misma ruta de Ubuntu no puede detectarse solo con ip route.

Se mantiene Basic prohibido sobre HTTP, Digest para el destino aprobado y validación TLS del cliente Windows. La aplicación no puede autorizar una IP arbitraria ni activar una marca VPN desde su formulario. Las credenciales se introdujeron en la ventana normal, sin depuración, y se almacenaron exclusivamente en PostgreSQL mediante AES-GCM con clave externa. No se exportaron contraseñas, claves AES ni token administrativo maestro. El cliente usa la autorización DPAPI y sesiones cortas verificadas por el backend.

## Cambios y correcciones

- backend/src/diagnostics/targets.js: conserva la referencia de protección VPN únicamente desde entradas de autorización del servidor.
- backend/src/diagnostics/overview.js: diferencia HTTPS y VPN aprobada; no confunde preparación, credenciales y autenticación comprobada.
- frontend/index.html y frontend/js/diagnostics-app.js: formulario administrativo de credenciales en el detalle del DVR, fuera de Editar dispositivo. POST por HTTPS, limpieza de campos, cancelación al cambiar de equipo y sin Web Storage.
- Herramientas Linux nuevas en vpn/tools: vpn.cjs, managed.cjs y authorization.cjs. Verificación por destino y solicitud, evidencia protegida, revocación y vínculo con la aprobación persistente de integridad.
- vpn/tools/network.cjs: elimina reglas duplicadas para una pareja IP/puerto ya autorizada. El permiso ISAPI utiliza la misma regla80 existente; el contenido aprobado y las reglas efectivas nftables permanecen exactamente iguales.
- Unidad propia del monitor: se añadió AF_NETLINK a RestrictAddressFamilies para leer rutas. CapabilityBoundingSet y AmbientCapabilities siguen vacíos, NoNewPrivileges activo y CapEff=0. No se concedió CAP_NET_ADMIN ni se modificaron rutas. Prueba nativa con usuario técnico y esas restricciones: lectura correcta y capacidades cero.

Dos validaciones detectaron problemas antes de completar el piloto: regla nftables duplicada y lectura de ruta bloqueada por la restricción de familias de sockets. Se corrigieron sus causas; hubo paradas/reinicios controlados del monitor. No se omitió el guardián ni se aplicaron reglas generales de firewall. La compilación entregada usa tauri/custom-protocol y su política nativa de producción fue verificada como desarrollo=false.

No se crearon migraciones ni se alteraron las 13 existentes. Se preservaron roles ajenos, límites I/O PostgreSQL, bases Soporte IT, Nginx, SSH y hashes de respaldos previos. El cambio de método se realizó mediante la API administrativa, conservando el vencimiento y bloqueo del planificador, sin escrituras SQL para adelantarlo.

## Pruebas

| Batería final | Resultado |
| --- | --- |
| Backend completo con PostgreSQL independiente | 448 aprobadas, 0 fallidas, 0 omitidas |
| Frontend completo, incluyendo navegador real | 146 aprobadas, 0 fallidas, 0 omitidas |
| Ubuntu nativo con PostgreSQL temporal y red privada | 6 aprobadas, 0 fallidas; laboratorio limpiado, sin tráfico real DVR |
| Tauri nativo: HTTPS, DPAPI, permiso VPN y formulario | 4 aprobadas |
| Tauri real: diagnóstico manual, grabaciones15m, grabaciones24h y habilitación ISAPI de DVR65 | 2 verificaciones aprobadas por ejecución; ver evidencia individual |

Casos nuevos: permiso exclusivo, revocación, evidencia alterada, permisos y enlaces, ruta ausente/cambiada, HTTP sin aprobación VPN, reglas duplicadas, credenciales por HTTPS, limpieza y respuestas tardías. Las regresiones incluyen 65 equipos simulados y los modelos/firmwares previamente soportados. No se generaron fallas físicas reales ni consultas masivas para probar alertas.

## Artefactos y despliegue

- Paquete final: vpn/package-r2.zip, 882 archivos del manifiesto, sin secretos ni archivos de pruebas. SHA-256: 60b0abcff80be7496f3d6c9f0ebd1afdaf841a26237f17444ce6abcb399f66f2.
- Release: 20261105T185951Z-3c3b184a, revisión6.5.29-vpn-r2, con ajuste operativo posterior de Netlink vinculado a integridad.
- Cliente: artifacts/LaPlataITMonitor-6529-vpn.exe. SHA-256: 8098443aec905799da8e688d9c50255ed23a30cb888983e32ca3e32a0cea88b5.
- Configuración privada: vpn65-approval.json y políticas pareadas del monitor, fuera del repositorio. Los archivos locales APPROVAL.json y las evidencias contienen la declaración y metadatos públicos, no secretos.
- Evidencia en vpn/evidence: ubuntu.json, native-ui.json, real-manual.json, real-recordings.json, real-recordings-24h.json, pruebas individuales, capturas y tests-r2.log.
- Procedimiento de uso: [vpn/OPERACION.md](vpn/OPERACION.md). El informe anterior se conserva como [antecedente](INFORME-PREVIO-VPN.md).

## Reversión y pendientes

Los respaldos cifrados anteriores permanecen intactos. Antes del cambio se creó otro respaldo del piloto y se guardaron instantáneas privadas bajo /opt/la-plata-it-monitor-pilot/validation-6529-vpn/rollback, incluyendo políticas, entorno, herramientas y unidad. Para revertir: detener únicamente el piloto y sus temporizadores propios; restaurar coordinadamente archivos y enlace de release anterior, revisar la unidad, ejecutar daemon-reload y renovar la aprobación de integridad antes de arrancar. El último respaldo no se debe restaurar innecesariamente: conservar las credenciales nuevas y el historial; no hubo migraciones que deshacer. Puede devolverse solo el método del DVR a TCP mediante administración autorizada si se necesita suspender ISAPI.

Quedan pendientes: recopilación de eventos y uptime según evidencia del firmware; búsquedas automáticas de grabación con presupuesto/lease propios; detección de huecos basada en política de grabación y cobertura completa; validación de reloj/segmentos con la consola del DVR; incorporación explícita y progresiva de otros destinos. No afirmar que las cámaras graban continuamente a partir de señal o de segmentos encontrados. Se conserva la detección existente de incidencias con dos fallas/recuperaciones confirmadas, sin inventar errores o enviar notificaciones externas.

El certificado de Windows→Ubuntu sigue venciendo el 02/02/2027; preparar renovación antes del 03/01/2027. No se hizo push.

Cierre verificado a las 16:24 Paraguay: servicio activo/habilitado PID53640, 76 comprobaciones, una credencial AES-GCM, cuatro canales sincronizados sin duplicados y cero incidencias. Proximo DVR ISAPI: 16:37:37; computadora TCP: 16:35:55. Respaldo cifrado posterior completado a las 16:23:02, incluyendo las nuevas credenciales cifradas. Tauri reabierto en prueba de lectura mostro el resultado automatico, HDD normal y los cuatro canales con señal (2 comprobaciones aprobadas adicionales). Evidencia final: vpn/evidence/ubuntu-active.json y real-observe-test.json. Las instantaneas anteriores de ubuntu.json y AUDITORIA.json se conservan como antecedentes, no como estado final.
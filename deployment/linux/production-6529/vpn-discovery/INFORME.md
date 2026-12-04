# Corrección y cierre del registro de DVR desde Windows

Actualizado el 06/11/2026, horario de Paraguay. **El DVR de sucursal01 ya fue registrado desde la aplicación y su autorización manual funciona.** La validación pendiente y la documentación se completaron tras resolverse el fallo de revisión automática por créditos del espacio de trabajo. No se repitió el despliegue ni se recreó el equipo.

## Resultado comprobado

| Componente | Resultado |
| --- | --- |
| DVR01 | ID5, 172.168.101.8, HTTP80 por VPN aprobada, modelo DS-7108HGHI-M1 |
| Registro | Confirmado desde la aplicación; credenciales configuradas y permiso manual vigente |
| Diagnóstico histórico | Comprobación98, 05/11/2026 16:56:30: autenticación correcta, HDD normal, 8 canales informados |
| Señal observada | 2 canales con señal y 6 sin verificar; estos últimos no son fallas físicas confirmadas |
| Monitoreo DVR01 | Deshabilitado; sucursal01 tampoco fue habilitada automáticamente |
| DVR65 | Conserva ISAPI automático; computadora65 conserva TCP |
| Backend | Activo/habilitado PID55362, sin reinicios inesperados; HTTPS e integridad verificados |
| Custodia | Credenciales exclusivamente cifradas en PostgreSQL, AES externa y autorización DPAPI en Windows |

La comprobación de interfaz del 06/11 fue exclusivamente de lectura: no inició nuevas consultas al DVR. El resultado del 05/11 se muestra con su fecha y carácter histórico. No se interpretan los seis estados desconocidos como cámaras averiadas. No se habilitó el monitoreo del equipo nuevo sin una acción administrativa adicional.

## Causas corregidas

El perfil productivo autorizaba el DVR65 registrado, pero su lista de destinos para detección estaba vacía. El adaptador administrado tampoco admitía el identificador de una detección ni conservaba correctamente la protección VPN al pasar al ID definitivo. Las credenciales no podían resolver ese rechazo previo al contacto con el equipo. La captura mostraba además HTTPS/80, que no coincide con el HTTP/80 autorizado y comprobado para sucursal01.

La nueva prueba integral detectó que la vista técnica omitía adapter_key al consultar el dispositivo registrado, por lo que no reconocía su permiso. Esa omisión fue corregida antes de desplegar.

## Implementación

- Permiso root exclusivo de detección para sucursal01, IP172.168.101.8 y TCP80, basado en la confirmación expresa del responsable de que utiliza la misma VPN protegida de punta a punta. Ubuntu valida evidencia, destino y ruta; no se declara auditoría independiente del cifrado interno de los gateways.
- Una solicitud previa sin credenciales desde Ubuntu confirmó HTTP401/Digest en 22ms. Se mantiene Basic rechazado sobre HTTP y no se omite TLS en Windows→Ubuntu.
- La autorización se conserva después de Confirmar registro y se vincula al ID que genera PostgreSQL, sin copiar ese ID manualmente a PowerShell. La revocación y los cambios de destino bloquean nuevas consultas.
- Evidencia por sucursal/IP/puerto, preparada para varios DVR por sucursal sin compartir permisos entre destinos. Solo se autorizó adicionalmente el equipo01; no se habilitaron las 65 sucursales.
- Nuevo GET administrativo /api/inventory/discovery-targets: expone solo IP, sucursal, puerto, protocolo y tipo de protección. No contacta dispositivos ni permite autorizar IP desde el frontend; no expone claves, hashes de evidencia o rutas privadas.
- Botón Usar destino aprobado de esta sucursal: carga los valores desde Ubuntu y limpia las credenciales; la detección y el registro requieren acciones explícitas. Los errores de destino no autorizado se distinguen del rechazo de autenticación.
- Nftables: una sola regla adicional UID999→172.168.101.8 TCP80 en la tabla propia, conservando el resto de reglas. No se abrió una subred ni se modificó el acceso SSH o reglas ajenas.
- Sin migraciones nuevas ni cambios de roles PostgreSQL. Se conservaron las 13 migraciones, bases Soporte IT, límites I/O, certificados, credenciales existentes y respaldos anteriores. El registro nuevo quedó sin monitoreo automático.

Código actualizado: backend/src/diagnostics/discovery-targets.js y overview.js; backend/src/inventory/discovery.js; backend/src/routes/discovery.js; frontend/index.html; frontend/js/discovery-app.js e inventory-api.js; herramientas managed.cjs, vpn.cjs, authorization.cjs y network.cjs de este directorio. Se conserva la procedencia de los cambios en SOURCE-CHANGES.json de la etapa.

## Pruebas y evidencia

| Conjunto | Resultado |
| --- | --- |
| Backend completo con PostgreSQL independiente y DVR simulados, 05/11 | 455 aprobadas, 0 fallidas u omitidas |
| Frontend completo, 05/11 | 148 aprobadas, 0 fallidas u omitidas |
| Ubuntu nativo con PostgreSQL temporal y red privada | 7 aprobadas; sin tráfico real DVR y laboratorio limpiado |
| Tauri real previo al registro | 3 aprobadas: HTTPS/DPAPI, destino HTTP80 y rechazo de HTTPS80 antes de consultar DVR |
| Tauri real después del registro, 06/11 | 4 aprobadas: política HTTPS/DPAPI, permiso persistente y credenciales, historial de 8 canales, monitoreo deshabilitado y lectura sin escrituras |

La integración simulada cubre autorización → detección → revisión → confirmación idempotente → cifrado → diagnóstico → revocación sin borrar historial. Las credenciales ficticias del caso HTTPS80 rechazado no fueron transmitidas al DVR ni almacenadas. No se copiaron credenciales reales al repositorio ni al cliente.

Evidencia local: evidence/tests.log, cargo.log, native-ui.json, registered-native-ui.json, approved-targets.json, registered-overview.json, registered-history.json, registered-dvr01.png y ubuntu.json. El archivo ubuntu.json conserva las fases del despliegue y el cierre del 06/11; APPLIED describe el estado anterior al registro del usuario, mientras USER-REGISTRATION-STATUS y FINAL-RESUMED describen el estado posterior.

Pruebas nuevas: backend/test/vpn-discovery.integration.test.js, vpn-discovery-policy.test.js y desktop/test/discovery-targets.test.js. Validación local reproducible del registro ya existente: node deployment/linux/production-6529/vpn-discovery/test-registered.cjs. Requiere esta computadora autorizada, el cliente entregado y su autorización DPAPI; solo consulta datos guardados del ID5. No ejecuta diagnósticos reales.

## Uso en Windows

Cliente: C:\Proyectos\la-plata-it-monitor\artifacts\LaPlataITMonitor-6529-registro.exe.

Para el equipo01 ya registrado: Dispositivos → sucursal01 → dvr. No volver a detectarlo para crear otro registro. Usar Estado técnico guardado, Ver historial o una nueva Verificar ahora autorizada. Los resultados del historial no son estados actuales en vivo.

Para un destino adicional aprobado: seleccionar su sucursal → Detectar equipo → Usar destino aprobado de esta sucursal → indicar nombre y credenciales → Detectar equipo → revisar → Confirmar registro. Si no hay un permiso específico, el backend rechaza el contacto antes de consultar el DVR. Las contraseñas se introducen únicamente en la aplicación, no en el chat.

## Paquete, servidor y recuperación

Paquete package.zip: 882 archivos de manifiesto, SHA-256 6805bec9fdff33226db505c1151a99cd99fffa1e5678e68bbe149ae5bb5c8fbb.
Cliente SHA-256: 778c524aa56dbb3115c8bf2f5d0d604ea8590e617e0811a0ed451384614e0371.
Release: 20261105T194938Z-d84e0d9c. Se conservaron los artefactos anteriores y no se hizo push.

Al cierre del 06/11 a las 08:26 Paraguay: backend e integridad correctos, guardia y temporizador de respaldos activos, 3 dispositivos, 2 habilitados para monitoreo, 2 credenciales y un permiso manual registrado. El trabajo de respaldo finalizó con Result=success y ExecMainStatus=0; el archivo cifrado más reciente fue creado a las 02:35:22 Paraguay del 06/11. Se verificó su existencia, tamaño no nulo y preservación de los respaldos anteriores. No se afirma una nueva prueba de restauración de ese archivo específico; se conservan las pruebas de restauración previas.

Antes del despliegue se generó otro respaldo cifrado y una instantánea privada en /opt/la-plata-it-monitor-pilot/validation-6529-discovery/rollback. Ante un defecto crítico: detener únicamente el piloto, restaurar coordinadamente herramientas/políticas/entorno/enlace de release y su regla nft, renovar integridad y arrancar tras verificar los controles. No restaurar una base antigua para revertir código ni borrar el DVR01, sus canales, credenciales o historial creados desde la aplicación. No hay esquema que revertir. Los scripts server.py y native.py son operaciones de aplicación única; no volver a ejecutarlos sobre el mismo directorio de validación.

Quedan fuera de esta corrección la activación automática del DVR01, la aprobación de otros destinos y las funciones aún pendientes de eventos o grabaciones automáticas del diagnóstico completo.
# Etapa 6.5.29 — Informe de avance y bloqueo del diagnóstico real

Fecha: 05/11/2026. **Resultado parcial: el diagnóstico completo real no está habilitado.** El responsable confirmó que aún no existe un canal cifrado aprobado hacia el DVR 65. No se enviaron credenciales al DVR ni se cambiaron sus configuraciones.

## Resultado comprobado

| Componente | Resultado |
| --- | --- |
| Ubuntu / backend | Actualización de código aplicada por SSH; servicio activo y habilitado, PID 50917 al cierre |
| HTTPS Windows → Ubuntu | Validado con Tauri nativo contra https://10.0.111.140:9443, sin omitir certificados |
| PostgreSQL | Conectado; 13 migraciones conservadas, ninguna ejecutada en esta etapa |
| Planificador | Activo persistentemente; se conservan exclusivamente los dos destinos TCP autorizados |
| DVR 65 | ID 1, 172.168.165.8:80; solo apertura TCP, sin solicitudes HTTP autenticadas |
| Computadora 65 | ID 4, 172.168.165.6:5900; solo conectividad TCP, sin sesión VNC |
| ISAPI real | Bloqueado: cero credenciales DVR y cero destinos ISAPI autorizados |
| Vista Windows | Estado técnico guardado, con autorización DPAPI automática y controles administrativos del backend |
| Inventario | Dos equipos habilitados en una sucursal; no se habilitaron las otras 64 |

La última comprobación registró 28 verificaciones conservadas. La actualización no altera la política de los sondeos existentes de 15 minutos, concurrencia 2 y protección contra duplicados. El servicio sigue independiente de Windows. Nftables propio y ajeno, roles PostgreSQL, límites I/O de PostgreSQL y hashes de los respaldos anteriores coincidieron con la evidencia previa. No se hicieron cambios en Soporte IT, secretos ni reglas de red.

## Cambios implementados

- El adaptador conserva identidad ISAPI disponible y saneada (fabricante, modelo, serie, firmware, fecha del firmware y nombre); elimina coincidencias con las credenciales. Conserva canales deshabilitados cuando el firmware los informa explícitamente.
- Nuevo GET administrativo `/api/devices/:id/diagnostic-overview`: consulta transaccional de solo lectura de inventario, comprobaciones e incidencias almacenadas. No inicia tráfico de diagnóstico. Invalida observaciones de destinos modificados y distingue información de inventario de evidencia ISAPI histórica.
- Nueva vista **Estado técnico guardado**: muestra requisitos pendientes, identidad, HDD, canales, grabaciones e incidencias con fechas y antigüedad. Los eventos no consultados y los huecos de grabación no demostrados aparecen sin verificar.
- Corregida la presentación del historial TCP: disponibilidad de puerto no se presenta como autenticación ISAPI ni como verificación de HDD, cámaras o grabación.
- Se mantienen los parsers de modelos 26, 35 y 65, diagnóstico HDD, señal, búsqueda manual paginada y diferencias entre señal y grabación.

Archivos de aplicación modificados: `backend/src/adapters/recorders/hikvision/{parse,index,discovery}.js`, `backend/src/diagnostics/service.js`, `backend/src/routes/diagnostics.js`, `frontend/index.html`, `frontend/js/diagnostics-app.js`. Nuevo: `backend/src/diagnostics/overview.js`. Ajustados los scripts locales de empaquetado y procedencia del cliente. No hay migraciones nuevas.

Pruebas nuevas: `backend/test/dvr-overview.integration.test.js`, `backend/test/hikvision-identity.test.js`, `backend/test/hikvision-tls.test.js`, `desktop/test/dvr-overview.test.js`. Preparación, evidencia y operación de esta etapa en este directorio; los archivos de procedencia también incluyen cambios conservados de etapas anteriores.

## Pruebas ejecutadas

| Conjunto | Aprobadas | Fallidas / omitidas |
| --- | ---: | ---: |
| Backend, incluyendo PostgreSQL independiente y regresiones | 439 | 0 / 0 |
| Frontend, incluyendo navegador real | 144 | 0 / 0 |
| Transporte ISAPI HTTPS simulado, ejecutado adicionalmente | 1 | 0 / 0 |
| Ubuntu nativo, PostgreSQL temporal y red aislada | 5 | 0 / 0 |
| Aplicación Tauri nativa → backend Ubuntu real | 5 | 0 / 0 |

La prueba TLS simulada confirma que un certificado no confiable impide enviar autenticación y que una CA aprobada permite el intercambio cifrado. No acredita un canal seguro real hacia el DVR.

En Tauri se verificaron la recuperación DPAPI sin copiar claves, la consulta administrativa del resumen sin iniciar diagnósticos, los estados pendientes, el historial TCP correctamente delimitado y el panel con los dos equipos autorizados. Evidencias: `evidence/native-ui.json`, `saved-overview.json`, `dvr-readiness.png`, `ubuntu.json`, `tests.log` y `tls.log`.

Una conexión sin autenticación a 172.168.165.8:443 no pudo establecerse (35 ms). No se escanearon otros puertos. Esto no demuestra que el modelo carezca de HTTPS: puede estar deshabilitado o configurado en otro puerto.

## Paquete y despliegue

- Backend: `package.zip`, 871 archivos de manifiesto, sin frontend, Tauri, pruebas, .env ni claves privadas.
- SHA-256: `2323245a689beb02c3f4994941565a3405703d3104fffa230ce61a26b3a17032`.
- Release Ubuntu: `20261105T180051Z-1c159ac3`, alcance código y vista guardada, sin migraciones ni destinos nuevos.
- Cliente Windows: `artifacts/LaPlataITMonitor-6529.exe`.
- SHA-256 del cliente: `a5d67e158d75cbd6dc4afad695e4b9eee1d5f9487092e41cf6040f9e445b1e47`.

Los paquetes y clientes anteriores se conservaron. No se hizo push. La autorización persistente se vinculó de nuevo a la integridad del código autorizado; el guardián y sus paradas por fallas críticas permanecen activos. No se simuló una avería del backend operativo en esta etapa.

## Funcionalidades pendientes y camino crítico

**La Etapa 6.5.29 completa sigue pendiente.** No se verificaron contra el DVR real serie, firmware, HDD, canales, grabaciones, reloj, uptime ni eventos. La consulta nueva organiza evidencia guardada; no implementa por sí misma recopilación nueva de eventos, búsquedas automáticas de grabaciones, detección completa de interrupciones ni alertas adicionales de grabación.

El siguiente paso recomendado es que el responsable del DVR confirme o autorice HTTPS nativo compatible, con TLS 1.2+ y certificado verificable para su IP; alternativamente debe aprobarse y demostrarse otro canal cifrado de extremo a extremo. El procedimiento detallado está en [PLAN-HTTPS.md](PLAN-HTTPS.md). No se necesita compartir contraseñas por chat.

Después de validar el canal: aprobar destino exacto y CA en el servidor, aprovisionar credenciales mediante entrada protegida, realizar un diagnóstico manual y contrastar los resultados con la consola del DVR. Solo entonces evaluar activación ISAPI automática del equipo. Las grabaciones automáticas requieren un presupuesto y bloqueo propios: los trabajos generales actuales tienen plazo 20 s y lease 60 s, frente a búsquedas manuales de hasta 120 s. No se añadieron a ciegas al planificador.

La ausencia de segmentos en cámaras por movimiento no demuestra una falla. Para detectar huecos hacen falta reloj validado, paginación completa y política de grabación continua conocida. Los eventos deben implementarse según evidencia del firmware; un evento inactive no prueba señal y un flujo persistente requiere límites específicos. Uptime ausente permanece desconocido. No se amplió automáticamente a otros locales.

El certificado actual Windows → Ubuntu vence el 02/02/2027; preparar su renovación antes del 03/01/2027. Esta conexión segura del cliente no resuelve el transporte Ubuntu → DVR.

## Comprobación y recuperación

Validación sin contactar al DVR: abrir `artifacts/LaPlataITMonitor-6529.exe`, seleccionar Dispositivos → sucursal 65 → DVR → Estado técnico guardado. Debe mostrar el bloqueo y desconocidos, y conservar la distinción del historial TCP. La prueba automatizada equivalente es `node deployment/linux/production-6529/test-native.cjs`; requiere el ejecutable de validación local y la autorización DPAPI ya existente.

En Ubuntu: `systemctl is-active la-plata-it-monitor-pilot.service`, `systemctl is-enabled la-plata-it-monitor-pilot.service` y consultar HTTPS con la CA aprobada, sin excepciones TLS. No ejecutar botones de diagnóstico ISAPI hasta resolver el canal.

Antes del cambio se generó un respaldo cifrado y una instantánea privada de configuración bajo `/opt/la-plata-it-monitor-pilot/validation-6529`. Ante un defecto crítico, detener exclusivamente las unidades del piloto, conservar evidencias y restaurar coordinadamente el enlace de release, manifiesto, deployment y aprobación de integridad desde la instantánea. Revalidar el guardián antes de arrancar. No cambiar únicamente el enlace ni desactivar la comprobación de integridad. No se requiere rollback SQL: no hubo migraciones ni cambios históricos. La versión anterior y los respaldos se conservan; no tocar bases o servicios de Soporte IT.
## Continuación solicitada: VPN existente (05/11/2026, 15:25 Paraguay)

La nueva instrucción autoriza integrar la VPN administrada por Infraestructura. Se volvió a acceder por SSH y se comprobó la ruta por 10.0.111.1/ens18. Ubuntu no presenta túneles locales observables ni asociaciones IPsec; esto no excluye una VPN entre gateways. Sigue pendiente demostrar su alcance cifrado y aprobar los posibles segmentos HTTP de LAN antes de enviar credenciales. El backend y los dos sondeos TCP continúan activos; cero destinos ISAPI y cero credenciales DVR. No se hicieron cambios de configuración ni solicitudes DVR autenticadas en esta continuación.

Evidencia y secuencia de implementación: [vpn/AUDITORIA.json](vpn/AUDITORIA.json) y [vpn/PLAN.md](vpn/PLAN.md). No se considera completada la etapa de diagnóstico real por la mera existencia declarada de una VPN.
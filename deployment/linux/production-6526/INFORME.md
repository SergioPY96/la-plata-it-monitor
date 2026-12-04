# Etapa 6.5.26 — Gestión y monitoreo 24/7

Validación: 5 de noviembre de 2026. Servidor 10.0.111.140. Instancia y base exclusivas del monitor: la-plata-it-monitor-pilot / laplata_monitor_pilot.

## Resultado real

El backend quedó activo y habilitado en systemd; el programador persistente está activo. Hay 65 sucursales registradas y **un solo dispositivo monitoreado**, DVR 65 (172.168.165.8:80), mediante conexión TCP sin credenciales y sin enviar bytes de aplicación. Las otras 64 sucursales siguen deshabilitadas. No se consultaron otros equipos.

Dos comprobaciones automáticas consecutivas quedaron almacenadas: 05/11/2026 09:37:15 y 09:52:15 (America/Asuncion), con 11 ms y 5 ms. Se ejecutaron con la aplicación cerrada. Confirmar TCP disponible no verifica autenticación, HDD, señal ni grabaciones: esos resultados permanecen sin verificar. El puerto 443 no estuvo disponible en la comprobación acotada; no se enviaron credenciales por HTTP ni se cambiaron configuraciones del DVR.

## Cambios implementados

- Inventario admite múltiples DVR/NVR, cámaras, computadoras, routers, gateways, teléfonos IP, impresoras y otros dispositivos por sucursal. Validación de escritura, duplicados y autorización administrativa permanecen en el backend.
- Nuevo método automático tcp_connect reutiliza almacenamiento de checks, historial, incidencias y notificaciones. Los diagnósticos ISAPI existentes se conservan, condicionados a transporte seguro y autorización del destino.
- Panel e interfaz muestran alcance de TCP, última observación, historial automático, método e intervalo. No se infiere salud del HDD ni grabación a partir de TCP.
- Nuevo adaptador de planificación TCP con cancelación, límites, destinos registrados y aprobados por el servidor. Registrar una IP desde la aplicación no autoriza conectarse a ella.
- Rotación de clave administrativa: nueva aceptada, anterior rechazada (401), sin mostrar valores ni guardar credenciales DVR en Windows.
- Perfil gestionado protegido por manifiesto y autorización persistente revocable, revisión 5. Guardián e integridad permanecen activos.

Release Ubuntu: 20261105T122941Z-080bcde2. Solo se actualizaron archivos, permisos, política nftables y base exclusivos del monitor. La regla añadida limita egreso del UID técnico al DVR 65, TCP 80. Se preservaron reglas ajenas, roles y ACL de otras aplicaciones, límites I/O de PostgreSQL y respaldos anteriores.

## PostgreSQL y permisos

Nueva migración **011_managed_connectivity.sql**: amplía tipos de dispositivo y agrega método de comprobación. Los diez archivos históricos de migraciones se cotejaron por SHA-256, sin modificarlos. Se aplicó exclusivamente a laplata_monitor_pilot, con bloqueo y transacción.

managed-permissions.sql retira las restricciones iniciales que impedían administrar el piloto y otorga los permisos de ejecución necesarios sobre el esquema propio. El usuario runtime no recibe DDL ni borrado de históricos. No se alteraron bases de Soporte IT.

## Límites y prevención de falsas alarmas

- Intervalo del único piloto: 900 segundos. Concurrencia global máxima: 2.
- Separación de despacho: 1 segundo; espera de arranque: 10 segundos; timeout TCP: 1.500 ms.
- Sin reintentos inmediatos: nueva comprobación en el siguiente período. Bloqueos PostgreSQL y leases impiden duplicados entre instancias y verificaciones manuales.
- Incidencias: dos fallos confirmados consecutivos para abrir, dos recuperaciones para resolver. Una falla TCP se describe como indisponibilidad del servicio; no daño físico.
- Slice: CPU 50%, memoria alta 512 MiB/máxima 768 MiB, swap 0, 192 tareas. Backend: CPU 25%, memoria 256/512 MiB, 128 tareas. I/O del padre: lectura 20 MB/s, escritura 10 MB/s, 500/250 IOPS. Sin cuotas de directorio ficticias.
- Guardián cada 60 s; controles de integridad, nftables, certificados, permisos y recursos continúan vigentes.

## Pruebas y evidencia

| Validación | Resultado |
| --- | --- |
| Backend y regresiones | 406 aprobadas, 0 fallos |
| Desktop / frontend, incluidos casos Edge | 137 aprobadas, 0 fallos |
| Ubuntu, PostgreSQL temporal aislado y 65 equipos simulados | 7 aprobadas |
| Tauri nativo real por HTTPS, clave nueva, inventario y piloto | 7 aprobadas |
| Repetición automática real | Dos checks TCP, separados por 15 minutos |
| Reinicio exclusivo del backend | PID 39868 → 40690; intención activa recuperada |
| Respaldo cifrado y restauración real aislada | 11 tablas cotejadas por huella y conteo; 11 migraciones |
| Limpieza de restauración | Cluster privado sin listener TCP; copia pausada, sin backend; recursos eliminados |
| Seguridad final | Guardián y respaldo activos; roles ajenos, nftables ajeno y respaldos anteriores intactos |

No se reinició Ubuntu. La recuperación probada corresponde al reinicio del servicio; un ensayo de reinicio completo del host queda para mantenimiento autorizado. Las pruebas simuladas no son una medición de carga de las 65 redes reales.

Evidencia: evidence/automated-tests.log, native-ui.json, tauri-managed-pilot.png, final-windows-api.json y archivos ubuntu-*.json. El ZIP de evidencia pública fue verificado por SHA-256 y manifiesto, sin exportar secretos ni copias de rollback privadas.

## Uso en Windows

Cliente actualizado: C:\Proyectos\la-plata-it-monitor\artifacts\LaPlataITMonitor-6526.exe. Cerrar el cliente anterior y abrir esta versión. Backend: https://10.0.111.140:9443. Tauri se validó realmente con certificado confiable, panel sin inicio de sesión y autorización administrativa en memoria. La CA, sus claves y la configuración TLS no se sustituyeron en esta etapa.

La clave nueva está cifrada con DPAPI CurrentUser en Documentos, carpeta **La Plata IT Monitor - Administración 2026-11-05**. ACL: solo el usuario Windows destinatario y SYSTEM. Para administrar, seguir OPERACION.md; no enviar el archivo ni la clave por chat. El ejecutable es versionado, sin instalador firmado ni actualización automática.

## Paquetes e integridad

Paquete desplegado: package-r2.zip, 871 entradas del manifiesto, SHA-256 **8a5c2d2a097e79a25969d7e3e2a9db9c67cb53f0b257288635845902191c6baf**. Es el paquete de actualización de esta instancia gestionada; no se presenta como instalador genérico. Se excluyen frontend, Tauri, pruebas, .env, credenciales y claves privadas del paquete servidor. Los paquetes anteriores se conservaron.

Ejecutable Windows SHA-256: **e1f58d84868ca6bbe51b1eead1ea960cad960d93559ea8f4523795c9d680b46a**.

## Pendientes y ampliación

1. Aprobar un canal cifrado verificable para ISAPI del DVR 65. Hasta entonces HDD, cámaras y grabaciones no pueden diagnosticarse de forma autenticada. No se almacenaron credenciales DVR nuevas.
2. Registrar equipos y aprobar explícitamente cada destino y puerto en el servidor, con su actualización coherente de permisos, integridad y nftables. No abrir todas las sucursales automáticamente.
3. Validar capacidad y conectividad por grupos pequeños antes de habilitar cada sucursal/dispositivo. Hoy solo hay un destino real autorizado; el máximo configurado del perfil es 256 destinos por clase.
4. Sondas específicas SNMP, SIP, métricas del sistema y análisis de routers no se implementaron: por ahora la disponibilidad genérica es TCP y los diagnósticos especializados son los ISAPI existentes.
5. Renovar certificado servidor antes del 03/01/2027 (vence 02/02/2027); mantener custodia y recuperación externa verificable de claves. La entrega administrativa DPAPI no sustituye una política de recuperación de Windows/DPAPI.

## Reversión segura

Pausar el programador desde la aplicación con autorización administrativa; la pausa se persiste. Deshabilitar el dispositivo para retirar solo su monitoreo. Ante falla crítica detener exclusivamente la-plata-it-monitor-pilot.service; no modificar servicios ajenos. El guardián conserva su parada de seguridad.

Respaldos y archivos anteriores permanecen conservados bajo administración root. Para revertir código, usar un release compatible con el esquema 011 y mantener inventario e historial. No ejecutar automáticamente la reversión del antiguo piloto restringido: sus límites de una sucursal/equipo y esquema anterior requieren revisión tras ampliar el inventario. Una restauración de base debe hacerse primero aislada, pausando el monitoreo antes de iniciar cualquier backend restaurado. No se incluye una migración destructiva de bajada.

No hubo push, cambios de DVR, consultas masivas, alteraciones de Nginx/SSH ni eliminación de datos o respaldos de Soporte IT.
## Archivos principales creados o modificados

- backend/src/monitoring/service.js, control.js, light-probes.js y nuevo tcp-service.js.
- backend/src/incidents/evaluate.js; backend/src/dashboard/service.js.
- backend/src/inventory/validation.js y service.js; backend/src/diagnostics/service.js.
- frontend/index.html y frontend/js/inventory-app.js, monitoring-app.js, dashboard-app.js.
- database/migrations/011_managed_connectivity.sql (nueva).
- Adaptaciones de empaquetado y procedencia en deployment/linux, y pruebas de backend/frontend/integración correspondientes.
- production-6518/authorization.cjs y network.cjs: vinculación del perfil gestionado y destinos concretos.
- production-6526/managed.cjs, entry.cjs, commissioning-check.cjs, managed-permissions.sql, server.py, native.py y recovery.py.
- production-6526/admin-client.cjs, check-pilot.cjs, test-native.cjs, paquete y evidencias verificadas; INTEGRITY.json y OPERACION.md.
- README.md: enlace al resultado actual. Ejecutable Windows versionado en artifacts/LaPlataITMonitor-6526.exe.

Los auxiliares server.py/native.py/recovery.py corresponden a la ejecución controlada de esta etapa; no deben usarse como instalador repetible en otro servidor.
# Etapa 6.5.27 — Equipos por sucursal y sondeos ICMP/TCP

Fecha: 05/11/2026, horario America/Asuncion. Servidor: 10.0.111.140. Base exclusiva: laplata_monitor_pilot.

## Resultado y alcance

Se implementó y desplegó la ampliación de sondeos, con el backend activo y habilitado en systemd. La aplicación Windows fue comprobada realmente contra HTTPS Ubuntu. **El piloto completo de la sucursal 65 todavía está pendiente de su inventario real y autorizaciones exactas. No están monitoreados todos los equipos ni las 65 sucursales.**

| Elemento | Estado confirmado |
| --- | --- |
| Sucursales registradas | 65 |
| Sucursales habilitadas | Solo 65 |
| Equipos reales registrados y monitoreados | Un DVR, ID 1, 172.168.165.8:80 |
| Método real activo | TCP sin credenciales y sin bytes HTTP |
| Intervalo del DVR | 900 segundos |
| ICMP contra sucursales | Deshabilitado: cero destinos aprobados |
| ICMP dentro de red aislada | Eco real satisfactorio a 192.0.2.65 ficticia; RTT 0,022 ms |
| HDD, cámaras y grabaciones reales | Sin verificar; ISAPI autenticado bloqueado por transporte |
| Otros equipos de sucursal 65 | Faltan direcciones, puertos y aprobación; no se inventaron ni escanearon |

Las confirmaciones TCP no prueban salud física, autenticación, señal de cámaras ni grabación. Los canales analógicos del DVR no se registraron como cámaras IP ficticias.

## Cambios implementados

1. Se conserva el inventario de múltiples DVR/NVR, cámaras, computadoras, routers, gateways, teléfonos IP, impresoras y otros equipos por sucursal, con alta, edición y habilitación administrativa independiente.
2. Nuevo método icmp_echo IPv4: un paquete por trabajo, binario fijo, argumentos separados y shell deshabilitado. No utiliza DNS ni recibe comandos del cliente. Timeout 1.500 ms, cancelación y límite de salida de 8 KiB; no guarda stdout/stderr crudos.
3. ICMP y TCP reutilizan el planificador persistente, bloqueos PostgreSQL, historial e incidencias existentes. El cambio de método se revalida antes de guardar una observación y se diferencia la identidad ICMP para no mezclar rachas entre métodos.
4. Los checks ICMP se almacenan como automatic_icmp, separados de automatic_tcp e ISAPI. RTT preciso queda en details.connectivity.rtt_ms; la columna histórica latency_ms mantiene su tipo entero.
5. Permisos faltantes, herramienta ausente, ejecución incompleta o respuesta inválida generan Sin verificar. Una respuesta ICMP ausente no es una falla física; su incidencia se titula Sin respuesta ICMP.
6. Se conservan apertura tras dos fallos consecutivos y resolución tras dos recuperaciones. No se generaron fallas artificiales en equipos reales.
7. La interfaz ofrece ICMP o TCP explícitos, muestra método, tiempos, última comprobación e historial. El panel agrupa equipos de todos los tipos; conserva filtros y actualización cada 30 segundos exclusivamente desde PostgreSQL.
8. Las escrituras siguen protegidas por el backend. Se verificó el rechazo sin clave y el rechazo de ICMP sin autorización, conservando intacta la configuración TCP del DVR.

## Ubuntu, permisos e ICMP

El sistema tenía ping_group_range=1 0. Además /usr/bin/ping posee cap_net_raw=ep y no se puede ejecutar bajo NoNewPrivileges con CapabilityBoundingSet vacío: se confirmó con ping -V en una unidad transitoria aislada, sin paquetes.

Se preparó un helper propio root-owned en /opt/la-plata-it-monitor-pilot/tools/production-6518/icmp-ping, modo 0555, sin capacidades de archivo, con SHA-256 fijado en el manifiesto y en el perfil. Es copia byte a byte del binario aprobado del mismo Ubuntu; /usr/bin/ping no se modificó. El backend conserva sus capacidades vacías y no recibió CAP_NET_RAW.

La prueba funcional configuró permiso de sockets datagrama para el GID 988 y una dirección ficticia **solo dentro de un namespace de red privado**. Se comprobó que era diferente al namespace del host. El adaptador ejecutó un eco real con el helper sin capacidades y obtuvo respuesta. Las unidades transitorias y archivos temporales se limpiaron; el sysctl y las rutas del host quedaron intactos.

Para ICMP real falta aprobar el permiso datagrama restringido al grupo técnico, confirmar que no contenga otras cuentas y aprobar IP exactas y reglas nftables específicas. El perfil exige binario/hash/grupo aprobados; no permite activar planes ICMP simplemente desde Windows. No se instaló una regla sysctl global ni se abrieron destinos adicionales.

Fuente técnica del permiso de sockets ICMP: [documentación oficial del kernel](https://docs.kernel.org/networking/ip-sysctl.html). La aprobación del GID no sustituye la autorización de destino ni el firewall.

## Despliegue y PostgreSQL

Paquete final: **package-r3.zip**, SHA-256 **66c9d8351fcb920a01af8aa62bc4b1600ab4ba633e649edc83cf1739f31ad840**. Manifiesto verificado: 870 archivos. El helper se deriva en el servidor de su binario aprobado; no se distribuye un ejecutable Linux desconocido ni se instala un paquete del sistema.

Release final: **20261105T135122Z-3c80d8c1**. Se mantuvieron las versiones y paquetes anteriores, enlaces de reversión y snapshots root-only. Los paquetes contienen backend y dependencias, sin .env, claves, certificados privados, frontend, Tauri ni pruebas.

Nueva migración: **012_icmp_connectivity.sql**, aplicada únicamente a laplata_monitor_pilot, dentro de transacción y bloqueo. Amplía la restricción de check_method y agrega un índice parcial de checks ICMP. No habilita equipos ni modifica resultados históricos. Los once archivos anteriores y sus checksums fueron cotejados sin cambios. El ajuste final del helper no requirió otra migración.

No se alteraron bases o roles de otras aplicaciones, Nginx, SSH, rutas, reglas nftables ni configuraciones del DVR. No se hizo push. El backend se reinició de forma controlada para actualizar su código; recuperó la intención persistente de monitoreo del único DVR.

## Recursos y seguridad

Concurrencia global máxima 2, separación de despacho 1 s, espera inicial 10 s y leases de 60 s, compartidos con la exclusión de verificaciones manuales. No hay reintentos inmediatos: el siguiente intento respeta el período configurado. Intervalos administrativos de 60 a 86.400 segundos; piloto en 900.

Se conservaron los límites de systemd: backend CPU 25%, RAM máxima 512 MiB y TasksMax 128; slice padre CPU 50%, RAM máxima 768 MiB, swap 0 e I/O limitado. Guardián y respaldos continúan activos, con autorización persistente revocable e integridad de fuentes, configuración y helper. No se quitó ningún control para lograr el arranque.

La simulación de 65 equipos mixtos demuestra funcionamiento y prevención de duplicados, no capacidad garantizada de las redes reales. La activación debe ser progresiva y medir duración, errores y carga; especialmente ISAPI puede necesitar intervalos mayores que TCP/ICMP.

## Pruebas realizadas

| Prueba | Resultado |
| --- | --- |
| Backend y regresiones con PostgreSQL independiente | 422 aprobadas, 0 fallos/omitidas |
| Frontend, integración y Edge | 138 aprobadas, 0 fallos/omitidas |
| Ubuntu/Node 24 y PostgreSQL temporal, 65 equipos simulados mixtos | 13 aprobadas; sin tráfico a DVR reales |
| Eco ICMP real en namespace privado | Satisfactorio, un paquete, sin capacidades, RTT 0,022 ms |
| Tauri nativo contra HTTPS Ubuntu | 8 comprobaciones aprobadas |
| Control administrativo | Escritura sin clave rechazada; clave DPAPI existente funciona |
| ICMP no autorizado | Rechazado antes de sondear, conserva método TCP |
| Continuidad real | Checks TCP programados conservados y visibles después de la actualización |

La repetición final completa está en evidence/automated-tests.log. Las pruebas nativas no reutilizan PostgreSQL operativo ni envían ISAPI a dispositivos reales. La clave administrativa existente se descifra exclusivamente en memoria para la validación y no se imprime ni guarda en el perfil de la aplicación.

El primer ZIP preparado por Windows fue rechazado por nombres de entrada con separadores no Unix; se generó otro con rutas Unix explícitas sin relajar el extractor. Una expectativa de texto del rechazo de ICMP se corrigió para coincidir con el mensaje seguro existente. Las ejecuciones finales pasan; se conservan los intentos previos identificados.

## Transporte ISAPI y pendientes reales

La única nueva comprobación acotada de TLS hacia el DVR 65 encontró el puerto 443 no disponible, en 5 ms. No se envió autenticación y no se desactivó validación de certificados. El servicio continúa autorizado solo a TCP 80 para comprobar disponibilidad; no envía HTTP.

Antes de diagnosticar HDD, señal o grabaciones hace falta HTTPS confiable o una alternativa cifrada aprobada, instalada y validada con sus controles server-side. No se considera una VPN o puente propuesto como solución ya disponible. No se cambiaron configuraciones del DVR.

Para completar la sucursal piloto se requiere una lista por equipo con nombre, tipo, IP exacta, método ICMP/TCP, puerto si corresponde y aprobación de acceso. Con esos datos se podrán registrar equipos deshabilitados, aprobar destinos uno por uno y luego activar cada plan. Las otras 64 sucursales siguen deshabilitadas y no se probaron.

## Respaldos, uso y reversión

Se creó un respaldo cifrado posterior a la migración 012, preservando los anteriores. Su huella figura en evidencia de Ubuntu. La restauración real satisfactoria de la etapa 6.5.26 sigue siendo referencia de recuperación; el nuevo respaldo de esquema 012 no se restauró otra vez en esta etapa. No se declara una prueba que no se ejecutó.

La clave administrativa DPAPI entregada en Documentos en 6.5.26 continúa vigente. Cliente actualizado: **artifacts/LaPlataITMonitor-6527.exe**. SHA-256: **b54766ec9535e9eb2f9773c3fea5c630d914c9b7f707eae33c5aa05be604d45d**. No es un instalador firmado ni incorpora actualizaciones automáticas. Certificado HTTPS actual del backend: renovar antes del 03/01/2027; vence el 02/02/2027.

Consultar [OPERACION.md](OPERACION.md) para autorización administrativa, comprobaciones y reversión. Ante falla crítica detener solo el servicio del monitor. La reversión debe preservar esquema 012 e historial y mantener coherentes release, manifiesto, políticas y autorización; no aplicar migraciones destructivas ni restaurar una base sobre otra sin validación y aprobación.

## Archivos principales

- backend/src/monitoring/icmp-probe.js (nuevo), light-probes.js, tcp-service.js, service.js y control.js.
- backend/src/incidents/evaluate.js, dashboard/service.js y diagnostics/service.js.
- database/migrations/012_icmp_connectivity.sql (nueva).
- frontend/index.html, frontend/js/monitoring-app.js y dashboard-app.js.
- backend/test/icmp-probes.test.js, managed-icmp.integration.test.js y managed-icmp-policy.test.js (nuevos); desktop/test/monitoring.test.js y replacement-e2e.test.js.
- backend/scripts/build-linux.cjs y verify-client-provenance.cjs: exclusión del staging operativo y procedencia explícita de los cambios.
- deployment/linux/production-6527: perfil gestionado, entrada, red preparada, auxiliares revisados, pruebas, paquetes, evidencia, INTEGRITY.json y procedimientos. Los auxiliares son de una sola ejecución; no instaladores genéricos.

## Estado de aceptación

Software extendido, desplegado y probado. Un DVR real con TCP 24/7; ICMP probado realmente en aislamiento y preparado sin privilegios extra del backend. **No se declara completado el monitoreo de toda la sucursal:** faltan inventario, autorizaciones ICMP del host y transporte ISAPI seguro.
## Cierre verificado en Ubuntu

05/11/2026 10:55:04 (Paraguay): backend activo/habilitado, PID 43328; autorización persistente revisión 7; guardián y timer de respaldo activos. Seis checks reales automatic_tcp conservados, todos satisfactorios. Último: **10:52:18, 5 ms**, ejecutado automáticamente después del release final y con la ventana de prueba Tauri cerrada. No se adelantó el vencimiento para fabricar esta evidencia.

Los temporales ICMP se limpiaron y el sysctl del host sigue en 1 0. El binario del sistema conserva sus capacidades originales; el helper propio no tiene ninguna. Se cotejaron reglas nftables, roles ajenos, límites de PostgreSQL y respaldos anteriores. Evidencia final: evidence/ubuntu-FINAL-R3.json, ubuntu-ICMP-NATIVE.json, ubuntu-APPLIED-R3.json y native-ui.json.

Archivo de evidencia pública: SHA-256 fb82e67d088da5c1e5cc29a82c451aa09db80995f635903bb1aa61c5acd8df92; contenido cotejado por manifiesto. No se exportaron backups cifrados, claves ni archivos root de reversión. El inventario faltante continúa solicitado al responsable; sin esos datos no se amplía el piloto real.
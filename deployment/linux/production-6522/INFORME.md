# Etapa 6.5.22 — validación final y arranque controlado

Servidor: Ubuntu 10.0.111.140. Fecha: 04/11/2026, America/Asuncion. Cierre verificado: 13:58:22 Paraguay. Kernel: 7.0.0-42-generic. Acceso SSH con la identidad previamente fijada.

## Resultado

El backend piloto arrancó de forma controlada y acreditó HTTPS, conexión PostgreSQL, guardias, límites efectivos y comunicación con la interfaz. La restauración del respaldo más reciente y las pruebas nativas simuladas pasaron. Al finalizar se detuvo el backend temporal; backend y guard.timer siguen deshabilitados para inicio automático y el puerto 9443 quedó cerrado. El monitoreo automático nunca se activó.

Permanece activa y habilitada únicamente la unidad de red exclusiva del piloto, junto con sus dependencias de journal y slice. Su tarea es conservar/recrear la política nftables del UID técnico; no ejecuta diagnósticos, no abre el backend y no habilita el programador.

## Acciones ejecutadas en Ubuntu

1. Se cotejaron 907 archivos desplegados y el manifiesto de herramientas, diez migraciones/checksums, cuenta nologin, permisos de secretos, certificados, vigencia de aprobación y SHA de los dos respaldos. PostgreSQL, Nginx, SSH y Soporte IT conservaron sus estados previos.
2. Se restauró la copia cifrada más reciente en un clúster temporal independiente, sin escucha TCP, con socket privado y PrivateNetwork. Se verificaron identidad distinta al clúster operativo, 19 tablas, conteos, diez checksums y rechazo de activación por las restricciones SQL del piloto. Se retiraron únicamente el clúster/directorios temporales propios.
3. Se ejecutó una prueba transitoria de I/O directo de 4 MiB de escritura y 4 MiB de lectura. Se comprobó la limitación efectiva a 1 MiB/s con el kernel actual, sin cambiar el cgroup PostgreSQL.
4. Se validó y aplicó solo la tabla inet laplata_monitor_pilot. Las sondas del UID 999 permitieron PostgreSQL y rechazaron otros destinos IPv4/IPv6. Se preparó y canceló una reversión temporal durante la prueba. No se ejecutó flush ruleset ni se cambiaron rutas o reglas generales.
5. Se agregó únicamente /etc/systemd/system/multi-user.target.wants/la-plata-it-monitor-pilot-network.service, mediante systemctl add-wants. Se retiró la tabla propia ya probada, con el backend detenido y sin procesos del UID técnico, y la unidad de red la recreó y validó correctamente. No se editó el contenido de unidades, Nginx, PostgreSQL ni SSH.
6. El guardián aprobó sus límites efectivos y la política antes de permitir el arranque. Se inició temporalmente el backend y se esperó salud con plazo acotado, sin habilitar autostart.
7. Se ejecutaron ocho comprobaciones autenticadas dentro de Ubuntu, 30 pruebas nativas con respuestas simuladas en otro clúster aislado, seis comprobaciones públicas en Edge y siete comprobaciones administrativas en Edge.
8. Se cerró ordenadamente el backend/timer, se verificaron logs y estado SQL, se eliminaron el sobre cifrado y los recursos efímeros, y se exportaron solo metadatos no secretos. La sesión SSH se cerró y se invalidó la autorización sudo temporal.

No se ejecutaron migraciones ni restauraciones sobre laplata_monitor_pilot, lp_soporte u otras bases existentes. No se consultaron DVR reales, no se modificó su configuración ni se generó tráfico masivo.

## Restauración y custodia

Respaldo restaurado: /var/backups/la-plata-it-monitor-pilot/20261104T141434812Z-173b22f2.dump.cms, 76.371 bytes. SHA-256: 22a573ecab389a2331392a1f933711d5a187cbb161b898ddf9d531ee002077d5.

Destino temporal: laplata_monitor_restore_652200000001, en otro clúster con system_identifier distinto. El servidor temporal usó solo un socket propio 0700; el número 55421 corresponde al nombre del socket PostgreSQL, no a un listener TCP. La restauración se realizó por flujo de descifrado, sin escribir un dump en claro y con --single-transaction/--exit-on-error/--no-owner/--no-privileges.

Resultados: 19 tablas y todos sus conteos coincidentes, incluido un dispositivo; diez migraciones/checksums coincidentes; global=false y restricción de activación comprobada. Cero credenciales DVR y cero resultados de diagnóstico en el respaldo. No se acredita recuperación de credenciales reales porque no existen en este piloto. Clúster detenido y directorio temporal eliminado.

La clave de recuperación del respaldo y la AES permanecen en Ubuntu, con permisos mínimos y fuera del repositorio. No se rotaron ni copiaron esas claves. La custodia externa todavía no está acreditada: falta designar custodio y ubicación segura. La restauración demuestra recuperabilidad con la clave presente, pero no recuperación ante pérdida total del servidor sin una copia externa de esa clave. Completar esa custodia antes de incorporar credenciales/datos reales.

## nftables y persistencia

Tabla exclusiva: inet laplata_monitor_pilot; UID 999 de laplata-monitor. La política permite únicamente PostgreSQL por loopback y respuestas del HTTPS piloto. El transporte DVR continúa blocked y no hay destinos ISAPI autorizados. IPv6 y los demás destinos del UID quedan denegados. El puerto 9443 tiene restricciones de entrada y el backend escucha solo en loopback.

Sondas medidas: PostgreSQL permitido en 0,06 ms; otros destinos locales IPv4 y dirección SSH del servidor rechazados en 0,01 ms; IPv6 rechazado en 0,05 ms. Se conservó el umbral de seguridad de 900 ms. Una conexión SSH desde otro UID siguió funcionando. No se sondeó el DVR en esta etapa.

Hash normalizado de la tabla: f62e373cc3463af9b8c7b75b4ba8b0987b382f1e5f15bcffbe4379d3625881f4. La referencia administrativa se actualizó a ETAPA_6.5.22_ARRANQUE_TEMPORAL_TRANSPORTE_BLOQUEADO en las dos políticas exclusivas, sin extender su fecha ni ampliar destinos.

La persistencia se configuró mediante el enlace propio de systemd. Se probó la recreación efectiva por esa unidad, sin reiniciar Ubuntu para ensayarla. No se modificó /etc/nftables.conf ni se incluyó la tabla en reglas generales. Backend y timer no fueron habilitados.

La aprobación vence el 06/11/2026 a las 09:37:15 Paraguay. Si vence, las guardias y la unidad de red rechazarán una política caducada: la habilitación de la unidad no equivale a una autorización indefinida. Revisar y renovar la aprobación administrativa antes del vencimiento; no retirar validaciones ni actualizar hashes para forzar un arranque.

## Recursos efectivos con el kernel actual

| Ámbito | CPU máxima | MemoryHigh / MemoryMax | Procesos | Swap |
| --- | --- | --- | --- | --- |
| Slice piloto | 50% de un CPU lógico | 512 / 768 MiB | 192 | 0 |
| Backend | 25% de un CPU lógico | 256 / 512 MiB | 128 | 0 |
| Journal propio | 5% de un CPU lógico | 32 / 64 MiB | 16 | 0 |

Se leyeron cpu.max, memory.high, memory.max, memory.swap.max y pids.max de los cgroups efectivos bajo /laplatamonitor.slice/laplatamonitor-pilot.slice. El guardián también verificó sus propios límites antes del arranque.

La slice impone en el dispositivo físico 8:0 lectura 20.000.000 B/s, escritura 10.000.000 B/s y 500/250 IOPS. El io.max de los hijos está vacío porque heredan el límite del padre; no se presenta como ausencia de protección.

La prueba directa independiente mostró escritura de 4 MiB en 4,047 s y lectura de 4 MiB en 4,008 s, con io.max de 1.048.576 B/s por dirección, CPU 10%, RAM 64 MiB, swap 0 y 16 procesos. Archivo y unidad transitoria retirados. Los límites explícitos de PostgreSQL coincidieron antes y después; no se hicieron cargas sobre sus bases operativas. Los directorios y la base compartida no tienen cuotas duras: continúan los umbrales de crecimiento y la guardia ya documentados.

## HTTPS, PostgreSQL y aplicación

Antes del arranque se verificaron cadena, SAN de 127.0.0.1 y monitor-pilot-backend.internal, vigencia y permisos del certificado. Durante la ejecución, salud devolvió ready=true, scheduler_status=disabled y tlsVerified=true. Solo hubo una escucha en 127.0.0.1:9443. Las pruebas negativas rechazaron una CA no confiable y un nombre incorrecto, manteniendo rejectUnauthorized=true.

La interfaz existente se ejecutó en Edge real mediante un túnel SSH loopback y un adaptador de prueba Node HTTPS que validó CA/SAN. Abrió sin login obligatorio, consultó sucursales y el DVR persistido, mostró el panel administrativo con un DVR y monitoreo apagado y pasó error/reconexión. Las operaciones y datos administrativos conservaron autorización; el panel sin token no entrega métricas restringidas. No se cambió el sistema de autenticación, no se instaló una CA en Windows y no se afirma haber probado la ventana nativa Tauri ni su almacén de confianza definitivo.

La revisión automática rechazó inicialmente transferir el sobre del token administrativo por no existir permiso explícito para ese traslado. Se continuó con seis pruebas públicas y ocho verificaciones autenticadas dentro de Ubuntu. Después el usuario autorizó expresamente el cliente efímero cifrado; se transfirió únicamente el sobre a una carpeta temporal con ACL privada y se completaron siete verificaciones administrativas en Edge. El token en claro solo se utilizó en memoria y nunca se guardó en el repositorio/informe. El sobre, su clave efímera y la carpeta temporal fueron retirados; la entrega cifrada de Ubuntu también se eliminó.

Los diagnósticos, las grabaciones y la detección reales devolvieron 503 por transporte bloqueado. Las 30 pruebas de diagnóstico/inventario/grabaciones fueron simuladas en un clúster independiente con PrivateNetwork, sin TCP PostgreSQL y valores ficticios, retirado al terminar. No se guardaron resultados ficticios en la base del piloto.

## Pruebas y estado SQL

| Grupo ejecutado en esta etapa | Aprobadas | Fallas / omisiones |
| --- | --- | --- |
| Backend con PostgreSQL temporal local | 384 | 0 / 0 |
| Escritorio y Edge con simulaciones locales | 136 | 0 / 0 |
| Regresiones de red, cgroups y guardia generada | 9 | 0 / 0 |
| Integración nativa Ubuntu Node 24/PostgreSQL 16 | 30 | 0 / 0 |
| API autenticada y TLS dentro de Ubuntu | 8 | 0 |
| Edge público contra Ubuntu | 6 | 0 |
| Edge administrativo contra Ubuntu | 7 | 0 |

No sumar estos grupos como dispositivos monitoreados. Se verificó el circuito de software y sus controles; no la salud de cámaras/HDD reales.

Estado SQL final idéntico al inicial: un DVR registrado; global=false; cero sucursales/dispositivos habilitados, checks, credenciales DVR, autorizaciones ISAPI y leases. No se modificó el inventario ni su historial.

## Estado final y evidencia

| Unidad o recurso | Estado al cierre |
| --- | --- |
| la-plata-it-monitor-pilot.service | inactive / disabled |
| la-plata-it-monitor-pilot-guard.timer | inactive / disabled |
| Guardia, backup y bloqueo propios | inactive / static |
| la-plata-it-monitor-pilot-network.service | active / exited / enabled |
| Journal del namespace y slice propios | active / static, dependencias de la unidad de red |
| Puerto 9443 | Sin listener |
| Procesos del UID técnico | Ninguno |
| Tabla nftables propia | Presente, transporte DVR bloqueado |
| PostgreSQL, Nginx, SSH y Soporte IT | Estados, configuraciones y permisos anteriores conservados |

El journal confirma cierre ordenado sin service_stop_timeout. Solo se detectó como cambio de configuración systemd el enlace propio de persistencia de red. No se modificaron rutas, roles/ACL anteriores ni reglas ajenas. No se ejecutó reboot, enable del backend, push, activación del motor ni consultas reales al DVR.

Evidencia raíz: /opt/la-plata-it-monitor-pilot/validation-6522. Metadatos recuperados en evidence/server/, archivo evidence/server-evidence.zip: SHA-256 24e231ed45ebd267fb5c63b7f8cade9a446a5fe4c3b8f44bec2cf2c795ad7b2f, diez entradas verificadas por lista permitida. Hay evidencia local adicional de ambas pruebas Edge y del log de la suite completa. No se exportaron claves AES, claves de recuperación ni credenciales DVR.

## Archivos y correcciones

Creada deployment/linux/production-6522 con PLAN.md, scripts de ejecución por fases, simulación, comprobaciones API/Edge, recuperación, informe y evidencia. Son artefactos de una ejecución única: no reejecutarlos para arrancar otra vez ni para reproducir cambios sobre un estado diferente.

Modificados localmente backend/scripts/build-linux.cjs y backend/test/linux-deployment.test.js para excluir también la evidencia operativa 6522 de paquetes futuros, manteniendo su prueba de exclusión; README.md actualizado. Sin modificaciones al backend de aplicación, frontend, migraciones, paquetes aprobados o dependencias. En Ubuntu se cambió exclusivamente el enlace de red, la referencia de aprobación propia y la tabla nftables del piloto, además de artefactos propios de auditoría. No hicieron falta migraciones nuevas ni cambios para conseguir el arranque.

## Recuperación y próximos pasos

Ver RECUPERACION.md. Antes de otro arranque, comprobar política/certificados vigentes, red exclusiva, guardia y datos del piloto. No habilitar arranque permanente del backend ni monitoreo por haber pasado este ensayo.

Quedan pendientes: custodia externa aprobada de claves, confianza/acceso HTTPS del cliente definitivo y un transporte cifrado aprobado con credenciales de lectura para el DVR 65. No enviar credenciales por HTTP. No ampliar destinos ni activar sucursales mientras esos requisitos no estén satisfechos.

El criterio técnico de funcionamiento con PostgreSQL e interfaz quedó demostrado. La salud real del DVR y la preparación para monitoreo permanente siguen fuera de esta validación.

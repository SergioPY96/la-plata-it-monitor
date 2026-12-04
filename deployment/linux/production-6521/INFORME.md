# Etapa 6.5.21 — validación integral y estado tras la interrupción

Fecha: 04/11/2026, horario de Paraguay (America/Asuncion). Servidor: 10.0.111.140. Base exclusiva: laplata_monitor_pilot.

## Resultado y alcance

Se ejecutaron las operaciones autorizadas en Ubuntu, incluido un arranque temporal satisfactorio, restauración real aislada, validación de recursos y pruebas funcionales desde Edge. Al terminar la prueba se detuvieron las ocho unidades propias comprobadas; backend y timer quedaron inactive/disabled. Monitoreo automático desactivado, sin solicitudes ISAPI reales.

Después del corte hubo dos intentos SSH con timeout mientras el servidor estaba apagado. Tras su encendido se restableció SSH con la identidad fijada y se completó la comprobación posterior al reinicio el 04/11/2026 a las 13:12:44 Paraguay. Las evidencias anteriores y posteriores se descargaron y verificaron por SHA-256. El piloto conserva el estado detenido/deshabilitado y la base íntegra. No se repitió el aprovisionamiento ni se inició ningún servicio durante esta comprobación. La tabla siguiente describe las pruebas funcionales anteriores al corte; el estado actual se detalla al final.

## Resultados

| Verificación | Resultado anterior al corte |
| --- | --- |
| PostgreSQL | Diez migraciones y checksums de 6.5.18-r3 cotejados; roles y permisos exclusivos conservados |
| Restauración | Respaldo inicial descifrado por flujo y restaurado en otro clúster: 19 tablas, diez migraciones y todos los conteos coincidentes |
| Aislamiento del ensayo | Clúster temporal sin TCP, socket propio 0700, PrivateNetwork, recursos acotados; identidad distinta al PostgreSQL operativo |
| Limpieza | Ambos clústeres temporales detenidos y directorios propios eliminados |
| Certificados | Cadena y SAN de 127.0.0.1 verificados; CA no confiable y nombre incorrecto rechazados en pruebas negativas |
| Backend | Salud ready=true, tlsVerified=true y scheduler_status=disabled durante el arranque temporal |
| Escucha | Una única escucha del piloto, en 127.0.0.1:9443; ninguna después del cierre |
| nftables | Solo tabla inet laplata_monitor_pilot; tráfico del UID técnico restringido y sondas de denegación aprobadas |
| Recursos | Límites efectivos leídos en cgroups de slice, backend y journal; I/O de PostgreSQL sin cambios |
| Aplicación | Ocho comprobaciones en Edge contra Ubuntu: conexión, registro, edición, consulta, duplicados, restricciones, panel y reconexión |
| Simulación nativa | 30 pruebas aprobadas, sin omisiones, con Node 24/PostgreSQL 16, respuestas ISAPI simuladas y red privada |
| Respaldo nuevo | Unidad propia generó otra copia cifrada de 76.371 bytes; copia inicial conservada |
| Fallo y recuperación | Aprobación vencida provocó parada del backend/timer; política restaurada y salud recuperada |
| DVR 65 real | TCP 80 disponible en 4,39 ms; TCP 443 rechazado en 4,56 ms; sin autenticación ni solicitudes ISAPI |

## Cambios reales en Ubuntu

1. Se creó únicamente almacenamiento temporal propio para restauración y simulaciones, retirado después. No se crearon bases de prueba en el clúster PostgreSQL existente ni se ejecutaron migraciones nuevas sobre él.
2. Se aplicó la tabla nftables exclusiva del piloto, sin flush ruleset, cambios de rutas ni reglas ajenas. La política permite al UID 999 únicamente PostgreSQL por loopback y respuestas del HTTPS piloto; transporte DVR bloqueado. El hash normalizado aprobado fue f62e373cc3463af9b8c7b75b4ba8b0987b382f1e5f15bcffbe4379d3625881f4.
3. Se actualizó la referencia de aprobación exclusiva a ETAPA_6.5.21_ARRANQUE_TEMPORAL_TRANSPORTE_BLOQUEADO, sin ampliar destinos ni extender silenciosamente su vencimiento.
4. Se corrigieron dos archivos de herramientas de red desplegadas para emitir rechazo TCP explícito y el validador de rutas cgroup. Se guardaron versiones anteriores y actualizaron manifiesto/toolingHash; no se modificó el ZIP 6.5.18-r3 ni su staging.
5. Se iniciaron temporalmente solo las dependencias propias y el backend piloto; no se ejecutó enable. Se probó el backup mediante su unidad real, conservando InaccessiblePaths y comprobando previamente que perfil y comandos apuntaban exclusivamente a laplata_monitor_pilot/lp_monitor_pilot_backup.
6. Desde la interfaz se registró el dispositivo ID 1, DVR Sucursal 65 - piloto manual, IP 172.168.165.8 y modelo declarado DS-7104HGHI-M1/T. Estos son datos de inventario proporcionados previamente, no una detección real. Capacidad declarada: cuatro canales; no se inventaron asociaciones ni observaciones de cámaras.
7. El estado SQL final fue: un dispositivo, cero dispositivos/sucursales habilitados, global=false, cero checks, cero credenciales DVR, cero autorizaciones ISAPI y cero leases. Los diagnósticos simulados no se guardaron en la base piloto real.
8. Se detuvieron backend, timer, guardia, backup, red, bloqueo, journal del namespace y slice propios. No se reiniciaron ni modificaron los servicios PostgreSQL, Nginx, SSH o Soporte IT. Los hashes de configuración, ACL y estados de esos servicios coincidieron con el inventario previo.

## Problemas encontrados y correcciones

### Denegación TCP IPv6

La primera sonda IPv6 quedó bloqueada pero terminó por timeout, superando el umbral de 900 ms. La tabla se retiró y no se arrancó el backend. La revisión automática rechazó retirar ese umbral; esa modificación no se ejecutó. Se resolvió con una regla de rechazo TCP explícito antes del rechazo general, manteniendo las dos únicas excepciones autorizadas y la denegación de otros protocolos. La sonda IPv6 pasó en 0,02 ms y las IPv4 no autorizadas en 0,01 ms. PostgreSQL respondió en 0,07 ms. No se debilitó la condición de la prueba.

### Jerarquía de systemd

El guion de laplatamonitor-pilot.slice representa una jerarquía: su ruta real es /laplatamonitor.slice/laplatamonitor-pilot.slice. El guardián esperaba una ruta plana y bloqueó correctamente el primer intento. Se corrigieron solo las rutas esperadas, manteniendo los mismos límites y comprobaciones. El generador local incorpora la corrección y una prueba rechaza tanto la ruta plana como límites ilimitados.

### Espera de salud

Type=exec confirma la ejecución del proceso, no la disponibilidad inmediata de la API. La primera comprobación de recuperación ocurrió demasiado pronto; el procedimiento detuvo el piloto. Se corrigió la prueba para esperar salud con un plazo acotado, sin aceptar errores ni omitir TLS. La segunda prueba confirmó parada por caducidad y recuperación satisfactoria.

### Generación de paquetes

La prueba general detectó que el builder histórico incluía documentación/evidencias de ejecuciones operativas y rechazaba el nombre REVERSIÓN.md. Se excluyeron las carpetas de ejecución 6519, 6520 y 6521 del paquete genérico, con una comprobación explícita. También se trasladó al generador piloto la corrección del guardia de respaldo validada en 6.5.20, para que un paquete futuro conserve el aislamiento de private. Los paquetes ya aprobados permanecen intactos; no se generó un reemplazo de ellos en esta etapa.

## HTTPS y prueba de aplicación

La interfaz HTML/CSS/JS existente se ejecutó en Edge real. Un adaptador de pruebas reenvió sus solicitudes mediante Node HTTPS, validando CA y certificado, sobre un túnel SSH loopback. No se desactivó TLS ni se instaló una CA en el almacén Windows. Esto acredita interfaz → HTTPS Ubuntu → PostgreSQL para inventario y panel, pero no equivale a una prueba de la ventana nativa Tauri ni de su almacén de confianza definitivo.

El token administrativo se utilizó solo en memoria; se transportó en un sobre cifrado para el cliente temporal y no se guardó en el repositorio ni en la configuración del frontend. El sobre de entrega de Ubuntu fue retirado antes del corte; el cliente temporal local y su clave de prueba también fueron eliminados. No se cambió el sistema de autenticación. La apertura sin login obligatorio se conservó y las escrituras siguieron requiriendo autorización administrativa.

La evidencia local live-ui.json registra ocho comprobaciones satisfactorias a las 11:11:34 Paraguay y una captura del panel sin secretos. Las solicitudes de diagnóstico, grabaciones y detección devolvieron 503 porque la política seguía bloqueada. Se probaron duplicados y escritura sin token, con rechazo 409 y 401.

## Recursos efectivos

Slice: CPU 50%, MemoryHigh 512 MiB, MemoryMax 768 MiB, swap 0 y TasksMax 192. Backend: CPU 25%, MemoryHigh 256 MiB, MemoryMax 512 MiB, swap 0 y TasksMax 128. Journal propio: CPU 5%, MemoryHigh 32 MiB, MemoryMax 64 MiB y TasksMax 16. El cierre verificó estos valores leyendo cgroup v2, no solo propiedades de systemd.

I/O de la slice en 8:0: lectura 20.000.000 B/s, escritura 10.000.000 B/s, 500/250 IOPS. Los límites explícitos io.max de PostgreSQL coincidieron con los observados en 6.5.20. Los directorios y la base no tienen cuotas duras; siguen vigentes los umbrales y la guardia de crecimiento.

## Recuperación y custodia

Se restauró realmente initial-6520.dump.cms, SHA-256 4879fdeebc3eb3b534ac89d523adb84d016313b019c186870c872cacdc3eac69. El clúster temporal tenía system_identifier diferente, sin escucha TCP ni acceso a DVR; se verificaron las 19 tablas, conteos, ledger y bloqueo de activación. No se escribió dump en claro ni se tocaron bases anteriores. Los recursos temporales fueron retirados.

El backup posterior al registro se creó por la unidad exclusiva. Su SHA-256 y catálogo de 148 entradas se comprobaron nuevamente después del reinicio, al igual que los de la copia inicial. La segunda copia es /var/backups/la-plata-it-monitor-pilot/20261104T141434812Z-173b22f2.dump.cms, SHA-256 22a573ecab389a2331392a1f933711d5a187cbb161b898ddf9d531ee002077d5. Sus metadatos ya están recuperados localmente. No se afirma haber restaurado esa segunda copia. La custodia externa de las claves AES y de recuperación no está acreditada: falta una ubicación/custodio aprobado, no se exportaron esos secretos al repositorio.

## Pruebas automatizadas

- Suite general con PostgreSQL temporal independiente y Edge: 384 backend y 136 escritorio aprobadas, cero fallas y cero omisiones en la ejecución final revisada del proyecto local.
- Regresiones adicionales del guardia, renderer y cgroups: 15 aprobadas localmente, incluidas seis de 6.5.20 y las comprobaciones del generador corregido.
- Ubuntu Node 24/PostgreSQL 16: 30 pruebas nativas aprobadas de inventario, diagnóstico y grabaciones; tres archivos de integración, respuestas simuladas y PrivateNetwork.
- Edge contra el backend real de Ubuntu: ocho comprobaciones aprobadas, sin diagnóstico real.
- TLS negativo: UNABLE_TO_VERIFY_LEAF_SIGNATURE y ERR_TLS_CERT_ALTNAME_INVALID, registrados en evidencia local.

No mezclar estos grupos con una afirmación de monitoreo real. Las simulaciones no contactaron los DVR ni habilitaron el motor.

## Evidencias recuperadas y estado posterior al reinicio

En Ubuntu: /opt/la-plata-it-monitor-pilot/validation-6521, con PLAN, STATE, eventos, FINAL.json, POST-RESTART.json, recuperación, TAP nativo y journal propio. Se escribieron únicamente metadatos propios de auditoría y un ZIP adicional durante la comprobación posterior al reinicio; no hubo modificaciones de servicios, SQL, secretos ni firewall.

Los dos ZIP de metadatos se transfirieron por SCP con identidad SSH fijada y se extrajeron solo después de verificar SHA-256 y una lista de nombres permitidos:

- evidence/server-evidence.zip: 09697630b56fd36825d8bc12b133b5094a36f2ee85d042663380ebfd50c2ec49, 11 archivos; extraídos en evidence/server/.
- evidence/post-restart.zip: 509050073c934ef19c89906e8a025f14226c318c15d0126d8a841a571bfa9807, dos archivos; extraídos en evidence/post-restart/.

Estado verificado a las 13:12:44 Paraguay:

| Componente | Estado posterior al reinicio |
| --- | --- |
| Unidades piloto | Ocho inactivas; backend y guard.timer disabled |
| Red del proceso | Sin listener 9443 y sin procesos del UID 999 |
| Base piloto | Global=false; un DVR de inventario; cero sucursales/dispositivos habilitados, checks, credenciales, targets y leases |
| Integridad | Diez checksums de migración y 907 archivos desplegados coincidentes; toolingHash verificado |
| Cuenta y secretos | Cuenta bloqueada/nologin y permisos de archivos protegidos; no se copiaron secretos |
| Certificados y Node | Verificación del certificado y SHA de Node aprobadas |
| Respaldos | Dos copias cifradas con SHA y catálogo de 148 entradas verificados |
| Sistemas anteriores | Roles/ACL, configuraciones, rutas y estados de PostgreSQL/Nginx/SSH/Soporte IT coincidentes |
| Clústeres temporales | Ausentes; no se reiniciaron después del corte |
| nftables piloto | Tabla runtime ausente tras el reinicio; no se reaplicó |
| Kernel | 7.0.0-42-generic; las pruebas funcionales anteriores usaron 7.0.0-28-generic |

Los controladores cgroup v2 cpu/memory/pids/io y /dev/block/8:0 están disponibles. Los límites efectivos de la instancia no se volvieron a ejecutar bajo el nuevo kernel porque todas sus unidades permanecieron detenidas. No se extrapola una medición efectiva anterior a una instancia que no está ejecutándose.

La tabla temporal no se había instalado como regla global de arranque. Su ausencia no activa ni habilita el piloto; el próximo arranque controlado debe revisar la aprobación/hash y validar únicamente su tabla exclusiva antes de autorizar consultas. No interpretar este informe como autorización para arrancar sin firewall. Se cerró la sesión SSH y se invalidó la autorización sudo temporal.

Ver REVERSIÓN.md para continuidad y reversión. No reejecutar los scripts de una sola ejecución.

## Bloqueos y siguiente fase

1. Comprobación posterior al corte y descarga de evidencias: completadas.
2. Antes de otro arranque temporal, revalidar la tabla exclusiva nftables y los límites efectivos bajo el kernel actual. No habilitar arranque permanente por completar esta auditoría.
3. Transporte seguro al DVR 65 aún no aprobado: TCP 80 responde y 443 rechaza. No se dispone de credenciales de lectura autorizadas ni de una CA/canal cifrado validado. No enviar credenciales por HTTP.
4. Certificado local válido hasta 04/12/2026 09:37 Paraguay; aprobación del piloto hasta 06/11/2026 09:37 Paraguay. Revisar caducidad real antes de arrancar.
5. Acreditar custodia externa y preparar confianza HTTPS/acceso del cliente definitivo. Nginx no fue modificado; el acceso utilizado fue un túnel de prueba cerrado al terminar.
6. Autorizar por separado la próxima ejecución temporal. No hay arranque permanente ni monitoreo automático autorizado.

El piloto técnico fue validado con simulaciones y gestión real de inventario; la comprobación posterior al corte quedó completada. Permanecen pendientes el transporte seguro y las credenciales autorizadas para el diagnóstico real del DVR.

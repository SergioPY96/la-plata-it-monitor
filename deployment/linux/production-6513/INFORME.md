# Etapa 6.5.13 — diagnóstico directo Ubuntu por SSH

Fecha: 3 de noviembre de 2026. Evidencia principal 15:28:50 y suplemento 15:32:15, horario America/Asuncion (18:28:50/18:32:15 UTC). Servidor10.0.111.140; usuario de sesión lpsupp.

**Conexión directa lograda. NO se declara aptitud final para producción ni se autoriza instalación.** Hay capacidad y compatibilidad básica verificadas; faltan controles efectivos de I/O, red, SQL, TLS, guardia/recuperación y custodia. No se requiere otra VM/disco: las validaciones futuras se diseñan para el mismo Ubuntu y necesitan autorización separada.

## 1. Acceso y alcance real

OpenSSH del entorno de trabajo alcanzó el servidor y verificó su huella ED25519 previamente aprobada: SHA256:gMI6Vkuk+oNwckZivmmUTmjWLSjb1ate9pLcos/Py0A. El primer intento BatchMode sin contraseña falló255 por falta de una autenticación pública utilizable. Después de la autorización y credenciales aportadas por el usuario, la autenticación interactiva en la terminal de la herramienta funcionó; uname devolvió Linux x86_64, exit0.

No se inició sesión como root ni se abrió sudo -i. Las contraseñas se introdujeron en los prompts SSH/sudo, nunca en scripts, archivos del proyecto, parámetros de proceso o informe. Se empleó sudo solamente para lecturas: nft --version/list ruleset, ufw status, cat de nombres de tablas legacy y psql como usuario postgres para catálogos/configuración. No hubo cambios de políticas, claves, contraseñas o configuración SSH.

Los scripts propios se transmitieron en memoria por stdin y ejecutaron como lpsupp con entorno limpio, comprobando usuario/IP de destino. No se copió el proyecto ni se ejecutó código de negocio del paquete. La autenticación y consultas pueden producir los registros normales SSH/sudo/PG y consumo transitorio; diagnóstico no significa ausencia de esos efectos de observación.

## 2. Resultados verificados

| Requisito | Observación directa | Evaluación |
|---|---|---|
| OS / arquitectura | Ubuntu24.04.4LTS x64 | Cumple plataforma prevista |
| Node/npm | v24.18.1 /11.16.0 | Disponibles; aún falta ejecución funcional completa del backend |
| Binario | /usr/bin/node, archivo root:root0755, sin symlink | Compatible con ruta y propietario esperados; hash observado, no aprobado automáticamente |
| CPU | 2 lógicas, load 0,07/0,10/0,09 | Margen instantáneo; no prueba de carga |
| Memoria | Total3,820GiB, disponible3,206GiB | Permite preparar perfil; no certifica picos PG/app |
| Disco | Raíz76,47GiB, libres64,169GiB;4.919.133inodos libres | Presupuesto56GiB deja8,169GiB adicionales; sin reservas o cuotas creadas |
| Filesystem | ext4 /dev/mapper/ubuntu--vg-ubuntu--lv, dm-0 252:0 | LVM existente confirmado, sin cambios |
| Dispositivo físico | sda8:0,80GiB; raíz sobre sda3/LVM | Dos capas de I/O por cotejar |
| systemd | 255.4-1ubuntu8.18, jerarquíaunified, -BPF_FRAMEWORK | Perfil nft necesario; no depender de BPF para IP/bind |
| cgroupv2 | cpu/io/memory/pids disponibles | Capacidad de control presente, no prueba de enforcement |
| Delegación actual | cgroup.subtree_control raíz: cpu memory pids, sin io | No se habilitó io durante el diagnóstico |
| Contabilidad I/O | io.stat raíz tiene filas252:0 y8:0 | Hay contabilidad en ambas capas; no demuestra límites efectivos |
| PostgreSQL | Servidor16.15, active/running, loopback5432, pg_isready0 | Servicio local disponible; no se leyó negocio |
| PG/configuración | shared_buffers128MB,max_connections100,max_wal_size1GB,archive_modeoff | Parámetros observados, no modificados |
| WAL/slots | 32MiB en pg_wal,0slots | Bajo consumo actual, no límite futuro |
| DB/roles monitor | laplata_monitor_prod ausente;0colisiones de los5roles previstos | Nombres libres en ese momento; reconfirmar antes de crear |
| Soporte | lp-soporte-backend inactive/dead/disabled | Conservado sin intervención |
| Nginx | active/running;sin entradas sites-enabled | No se modificó/reinició |
| Puertos |22wildcard;5432loopback;80/443/3000/8443sin listeners |8443 disponible en el instante; no reservado |
| nftables | v1.0.9;ruleset sin tablas/chains/reglas | Ninguna regla aplicada en esta auditoría |
| UFW / legacy | UFW inactive;/proc/net/ip_tables_names vacío | No se observaron tablaslegacy cargadas; sin sondas de paquetes |
| Autenticación PG |0errores pg_hba_file_rules;métodospeer/SCRAM;4bases con CONNECT PUBLIC | Requiere aislamiento de los nuevos logins antes de uso real |
| Unidades paquete | systemd-analyze --generators=no --man=no verify: exit0 | Sintaxis/dependencias analizadas sin arrancar; no certifica helpers JS ni recursos |
| Monitor | Unidadesinactive, sin unit-file-state instalado;cuenta laplata-monitor ausente | No hay backend del monitor instalado/ejecutado por esta tarea |

PGconsume unos67,84MiB contabilizados y Nginx3,25MiB en esta instantánea; no son máximos ni capacidad garantizada. Los buffers/checkpoints/autovacuum/WAL compartidos quedan fuera de la slice de Node. max_wal_size no es cuota dura. Ninguna medición justifica habilitar65dispositivos sin proyección y límites validados.

## 3. Paquete, rutas y revisión estática

Paquete remoto /home/lpsupp/la-plata-linux-6512: **902archivos**, manifiesto y archivos íntegros, ZIP presente y hash aprobado correcto. ID20261102T205823Z-ab448a26. SHA ZIP51f9884258e0cd566e238af63bcbaa4939f3c0cf2622c1f9417508dea5d8b889. Manifest SHA2d1c3e0f16d1245eb732362d1b4b6fdfb2978bc23c90db53d8449904843890f2; esquema original8448646b8b53d0dd947d2ce446b8ec3ea8d14dd5afff02e1126221f6e26b6695.

installationApproved=false/monitoringEnabled=false/nativeValidation=pending siguen en el manifiesto. Son flags del artefacto, no una fila de control escrita en PostgreSQL; la base del monitor aún no existe.

**Bloqueo de staging:** la carpeta de home tiene UID/GID1001 y modo0775. Aunque los hashes son correctos ahora, lpsupp/su grupo pueden cambiarla. No ejecutar sudo node ...manage.cjs desde ahí. Antes de instalar, un administrador debe hacer copia nueva/verificación en staging root-owned, sin enlaces/escritura ajena, revalidando hashes en ventana autorizada. No se cambia el home ni se chowna el proyecto anterior en este diagnóstico.

/var/lib/la-plata-it-monitor existe root:root0700. El suplemento no pudo confirmar el hijo staging6510 por falta de travesía como lpsupp; la ausencia aparente inicial NO prueba que no exista. Se conserva y no se explora con propósito de limpiar. /opt y /etc del monitor no se observaron presentes; no se crearon. No asumir que los helpers bajo /opt existen porque systemd-analyze aprobó su ejecutable /usr/bin/node: sus argumentos son rutas JS futuras.

Revisión estática nativa Nginx leyó únicamente configuración, nunca claves/certificados: /etc/nginx/nginx.conf y mime.types; sin server_name/listen observados ni includes pendientes en ese recorrido. No se ejecutó nginx -t/-T para evitar apertura/creación de logs o cambios. El nuevo vhost y TLS todavía no están preparados en el host.

network.cjs coincide con el hash aprobado y define UID obligatorio, PGloopback5432, respuestasHTTPSloopback8443 y rechazo del resto del UID. Su plantilla no se ejecutó ni se cargó, no se hicieron nft --check/sondas. El hash y la sintaxis no prueban comportamiento del kernel. Se necesitará revisar también la interacción con cualquier regla creada después de esta foto.

## 4. Comandos ejecutados — clases permitidas

- SSH con comprobación estricta de host; uname -sm.
- Node/npm/systemctl/nft/psql con --version; /etc/os-release, /proc/meminfo, statfs y loadavg.
- findmnt/lsblk en JSON; lectura de cgroup.controllers/subtree_control/io.stat; systemctl show de estados y contadores; ss -ltnp.
- nft -j -nn list ruleset, ufw status y lectura de /proc/net/ip_tables_names: sin aplicar/borrar reglas.
- psql -X --no-password con BEGIN READ ONLY y statement_timeout3s: SELECT de versión/configuración, pg_ls_waldir agregado, slots, existencia de nombres y pg_hba/ACLdecatálogos. No se seleccionaron tablas de aplicaciones ni se conectó a lp_soporte/restauración.
- Hashes y metadatos de archivos; recorrido acotado de paquete; lectura estática de configuración/unidades; systemd-analyze verify con generators/man desactivados.

No se ejecutaron install/update/rollback, migrate, guard/ensure-network, backend, scripts del paquete con efectos, nginxreload, systemctlstart/stop/enable, modprobe, echo+io, mkdir/remotos, carga, dd/fio ni ISAPI. No se alteró la instancia22 ni se comprobó contactando sus DVR; su continuidad funcional permanece fuera de esta auditoría.

## 5. Riesgos e incompatibilidades

1. **BPF ausente en build systemd:** las restricciones IP/bind de ese framework no deben usarse como barrera única. El perfil6512 ya propone nft; falta probarlo realmente con UID distinto, loopback y destinos simulados. No se identificó incompatibilidad de sintaxis en las unidades.
2. **io disponible pero no habilitado/enforced:** rootio.max ausente no es por sí mismo error (interfaz de raíz); system.slice/io.stat no estaba accesible/presente y no hay cgroup del monitor. Falta activar en un árbol nuevo mediante systemd y comprobar el dispositivo relevante; está prohibido hacerlo ahora.
3. **UID/staging:** cuenta dedicada ausente (normal antes de instalar), home escribible por grupo e instalación root no segura desde esa fuente mutable. Se requiere copia protegida nueva, sin sustituir staging6510.
4. **PUBLIC CONNECT:** cuatro bases permiten conexión mediante PUBLIC. Eso no demuestra permisos sobre tablas, pero nombrar roles exclusivos tampoco aísla su autenticación. DBA debe restringir únicamente los nuevos logins a DBmonitor mediante reglas dirigidas y autorizadas, sin tocar datos/ACLdeSoporte. No se hace modificación PGahora.
5. **Compartición de recursos:** mismo ext4/PG, sin cuota por base/directorio; WAL/temporales pueden crecer por otras actividades. Reserva12GiB y umbrales deben validarse con guardia; detener Node no detiene autovacuum/checkpoints u otros procesos.
6. **HTTPS/syslog/recuperación:** faltan FQDN, certificados/CA/SAN, renovación, permisos, entrega de erroresNginx al namespace, pruebas de cierre/fallo y restauración. No hay healthHTTP posible con servicio detenido.
7. **Estado puntual:** puertos libres, reglasvacías y memoria actual pueden cambiar. Repetir preflight de lectura en la ventana de instalación; no supone capacidad para65DVR o períodos fijos de historia.

## 6. Protocolo de validación nativa I/O — plan, NO EJECUTADO

Se hará en el mismo Ubuntu, sin otraVM/disco y sin probar sobre PG/WAL/respaldos/Soporte. Requiere una autorización que enumere estas operaciones concretas:

1. Crear un directorio temporal NUEVO del monitor y una unidad transitoria propia, sin tocar unidades existentes. Capturar tamaño/inodos libres y baseline de io.stat/controladores/dispositivos. No escribir cgroup.subtree_control a mano ni cambiar configuración global.
2. Mediante PID1 habilitar io únicamente donde haga falta para el árbol nuevo; aplicar CPU5%, memoria64MiB,32tareas y RuntimeMax30s a la prueba. Activación de controlador/límites es cambio y no pertenece a esta auditoría.
3. Proponer límite bajo, por ejemplo1.000.000bytes/s, para la capa252:0 y ejecutar solo una escritura directa de8MiB en el archivo temporal exclusivo, con deadline30s. Ningún drop_caches, fioilimitado, llenado de disco o lectura/escritura de datos existentes.
4. Mientras corre, capturar io.max y deltas io.stat del cgroup/252:0/8:0, bytes dearchivo y duración con relojmonótono. Un io.max correcto sin contabilidad/efecto no acredita enforcement. Considerar buffers, alineamiento y redondeo; si no hay efecto, no declarar éxito.
5. Si dm-0 no permite demostrar el límite, revisar el apilamiento y proponer una SEGUNDA prueba separada sobre8:0, conservando el alcance al cgroupnuevo. No cambiar discos, LVM, scheduler ni límites de PG/SSH/Nginx para conseguir el resultado.
6. Registrar comandos, unidad, dispositivo, controles efectivos, métricas, efecto sobre recursos y criterio de aceptación. Parar/retirar exclusivamente la unidad de prueba y limpiar su archivo solo con autorización y ruta verificada. No limpiar otros temporales o respaldos.

No se entrega un comando de ejecución que asuma cuál capa ya funciona; debe aprobarse el dispositivo y la ventana con la evidencia obtenida. Las pruebas de CPU/RAM/PIDs/swap se basarán en lecturas/configuración y tareas mínimas, nunca OOM/desborde de procesos en el host compartido.

## 7. Plan por fases y autorizaciones necesarias

| Fase futura | Acción autorizable, separada de diagnóstico | Condición / aceptación |
|---|---|---|
| Staging | Copia nueva root-owned6512 y cotejo SHA/manifest | Nada ejecutado como root desde home0775; conservar6510 |
| Archivos | Usuario sinlogin, directorios protegidos, release/tools, unidades/journal; daemon-reload | Sin start/enable/nft/SQL; inactive/disabled y permisos comprobados |
| SQL | Crear exclusivamente DB/roles monitor, contraseñas protegidas, migraciones originales y políticas01–04 | Nombres libres reconfirmados, globalfalse/inventariovacío y smoke mínimo |
| Autenticación SQL | Reglas dirigidas solo a logins nuevos, aprobadas por DBA | Aceptan DBmonitor; rechazan otrasDBsinleernegocio; no cambiarSoporte |
| Recursos/red | Pruebas transitorias acotadas, tabla nft propia/UID, aprobaciónhash/IOdevice | Enforced demostrado; no dependerBPFniaperturasamplias |
| HTTPS | FQDN/certs/CAbackend/SNI; vhostnuevo/syslogpropio | Prueba de configuración/entrega y reloadposterior autorizado, sin alterar sitios viejos |
| Primerstart | Arranque explícito del backend y dependencias propias | Guardia/attestation/emptycheck correctos; HTTPShealthconCA/token, schedulerdisabled/paused |
| Recuperación | BackupCMS/custodiaAES/TLS/roles y restauración en clúster temporal propio del mismo host | Recursos/disco/puerto definidos, sin backend/DVRniPGoperativo; restauración aceptada |
| Operación | Autostart/monitoreo/corte desde instancia22 | Otra autorización; destinos/credenciales válidos y nunca dos programadores sobre mismos equipos |

La base/roles/migraciones, el guardián y respaldos no están instalados por haber verificado el ZIP. health.cjs futuro leerá token/CA de archivos protegidos; no exponerlos ni desactivarTLS. El plan6512 sigue siendo la referencia de instalación; esta etapa aporta evidencia y no cambia installationApproved/monitoringEnabled.

## 8. Reversión y conservación

Hoy no hay despliegue que revertir. Se cerraron las conexiones SSH después de las lecturas; no hay procesos de auditoría persistentes ni archivos de scripts creados por nosotros en Ubuntu. Los únicos cambios locales son evidencia, scripts de auditoría, pruebas y documentación del proyecto.

Para una futura instalación autorizada, registrar estados/UID/rutas/hashes antes del cambio. Ante fallo parcial, dejar exclusivamente monitor detenido y no limpiar a la fuerza; revertir solo sus enlaces/unidades/vhost/table propia según expediente. No habilitar Soporte automáticamente, no borrar DB/roles/AES/backups ni restaurar sobre datos intactos. Tabla nftseconserva mientras existan procesos delUID; su retirada requiere comprobar alcance y autorización. Rollback de código exige manifiestos válidos, mismoesquema/política y servicio parado; cambiosSQLnecesitan planDBAaparte. Nunca stopglobalPG/Nginx/SSH o flushruleset.

## 9. Evidencia y pruebas locales

- evidence-2026-11-03.json: lectura principal directa autenticada; terminal/ANSI retirados sin guardar contraseñas ni prompts.
- evidence-supplement-2026-11-03.json: metadatos adicionales y nota explícita de permiso sobre staging6510. No se declara ausente por un error de travesía.
- audit-readonly.cjs, audit-supplement.cjs: scripts propios acotados. Se corrigió localmente la clasificación de ausencia/EACCES del suplemento para usos posteriores; esa corrección no se aplicó al paquete6512.
- Tres pruebas nuevas de sanitización de sockets/nft y respuesta inválida: aprobadas; node --check de ambos scripts correcto. No se reejecuta suitefuncional porque no cambia backend/frontend ni despliegue6512. Las482anteriores son evidencia6512, no pruebas de arranque realizadas hoy.
- RUN-IN-EXISTING-SSH.txt queda como alternativa cuando no hay acceso directo; ya no hace falta ejecutarlo para esta auditoría. Si se usa, siempre como lpsupp, no root y solo sobre laIPesperada.

**Dictamen final:** plataforma y capacidad base confirmadas; paquete íntegro y parsernativo aprobado. El entorno está preparado para planificar las fases siguientes, pero NO está validado para producción mientras sigan pendientes I/O/red/aislamientoSQL/TLS/guardia/recuperación. Esta etapa no autoriza ninguna instalación o activación.
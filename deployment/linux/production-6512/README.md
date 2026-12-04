# 6.5.12 — servidor único, ext4 existente

Preparación local, sin instalar ni conectar al servidor. El backend, PostgreSQL, Nginx y todos los servicios se alojarán exclusivamente en 10.0.111.140. No se propone otra VM, disco, partición, montaje, bind mount ni cambio de fstab. Código, lp_soporte, su restauración y respaldos conservados permanecen fuera del alcance. El paquete 6.5.10 y su staging no se modifican.

## Qué cambió

Se sustituyen AssertPathIsMountPoint y la dependencia de un runtime Node duplicado por guardias de rutas, propietario/permisos, ext4/dispositivo, capacidad, crecimiento, binario Node24 aprobado y recursos efectivos. El runtime usa `/usr/bin/node` existente con hash aprobado, sin actualizar Node/npm del servidor. Cualquier sustitución del binario bloquea el siguiente arranque hasta revisar/aprobar el nuevo hash.

Las fuentes del backend/frontend y las migraciones existentes se conservan. Se reutilizan buildRelease/npm offline, lib/migrate/health, perfiles de backup y el gate SQL de commissioning. Los scripts nuevos están en tools/production-6512, preservando los imports de herramientas compartidas en tools/. No utilizar unidades ni instaladores 6.5.8/6.5.10 para el perfil nuevo.

## Rutas sin cuotas ficticias

- /opt/la-plata-it-monitor: root:root, dirs0755/archivos0644; releases inmutables, selector current root hacia un ID dentro de releases, tools y estado de despliegue0600. Runtime sin escritura.
- /etc/la-plata-it-monitor/private: root:laplata-monitor0750; configuración/TLS/AES0640. admin: root:root0700/0600. AES y tokens nuevos solo para inventario vacío; no copiar secretos del puesto o del monitor22.
- /var/lib/la-plata-it-monitor/logs: directorio root:root0750 reservado a registros propios. Nginx envía sus errores al syslog UNIX del namespace journal, no a un archivo sin límite. No modificar /var/log global ni sus permisos. Se reutiliza el padre protegido donde existe staging, sin chown recursivo.
- Journal namespace la-plata-it-monitor: directorio nativo /var/log/journal/MACHINEID.la-plata-it-monitor en el mismo ext4, sin bind. Configuración/retención solo de ese namespace, nunca journald global.
- /var/backups/la-plata-it-monitor: root:root0700, CMS/metadata0600, sin borrado automático. Ningún acceso al árbol de respaldos de Soporte.
- /run/la-plata-it-monitor: estado operativo root-owned, sin secretos; cada guardia produce estado/alertas categorizados.

Guardia rechaza enlaces inesperados, propietarios ajenos o permisos de escritura de terceros en rutas protegidas y sus padres. Solo admite current root-owned hacia releases/ID; el escaneo no sigue enlaces a otros árboles. Rechaza otro dispositivo o ext4 ausente. Escaneos limitados a 100.000 entradas/10s; no poder completar una medición bloquea, no equivale a cero bytes. UID/ACL/permisos y rendimiento reales siguen pendientes de validación Linux; Windows no los certifica.

## Recursos y almacenamiento

Presupuesto sin reducciones: código/runtime2GiB, objetos de base8, logs1, backups20, margen WAL8, temporales4, reservaSO12, staging1 = **56GiB**. Con65GB decimales libres hay60,536GiB y4,536GiB adicionales. Son previsiones, no espacio reservado ni cuotas de ext4. No se borra historia para cumplirlas. Las bases conservadas ya están incluidas en el uso existente; su crecimiento futuro consume margen.

CPU agregada50% de una CPU, MemoryHigh512MiB/MemoryMax768MiB, sin swap,192tareas. Backend25%,256/512MiB,128tareas; journal5%,32/64MiB,16; backup15%,128/192MiB,32; guardia5%,48/96MiB,16. El máximo agregado limita picos simultáneos aunque los máximos individuales sumen más. Revisar OOM/concurrencia nativamente antes de activar.

I/O de slice: 20.000.000/10.000.000 bytes/s y500/250IOPS. El dispositivo REAL del LVM se renderiza en un drop-in; no se adivina /dev/sda. limits.cjs exige cpu.max/memory.high/memory.max/swap/pids e io.max numéricos en cgroupsv2 y el dispositivo aprobado. La traducción LVM y el efecto real requieren prueba de rendimiento autorizada; que exista io.max no demuestra por sí solo todos los caminos de I/O. No se propone modificar LVM ni limitaciones del PostgreSQL compartido.

PostgreSQL tiene base laplata_monitor_prod/roles exclusivos y las políticas01–04 existentes: runtime5conexiones, work_mem4MiB, temp_file_limit64MiB/proceso, timeouts y sin DDL/DELETE/ledger; backup solo lectura. No son límites duros de RAM/CPU/WAL del clúster. No tocar pg_hba/postgresql.conf/roles/bases de Soporte sin autorización separada. pg_database_size mide solamente la base del monitor; WAL se mide como consumo compartido, sin abrir tablas de negocio ni borrar archivos PG.

### Umbrales y alertas

- Menos de20GiB libres: aviso. Menos de12GiB o10.000inodos libres: condición crítica.
- Cada área avisa al70% y bloquea al85% del presupuesto: app1,4/1,7GiB; logs0,7/0,85; backups14/17; base5,6/6,8; WALcompartido5,6/6,8. Umbrales críticos inferiores al presupuesto dejan margen de reacción.
- Antes del arranque y cada60s, guard.cjs comprueba rutas, nftables, Node aprobado, límites y espacio/tamaños. Guard.timer forma parte del backend y se inicia solo en un futuro start autorizado. Las alertas salen como JSON sin secretos al journal propio y status.json; no son correos, push ni incidencias DVR ficticias. No se modifica la UI existente para afirmar cuotas.
- OnFailure detiene solo la-plata-it-monitor.service mediante block.service, y su timer se detiene con él. No vuelve a arrancar al liberar espacio ni modifica el enabled persistente en PostgreSQL. Requiere revisión y un nuevo start administrativo. Si el timer o systemd dejan de funcionar, no existe una garantía matemática de no agotamiento: supervisión del SO y revisión operativa siguen siendo necesarias.
- El stop no detiene mantenimiento ni crecimiento de PostgreSQL ajeno; WAL/temporales pueden superar previsiones por otras aplicaciones o slots. No hay cuota por base y no se promete aislamiento duro. Reconfirmar márgenes antes de autorizar activación.

Journal200MiB/14días, archivos20MiB y KeepFree12G, con fallback volátil50MiB/archivos10MiB. Errores Nginx van al socket syslog del mismo namespace; access_log off. No hay archivo proxy sin rotación ni logrotate nuevo. Son retención y controles de crecimiento, no cuotas estrictas. Validar entrega syslog/AppArmor/socket y persistencia nativamente antes de autorizar vhost; no cambiar políticas globales para eludir un fallo. Backups: streaming CMS/hash incremental, máximo8GiB por copia y presupuesto restante hasta17GiB, reserva libre comprobada durante el flujo, deadline1800s y lock para una copia. Fallos dejan .partial protegido, contabilizado y sin presentarlo como respaldo válido; no se borran automáticamente ni previos ni parciales. La librería backup.cjs compartida se distribuye por sus perfiles; la única unidad activa preparada utiliza bounded-backup.cjs, no su CLI histórico sin esos límites.

La copia SQL no cubre claves AES/TLS, roles o configuración: custodia cifrada separada y exportación de copias fuera del dominio de fallo del disco son condiciones de recuperación, no otro servidor de la aplicación. La prueba de restauración puede planificarse más adelante en un PostgreSQL temporal aislado del mismo Ubuntu, con recursos/puerto/directorio y autorización específicos, sin otra VM y nunca contra PG operativo. No se ejecuta ahora ni se habilita el laboratorio6.5.6 original.

## Red sin depender de BPF

-BPF_FRAMEWORK no invalida CPU/memoria/pids/I/O de cgroupsv2, pero los filtros IP/bind de systemd usan BPF y no son una barrera verificable en ese build. Se retiraron esos filtros de las unidades NUEVAS después de proponer esta alternativa, no para saltar el arranque:

1. Tabla nftables **inet laplata_monitor**, con UID exclusivo. Egreso solo a127.0.0.1:5432 y respuestas HTTPS de127.0.0.1:8443 hacia loopback; el resto de ese UID se rechaza, incluido DNS/IPv6. Ingreso8443 fuera de loopback se bloquea. No se toca SSH, sitios80/443, reglas o tablas ajenas.
2. Backend fuerza HOST127.0.0.1/PORT8443 por gate independiente, binario/código root-owned y Nginx HTTPS con CA/SAN verificados. nftables no impide la syscall bind: un puerto inesperado no tendría respuestas de red autorizadas; se requiere también comprobar listeners y pruebas negativas. No se presenta como reemplazo idéntico de bind4/bind6.
3. network.cjs solo renderiza; ensure-network.cjs puede cargar exclusivamente la tabla exacta aprobada en un FUTURO arranque autorizado y nunca usa flush ruleset. Tabla existente distinta no se sobrescribe. El hash normalizado del ruleset, UID, Node e ioDevice se aprueban en host-approval.json root0600 después de revisar reglas y sondas negativas. Hash no equivale a prueba de comportamiento.
4. guardia verifica nftables por netlink y el hash aprobado antes de arrancar/periódicamente; si falta nft, permisos, tabla, aprobación o difiere, bloquea/detiene. El backend no tiene CAP_NET_ADMIN ni acceso a admin. El helper administrativo tiene capacidades limitadas y solo escribe estado propio.
5. Debe existir NF_TABLES/nft compatible; no se instala nada automáticamente. Respetar reglas globales existentes: otro chain puede bloquear tráfico permitido aquí. La persistencia es una unidad propia RemainAfterExit requerida por la guardia; no se modifica nftables.conf global.

Comienzo phase=empty únicamente. No hay ninguna ruta de red hacia DVR en este paquete inicial. Para futuros diagnósticos debe aprobarse explícitamente en servidor otra política con pares IP/puerto exactos que coincidan con los destinos registrados/autorizados, mantener denegación restante y revalidar reglas/sondas/hashes; no abrir subredes, comodines ni permitir que el frontend cambie nftables. Las protecciones SSRF/autorización/cifrado del backend se mantienen. La transición operativa y el corte de la instancia22 no se ejecutan en esta etapa.

## Qué falta antes de autorizar instalación

- Verificar Node24 real /usr/bin/node root-owned, librerías/hash y systemd255/cgroupv2/controladores; no requiere recompilar dependencias JS ni npm en producción.
- Comprobar nft/NF_TABLES con parser y pruebas de flujo, UID libre, puerto8443 aún libre, ningún uso compartido de UID/puerto y ausencia de reglas en conflicto. Todas las acciones sobre firewall requieren autorización posterior.
- Aprobar dispositivo LVM/io.max y medir efecto, sin cambiar storage. Confirmar ext4/permisos/espacio/inodos reales.
- Aprobar FQDN y certificados confiables, CA/SAN backend, renovación, permisos y CORS de Tauri. Nginx activo sin listeners no prueba que el nuevo sitio esté configurado.
- Ensayo nativo controlado con datos ficticios en este mismo servidor en ventana posterior: PostgreSQL temporal independiente, sin DVR ni credenciales reales, sin pruebas destructivas de memoria/disco. Todavía no se realizó. No se exige otra VM como prerrequisito.
- Ventana, responsables, custodia/recuperación y política de mantenimiento; autorización separada para archivos de instalación, DB, red/vhost y primer start. Instalar archivos deja servicio/timer detenidos y deshabilitados, sin DB/migraciones/Nginx/firewall/start/enable automáticos.

El procedimiento exacto y la reversión están en INSTALLATION.md. El instalador no llama a scripts 6.5.8/6.5.10 --apply, no modifica el paquete aprobado ni el staging previo y falla ante colisiones. Un fallo parcial se conserva para revisión, no se limpia a la fuerza.

Referencias primarias: https://www.freedesktop.org/software/systemd/man/255/systemd.resource-control.html (BPF, CPU e I/O/LVM), https://netfilter.org/projects/nftables/manpage.html (skuid y hooks), https://www.postgresql.org/docs/16/runtime-config-wal.html (WAL compartido).
### Aislamiento de autenticación SQL pendiente de DBA

Crear una base exclusiva no revoca los permisos CONNECT heredados de PUBLIC en otras bases. Antes de autorizar el uso real, el DBA debe acreditar que los cuatro logins nuevos solo autentican contra laplata_monitor_prod. Si las ACL actuales no lo garantizan, preparar reglas pg_hba dirigidas exclusivamente a esos roles (allow DBmonitor por SCRAM y reject otras bases/transportes, antes de reglas genéricas), sin cambiar roles, datos o ACL de lp_soporte/restauración. Es un cambio de configuración posterior que requiere autorización explícita; no se ejecuta ni edita PostgreSQL en esta etapa. Probar negativamente en un entorno temporal controlado, sin consultar datos de aplicaciones conservadas. No declarar aislamiento completo por el nombre del rol o por REVOKE en la base nueva solamente.
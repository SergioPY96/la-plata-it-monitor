Actualización 6.5.12: [perfil para servidor único/ext4 existente](production-6512/README.md). Sustituye la propuesta de montajes del658 mediante guardias y nftables no BPF; no requiere VM/discos nuevos. Nuevas unidades/gestor, sin instalación/activación actual. Los procedimientos históricos siguientes no se aplican al ZIP6512.

Actualización 6.5.11: [presupuesto con LVM ampliado y transferencia](production-6511/README.md). Capacidad bruta suficiente según 65 GB libres informados; presupuesto completo 56 GiB, con cuotas y validaciones restantes pendientes. ZIP 6.5.10 intacto; no se instala ni activa.

Actualización 6.5.10: [paquete revisado y estado actual](production-6510/README.md). Soporte IT retirado según el usuario; conservar sus datos y respaldos. La instalación sigue pendiente de gates; no usar los comandos históricos --apply como instalador de la propuesta nueva.

# Etapa 6.5.5 — despliegue Linux preparado, no ejecutado

Actualización6.5.8: [plan permanente y condiciones](production-658/README.md). No usar --apply6.5.5 con esa propuesta ni ejecutar el laboratorio6.5.6 en producción. Instalación compartida no aprobada; los comandos históricos siguientes no autorizan cambios.

## Alcance y compatibilidad

Candidato auditado: Ubuntu 24.04 x86_64, Node 24.18.1, PostgreSQL 16.15, Nginx y systemd. Esta etapa NO conecta al candidato ni instala nada allí. Se preservan lp-soporte-backend.service (127.0.0.1:3000), nginx.service, postgresql@16-main.service y los virtual hosts de Soporte IT/tickets. El puerto 8443 estaba libre durante la auditoría; eso no lo reserva.

El backend usa ESM y dependencias JavaScript sin módulos nativos; su package.json exige Node >=22. environment.js usa node:path del sistema y entry.js maneja SIGTERM/SIGINT; solo SIGBREAK está condicionado a Windows. Se reutiliza **backend/src/windows-service/entry.js**, pese al nombre histórico de la carpeta, sin cambiar lógica de negocio. No se cambia Tauri. Los scripts de WinSW permanecen específicos de Windows.

La validación local se realiza en Windows con Node 22 y PostgreSQL 18 independientes. No se utilizó un entorno Ubuntu en esta validación. **No se afirma haber ejecutado systemd, Nginx, OpenSSL CMS ni la suite con Node 24/PostgreSQL 16**: esas pruebas son un gate pendiente en laboratorio Ubuntu, nunca en el servidor compartido. No se puede garantizar capacidad para 65 sucursales sin carga/retención medidas.

## Arquitectura y distribución

Tauri → HTTPS:443 nuevo DNS/vhost Nginx → HTTPS 127.0.0.1:8443 → backend systemd → PostgreSQL exclusivo, local o remoto aprobado. Nginx verifica CA y SAN monitor-backend.internal; el backend mantiene TLS. No se publica 8443 ni se toca el puerto 3000. La CA pública usada por Nginx no contiene la clave privada. Para PostgreSQL remoto se requiere verify-full/CA y PGSSL=true; no se asume que deba residir aquí.

| Ruta propuesta | Propósito / permisos |
|---|---|
| /opt/la-plata-it-monitor/releases/ID | Releases inmutables root:root; directorios 0755, archivos 0644 |
| /opt/la-plata-it-monitor/current | Único enlace controlado a releases/ID |
| /opt/la-plata-it-monitor/deployment.json | Estado de release/rollback, root:root 0600 |
| /etc/la-plata-it-monitor | Padre root:root 0755 para permitir atravesarlo |
| /etc/la-plata-it-monitor/private | root:laplata-monitor 0750; archivos 0640; nunca escritura runtime |
| /etc/la-plata-it-monitor/admin | root:root 0700; perfiles/token/credenciales administrativas 0600 |
| /var/backups/la-plata-it-monitor | root:root 0700; copias cifradas 0600 |
| journal namespace la-plata-it-monitor | JSON saneado del backend, 200 MiB y 14 días |

La unidad propuesta usa laplata-monitor sin login, filesystem de solo lectura, capacidades vacías, sin home, tmp privado, SIGTERM y timeout 60 s (el backend tiene deadline de 45 s). Restart=on-failure, 30 s, tres arranques/300 s; no bucle ilimitado. Límites iniciales 512/768 MiB y 128 tareas: validar bajo carga y ajustar solo tras aprobación. No se añade MemoryDenyWriteExecute porque Node/V8 utiliza JIT. El namespace de journal evita cambiar la retención global de otros servicios. Su arranque real también se prueba en laboratorio.

## Qué se genera y qué NO hacen los scripts

`npm run build:linux` genera una carpeta NUEVA artifacts/la-plata-linux-655, release sin .env/frontend/Tauri/pruebas/claves y dependencias de producción offline desde package-lock. Reutiliza buildRelease del empaquetador Windows; incluye originales SQL 001–010, sin migraciones nuevas. manifest.json cubre código, documentación y herramientas; tiene ID único y hash del esquema. Aprobar por canal independiente el SHA-256 del archivo transferido; un manifiesto editable no autentica por sí solo su procedencia. No instalar npm ni descargar paquetes en el candidato.

```powershell
# Solo en el puesto de preparación, no en el servidor:
npm run test:linux
npm run build:linux
node deployment/linux/manage.cjs plan artifacts/la-plata-linux-655
```

`manage.cjs plan BUNDLE` solo verifica el paquete y muestra el plan. `preflight` verifica Linux/root, Node 24 del sistema en /usr/bin/node, permisos sin symlinks, servicio detenido, puerto disponible, configuración y PostgreSQL exclusivo globalmente pausado sin leases activos. No reserva el puerto. No imprime secretos. `verify` comprueba hashes del release instalado.

`install`, `update`, `rollback` exigen Linux/root, --apply y --confirm=PREPARE_LINUX_MONITOR. Solo administran la unidad **la-plata-it-monitor.service**, su namespace y /opt/la-plata-it-monitor. No editan Nginx/PostgreSQL/firewall ni ejecutan migraciones, start, enable o restart. Install crea la cuenta dedicada solo si NO existe y deja el servicio detenido. Si ya existe una cuenta/unidad/ruta no administrada, se detiene para revisión. Update/rollback exigen servicio parado y hash de esquema idéntico: no hay downgrade automático de base. Se conserva el release anterior; no se borran releases/secretos/historial. Un lock exclusivo en /run/lock impide dos despliegues simultáneos; tras una terminación forzada, revisar el estado antes de retirar manualmente un lock residual. deployment-audit.jsonl registra acción/fecha/release sin secretos. Update/rollback también bloquean cambios de unidad o política de journal: requieren un procedimiento aparte.

Un fallo puede dejar un release o instalación parcial protegida. NO iniciar ni limpiar a la fuerza: inspeccionar el manifiesto/current/unidad, corregir mediante procedimiento aprobado y repetir preflight. El cambio de enlace es atómico, pero el conjunto de cambios del SO no es una transacción. La recuperación automática no inicia versiones antiguas ni programadores a ciegas.

## Checklist previo — requiere autorización posterior

- [ ] Ventana y responsables aprobados; dueño de las aplicaciones actuales informado.
- [ ] Laboratorio Ubuntu 24.04 independiente con Node 24 y PostgreSQL 16; DNS y redes ficticias/transportes simulados.
- [ ] /usr/bin/node es el binario Node 24 aprobado root-owned; si Node está solo en NVM del usuario, NO usarlo para el servicio ni cambiarlo sin autorización.
- [ ] Fuente/lock/manifiesto/archivo transferido aprobados; staging root-owned sin permisos de escritura a terceros.
- [ ] pg_dump/pg_restore 16 y OpenSSL CMS aprobados y disponibles; no se instalan automáticamente.
- [ ] Puerto 8443 comprobado nuevamente, uso exclusivo de loopback y espacio para backups/historial.
- [ ] Nuevo DNS exclusivo y certificados emitidos por CA confiable para Tauri; SAN interno monitor-backend.internal y CA confiable para Nginx.
- [ ] PostgreSQL exclusivo decidido; SCRAM, rol runtime mínimo, backups externos y restauración probada.
- [ ] AES y token nuevos si es instalación vacía. En una migración de datos cifrados se debe transferir **la AES correspondiente** solo con autorización, cifrada y por canal separado; jamás regenerarla sobre credenciales existentes.
- [ ] Autorizaciones ISAPI revisadas; ninguna dirección añadida automáticamente. Monitoreo central pausado.
- [ ] Pruebas de fallo/recuperación/carga/logoff y procedimiento de corte aprobados.

## Secretos y TLS — provisión manual posterior

No se entrega ningún secreto ni certificado real. Las plantillas tienen marcadores y no arrancan sin completarse. No pegar contraseñas en comandos, histórico de shell, argumentos ni registros; usar edición local protegida o gestor corporativo. No `set -x`, `cat backend.env`, `systemctl show Environment`, inspecciones completas de Docker ni volcados de configuración Nginx. No se crean .env del proyecto: el runtime lee exclusivamente el archivo externo apuntado por service.json.

En laboratorio aislado, generar AES binaria aleatoria de 32 bytes y token aleatorio en un directorio previamente 0700 con umask 077; guardar solo SHA-256 del token en private/backend.env, y el token únicamente en admin/operator.json. Usar certificados ficticios emitidos por una CA **de laboratorio**, SAN monitor-backend.internal + IP 127.0.0.1, sin importar su CA globalmente. La clave CA y clave privada de descifrado de backups quedan fuera del servicio; el runtime solo recibe la clave TLS del leaf y AES de su inventario ficticio. La CA backend pública se ubica en private/backend-ca.pem para health; Nginx recibe una copia pública aprobada en su ruta independiente. Nunca ssl_verify off, rejectUnauthorized=false ni validación TLS deshabilitada globalmente.

ISAPI_ALLOWED_TARGETS y DISCOVERY_TARGETS comienzan vacíos. Los permisos persistidos de destinos siguen controlados por la aplicación; configurar un nuevo DVR conserva la aprobación explícita existente del servidor. El usuario runtime no lee admin ni backups. El operador no es la cuenta del proceso. Rotar secretos después requiere ventana, prueba y reversión propia; este instalador no los reemplaza.

## PostgreSQL — exclusivamente futuro, nunca bases existentes

| Identidad | Uso |
|---|---|
| lp_monitor_owner NOLOGIN | Dueño de base/esquema/objetos |
| lp_monitor_migrator NOINHERIT | Migraciones mediante SET ROLE owner; secreto fuera del runtime |
| lp_monitor_admin NOINHERIT | Administración excepcional auditada; SET ROLE explícito |
| lp_monitor_runtime NOINHERIT | SELECT/INSERT/UPDATE y secuencias; sin superusuario, DDL, DELETE ni schema_migrations |
| lp_monitor_backup NOINHERIT | Solo lectura del monitor, sin pg_read_all_data global |
| Token de API | Administración funcional; no es una credencial SQL |

El DBA revisa 01-create.sql y lo ejecuta solo en postgres de la instancia aprobada. Aborta ANTES de crear si existe algún nombre reservado o la base laplata_monitor_prod. CREATE DATABASE no admite transacción: si falla tras crear roles, revisión DBA, nunca DROP automatizado. Fijar contraseñas diferentes por `\password` interactivo. No ejecutar este SQL sobre una base de Soporte IT.

La migración se ejecuta desde el bundle aprobado ANTES de instalar el servicio, con admin/migration.json 0600. No utiliza PGPASSWORD heredada ni .env; la contraseña se pasa solo en memoria/entorno del hijo, nunca en argumentos. PGOPTIONS fija owner y search_path. Solo admite la base y migrador exclusivos y el servicio detenido. El migrador original mantiene advisory lock, checksums y transacciones.

```bash
# TODOS los comandos de esta sección son para una ventana FUTURA autorizada.
# BUNDLE es una ruta local de staging aprobada, root-owned, sin symlinks.
BUNDLE=/var/lib/la-plata-it-monitor/staging/BUNDLE_ID
sudo /usr/bin/node "$BUNDLE/linux/manage.cjs" plan "$BUNDLE"
# DBA: crear nueva base/roles, asignar contraseñas y preparar archivos privados primero.
sudo /usr/bin/node "$BUNDLE/linux/migrate.cjs" "$BUNDLE" --apply --confirm=MIGRATE_EXCLUSIVE_MONITOR_DB
# DBA: ejecutar 02-policy.sql conectado SOLO a laplata_monitor_prod después de migrar.
sudo /usr/bin/node "$BUNDLE/linux/manage.cjs" preflight "$BUNDLE"
sudo /usr/bin/node "$BUNDLE/linux/manage.cjs" install "$BUNDLE" --apply --confirm=PREPARE_LINUX_MONITOR
sudo /usr/bin/node "$BUNDLE/linux/manage.cjs" verify "$BUNDLE"
```

Después de cada futura migración revisar/reaplicar 02-policy.sql y comprobar que schema_migrations siga inaccesible a runtime. No se conecta el backend hasta completar permisos. No hay timers ni consultas de grabaciones agregados por este despliegue.

## Nginx y primer arranque — manuales tras autorizar el corte

Editar una copia independiente de nginx.conf.template, sustituir DNS/certificados aprobados y validar los nombres de archivos sin sobrescribir sites-enabled/soporteit.laplata.com.py ni ticket.laplata.com.py. Solo se sirven /api/, sin frontend web ni credenciales incrustadas. proxy_next_upstream off evita reintentar escrituras/diagnósticos; timeouts deben validarse con búsquedas manuales largas, sin elevar límites del DVR. Hay error log exclusivo en /var/log/la-plata-it-monitor/nginx/error.log, fuera del wildcard habitual /var/log/nginx/*.log para evitar doble rotación. Aprovisionar ese directorio por separado (root:adm 0750) antes de habilitar el vhost. Se usa access_log off para evitar URLs/datos incidentales; revisar retención propuesta en nginx-logrotate.template. copytruncate puede perder líneas durante rotación: asumir esa limitación, no usar este log como auditoría de negocio.

La instalación del vhost/certificado y `nginx -t` / reload requieren autorización separada y revisión de IT: **manage.cjs no los ejecuta**. La recarga de Nginx afecta al proceso compartido, por eso no forma parte de un rollback automático de código. No tocar certificados existentes.

Antes del primer start: comprobación de pausa central, inventario/habilitaciones sin cambios, viejo programador detenido y autoarranque antiguo deshabilitado por su operador. Entonces, SOLO con autorización:

```bash
sudo systemctl start la-plata-it-monitor.service
sudo /usr/bin/node "$BUNDLE/linux/health.cjs"
sudo journalctl --namespace=la-plata-it-monitor -u la-plata-it-monitor.service --since '-10 min' --no-pager
# Habilitar arranque Windows no corresponde aquí. Este enable Linux es una acción manual posterior:
sudo systemctl enable la-plata-it-monitor.service
```

Health verifica TLS/CA/SAN y autorización; no consulta ISAPI. Debe responder ready=true y scheduler paused/disabled durante preparación. Un estado active antes de autorizar exige parar SOLO este servicio y revisar el corte. El enable no activa el global de monitoreo en PostgreSQL. Activar el monitoreo luego exige confirmación administrativa explícita por la API existente; no se incluye un script de activación.

## Actualización y rollback

1. Aprobar release nuevo y backup/restore reciente, anotar ID/schemaHash anterior y hashes/estado administrativo.
2. Pausar el global mediante la API existente (PAUSE_AUTOMATIC_MONITORING), esperar drenaje y ausencia de leases; no cambiar habilitaciones por sucursal/DVR.
3. El operador detiene SOLO la-plata-it-monitor.service. No tocar lp-soporte-backend.service.
4. Ejecutar update, verificar hashes, iniciar manualmente, health y smoke de API. La aceptación ocurre con global pausado. No se ejecutan migraciones implícitas.
5. Si falla, detener solo el nuevo servicio y ejecutar rollback. Arrancar manualmente y comprobar salud. El DB/historial/secretos permanecen; la reanudación posterior vuelve a exigir administración explícita.

```bash
sudo systemctl stop la-plata-it-monitor.service
sudo /usr/bin/node "$BUNDLE/linux/manage.cjs" update "$BUNDLE" --apply --confirm=PREPARE_LINUX_MONITOR
# O, exclusivamente para volver al release anterior compatible:
sudo /usr/bin/node "$BUNDLE/linux/manage.cjs" rollback "$BUNDLE" --apply --confirm=PREPARE_LINUX_MONITOR
```

No hay rollback de esquema automático. Si cambia schemaHash, los scripts bloquean update/rollback: preparar una migración compatible y procedimiento DBA específico, ensayado primero, sin restaurar un dump sobre bases compartidas. El enable previo puede seguir existiendo tras update: el servicio queda detenido al salir, pero un reinicio del SO podría arrancarlo; por eso se exige persistencia del global pausado antes de cambiar código.

## Backups, restauración y retención

backup.cjs fija pg_dump/pg_restore de /usr/lib/postgresql/16/bin y comprueba su versión mayor, para evitar archivos de una versión superior incompatibles con el destino. Usa perfil pg_service.conf 0600 y pgpass 0600, distinto del runtime. Valida nombre de base/rol/host antes de conectar, comprueba identidad SQL y ejecuta pg_dump custom. Cifra en streaming con OpenSSL CMS AES-256 para el certificado público del destinatario; no crea un dump sin cifrar en disco. Genera SHA-256 y metadatos, no hace limpieza automática. Verificar también el hash contra un catálogo externo protegido: el JSON junto al dump no autentica su procedencia. Solo restaurar backups de origen confiable; CMS cifra, pero esta configuración no añade firma digital del emisor. La clave privada del destinatario se mantiene en custodia offline; para un ensayo se aprovisiona únicamente en admin/restore-recipient-key.pem 0600. No se empaquetan claves de descifrado.

```bash
sudo /usr/bin/node "$BUNDLE/linux/backup.cjs" plan
# Solo después de aprobar perfiles, certificado de destinatario y política:
sudo /usr/bin/node "$BUNDLE/linux/backup.cjs" backup --apply --confirm=BACKUP_MONITOR
# SOLO laboratorio: DB NUEVA vacía laplata_monitor_restore_<12hex>, loopback, puerto >=49152.
sudo /usr/bin/node "$BUNDLE/linux/backup.cjs" restore-lab --file=/RUTA_APROBADA/copia.dump.cms --apply --confirm=RESTORE_ISOLATED_LAB
```

Restore exige manifiesto/hash, perfil aislado y DB vacía, no usa --clean/--create ni borra bases. Restaura en una transacción y deshabilita el global en esa **copia** antes de cualquier arranque. Si falla ese último paso, no arrancar backend sobre la copia ni dar restauración por válida. Nunca configurar ISAPI/destinos reales en un laboratorio. Validar conteos/checksums de checks, incidencias, eventos, notificaciones, canales y credenciales cifradas, y su descifrado solo con AES ficticia/correspondiente autorizada. pg_dump de mayor versión no sirve para garantizar restauración en una menor: en Ubuntu usar herramientas 16 con servidor 16 y ensayar ahí.

Política propuesta: diario (RPO hasta 24 h), siete diarios, cuatro semanales y tres mensuales, copia cifrada fuera de esta VM, verificación SHA diaria y restauración mensual en entorno aislado. RTO objetivo provisional de 2 h, por medir. Custodiar por separado AES versionada, perfiles/secretos cifrados, CA y clave de recuperación; un dump de credenciales cifradas sin su AES no recupera el sistema. No respaldar todo el clúster compartido ni sus roles globales automáticamente. No instalar timers en esta etapa.

Retención de historial: **sin borrado automático** hasta aprobar política. Medir tamaños mensuales y crecimiento, proponer 12 meses consultables y archivo cifrado posterior sujeto a IT. Mantener incidencias/auditoría según obligación empresarial; ningún script purga checks ni notificaciones. Journal exclusivo 14 días/200 MiB; log Nginx propio según plantilla. Alertar operativamente al 70/85 % de disco mediante herramientas existentes, no un nuevo diagnóstico DVR.

## Corte coordinado desde el monitor actual

No modificar la instancia de sucursal 22 durante esta etapa. El corte futuro debe coordinar su operador:

1. Registrar origen real de BD, versión, habilitaciones y destinos; aprobar backup/restauración y transferencia cifrada de secretos necesarios. No reutilizar secretos de desarrollo por comodidad.
2. Pausar global por API, esperar finalización de checks/leases y comprobar que no se crean nuevas verificaciones. Detener/deshabilitar arranque del proceso **de monitoreo antiguo**, identificarlo por su servicio/instancia exactos, no por nombre genérico node.exe.
3. Obtener backup final consistente con global pausado. Conservar el origen intacto; registrar evidencia de viejo proceso detenido y persistencia de pausa. Los locks SQL solo evitan duplicados entre instancias que comparten la MISMA base; no protegen dos bases copiadas que ambas estén activas.
4. Restaurar SOLO en la base nueva aprobada del monitor; verificar versión, historia, AES, permisos/secretos/rutas y global pausado. Reaplicar 02-policy.sql en esa base exclusiva porque los backups sin ACL no restauran grants. No importar datos a bases de Soporte IT. Adaptar propietario/roles por procedimiento DBA, sin ALTER sobre sus bases.
5. Instalar/iniciar únicamente el nuevo monitor pausado, validar HTTPS/health/historial/Tauri y corte de DNS. No activar DVR para probar salud.
6. Confirmación administrativa posterior para activar global y solo equipos ya aprobados; intervalo 900 s y límites existentes. Revisar primeros resultados sin búsquedas de grabaciones automáticas.
7. Si falla antes de activar, detener/deshabilitar el nuevo y volver al origen pausado según plan. Si ya hubo nuevas escrituras, reconciliar historial con DBA: no arrancar el viejo sobre una copia desactualizada ni hacer doble programación. Reanudación siempre explícita.

## Plan de pruebas Ubuntu pendiente

Ejecutar en una VM Linux NUEVA aislada, nunca en el candidato compartido. Instalar Node24/PG16/Nginx allí por autorización del laboratorio. PostgreSQL en clúster/data propios, loopback, puerto alto y nombres test; sin .env operativo ni AES/destinos reales. La suite automatizada de esta etapa utiliza clúster temporal independiente del runner existente y DVR en memoria; no modifica el esquema operativo.

- `systemd-analyze verify` de la unidad; `nginx -t` de configuración aislada con CA/leaf ficticios. Verificar que la cuenta runtime no lee admin/backups, no escribe código ni ejecuta DDL/DELETE.
- Instalar SOLO monitor ficticio. Health con CA válida, CA incorrecta, SAN erróneo y token incorrecto; ninguno inicia ISAPI. Confirmar listeners exclusivamente loopback.
- Reiniciar servicio, cerrar sesión SSH, volver a entrar, reiniciar SOLO la VM de laboratorio: servicio y logs disponibles sin sesión. Pausa/activación ficticias persisten.
- Forzar fallo únicamente del MainPID del monitor ficticio (consultado por systemctl show -p MainPID); comprobar 30 s/limitación y systemctl reset-failed manual tras investigar. No pkill node ni acciones contra otros servicios.
- Caída de PostgreSQL y AES inaccesible SOLO en laboratorio: health503 y cero nuevas consultas; recuperación sin duplicados. Medir apagado <60 s y cero leases activos antes del corte.
- Carga inicial propuesta: health/listados a concurrencia 4 durante 10 min y 65 DVR simulados/15 min; medir RSS, CPU, p95, errores y latencia de otras aplicaciones simuladas. No es una capacidad ya demostrada; no elevar concurrencia ISAPI.
- Backup CMS + restore vacío con PG16/OpenSSL; cotejar historia y credenciales ficticias. Rollback de mismo esquema, rechazo de esquema incompatible y fallos intermedios de instalación.

Fuentes: [systemd 255](https://www.freedesktop.org/software/systemd/man/255/systemd.exec.html), [Nginx proxy/TLS](https://nginx.org/en/docs/http/ngx_http_proxy_module.html#proxy_ssl_verify), [pg_dump 16](https://www.postgresql.org/docs/16/app-pgdump.html). No se incorporan administradores externos adicionales.

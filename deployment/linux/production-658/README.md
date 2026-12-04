# Etapa 6.5.8 — plan de instalación controlada Ubuntu

## Dictamen y alcance

**PLAN PREPARADO, INSTALACION COMPARTIDA NO APROBADA.** No se ejecuta el laboratorio6.5.6 en producción, no se usa la VM Windows y no se conecta al servidor durante esta preparación. No se instalan usuarios/units/paquetes ni se crean bases reales. No hay monitoreo ni consultas DVR. Los archivos de esta carpeta son propuestas locales, no un instalador autorizado ni un ZIP listo para aplicar.

Se revisaron deployment/linux/README.md, VALIDACION-656.md y los scripts existentes. El informe6.5.7 se emitió en la conversación, sin cambiar archivos: el laboratorio carecía de cuotas efectivas y contención del árbol de procesos; la guardia de red de Node no era aislamiento del SO. Ese bloqueo se conserva. Este plan utiliza servicios permanentes con cgroups y una cuenta dedicada; **no convierte el laboratorio en un ensayo de producción**.

Con la evidencia disponible no puede garantizarse convivencia segura con Soporte IT. Los límites del servicio Node no limitan el trabajo ejecutado por PostgreSQL dentro del clúster compartido. Tampoco hay métricas actuales de capacidad ni validación nativa Node24/Ubuntu24/PG16. Se recomienda **una instancia Ubuntu independiente para monitor y PostgreSQL**, con CPU/RAM/discos asignados y validación controlada del servicio real sin DVR. No debilitar filtros, cuotas o comprobaciones para encajar en el servidor actual.

La instalación en 10.0.111.140 solo podría reconsiderarse con evidencia nueva y aprobación expresa de todos los gates siguientes. Copiar código y dejarlo detenido no equivale a aprobar el funcionamiento permanente.

## Arquitectura propuesta

Tauri permanece como cliente independiente. Un nuevo DNS/vhost de Nginx enruta HTTPS:443 hacia HTTPS 127.0.0.1:8443. El servicio laplata-monitor accede exclusivamente a laplata_monitor_prod con lp_monitor_runtime. El clúster PostgreSQL existente queda fuera de la slice del monitor: ese es el riesgo residual principal. Los workers/TLS del Nginx compartido también quedan fuera de ese presupuesto: validar límites de consultas/conexiones para el sitio nuevo y su efecto sobre los sitios actuales, sin atribuirles el límite de CPU de Node.

```mermaid
flowchart LR
  T[Tauri] --> N[Nginx compartido: nuevo vhost de consulta]
  N --> B[Backend TLS 127.0.0.1:8443]
  B --> P[PostgreSQL16: base y roles exclusivos]
  B --> J[Journal namespace exclusivo]
  K[Backup manual cifrado] --> P
  K --> V[Volumen de backups limitado]
  subgraph S[laplatamonitor.slice: recursos agregados]
    B
    J
    K
  end
```

No se tocan lp-soporte-backend.service, los vhosts soporteit.laplata.com.py/ticket.laplata.com.py, sus certificados, su puerto3000 ni sus bases. No se modifica ni detiene el monitor de sucursal22. Un reload futuro de Nginx sí afecta al proceso compartido y requiere su propia ventana/autorización, aunque los archivos de los sitios existentes no se editen.

## Límites propuestos y forma de verificarlos

Son presupuestos iniciales para validación, no mediciones ni capacidad garantizada. En systemd, CPUQuota=100% equivale a UNA CPU; 50% agregado equivale a 0,5CPU, es decir 25% de un host de 2vCPU.

| Componente nuevo | CPU máxima | RAM high/max | Swap | Procesos/hilos |
|---|---:|---:|---:|---:|
| Slice agregada | 50% de una CPU | 512/768MiB | 0 | 192 |
| Backend | 25% de una CPU | 256/512MiB | 0 | 128 |
| Journal del namespace | 5% de una CPU | 32/64MiB | 0 | 16 |
| Backup manual | 15% de una CPU | 128/192MiB | 0 | 32 |

El backend usa heap V8 máximo192MiB, sin confundirlo con RSS total; MemoryMax512MiB cubre heap, buffers y demás memoria contabilizada. Slice/cgroups cubren descendientes de esos procesos. No cubren Nginx compartido, PostgreSQL compartido ni tareas administrativas fuera de las unidades. CPUWeight/IOWeight son prioridades relativas, no reservas ni topes duros.

La slice y el servicio se verifican leyendo cpu.max, memory.high, memory.max, memory.swap.max y pids.max de cgroupv2. Se exige que backend, backup y journal estén en la slice correcta; valores max, ausentes o superiores al presupuesto se rechazan. ExecStartPre ejecuta check-limits.cjs self/self-backup antes de continuar. Un límite más restrictivo puede pasar el techo, pero requiere validar capacidad y latencia. OOMPolicy=kill, MemorySwapMax=0 y KillMode=control-group impiden tratar un worker huérfano como servicio saludable. Restart=on-failure,30s, máximo3 arranques/300s; cierre SIGTERM hasta60s. After del PG local solo ordena un arranque ya programado: no lo inicia ni lo reinicia. Si la DB permanece caída durante todos los intentos, el servicio queda failed y requiere revisión y arranque/reset-failed autorizado; no se promete recuperación infinita. No se configura Watchdog porque el backend no implementa sd_notify.

Para disco se propone io-limits.conf.template: lectura20MiB/s, escritura10MiB/s, 500/250IOPS por dispositivo aprobado. **No instalar el marcador APPROVED_BLOCK_DEVICE.** IT debe identificar major:minor real, dispositivos de cada volumen y soporte io.max; validar también caché, LVM y almacenamiento virtual. El comprobador no declara el I/O ni BPF verificados: requiere evidencia adicional. Si no pueden aplicarse los controles, bloquear la instalación; no conformarse con IOWeight.

IPAddressDeny=any e IPAddressAllow=127.0.0.1/32 ::1/128 son filtros del cgroup para todos sus procesos, no una modificación del firewall global. Durante commissioning no hay salida DVR, ni siquiera con credenciales válidas. SocketBindDeny=any permite al backend solo bind TCP/IPv4:8443; la aplicación igualmente fija HOST=127.0.0.1. Los filtros dependen de eBPF/cgroup del kernel: si no están realmente aplicados, el gate falla. El verificador numérico no certifica esos filtros por mostrar propiedades configuradas. No se probarán enviando consultas a DVR reales.

## Almacenamiento y permisos

| Ruta futura | Diseño | Permisos |
|---|---|---|
| /opt/la-plata-it-monitor | Volumen acotado2GiB; releases, runtimes, tools, enlaces current/node-current y manifiestos | root:root; dirs0755; código0644, ejecutables0755; sin escritura del servicio |
| /etc/la-plata-it-monitor/private | Configuración, AES, TLS, CA pública y commissioning.json externos al release | root:laplata-monitor0750; archivos0640 |
| /etc/la-plata-it-monitor/admin | Token API, perfiles de migración/backup; secretos administrativos separados | root:root0700; archivos0600 |
| /var/log/la-plata-it-monitor | Volumen de logs1GiB; subdirectorios nginx y journal | aprovisionar root/adm según uso; sin escritura de aplicación |
| /var/log/journal/MACHINEID.la-plata-it-monitor | Bind mount del subdirectorio journal anterior; solo namespace nuevo | generado/revisado por IT; no alterar journal global |
| /var/backups/la-plata-it-monitor | Volumen separado20GiB; copias CMS cifradas | root:root0700; archivos0600 |
| Objetos de base del monitor | Presupuesto inicial8GiB, pendiente de mecanismo real de aislamiento | PostgreSQL; no asignar usuario app a rutas PG |

La suma inicial es **31GiB**, sin contar WAL, temporales y reserva del SO. La auditoría previa mostraba27,6GiB libres en almacenamiento compartido; no se volvió a medir y no demuestra espacio suficiente ni reservado. No fraccionar esa cifra en cuotas ficticias ni sobreaprovisionar volúmenes. La instalación se bloquea hasta acreditar capacidad adicional y reserva para Soporte IT. Los AssertPathIsMountPoint evitan que código/logs/backups caigan silenciosamente en el filesystem raíz si falta el volumen; no prueban su tamaño, espacio, cuota ni rendimiento.

Journal mantiene propuesta de200MiB/14días dentro de su volumen; se reutiliza la configuración de namespace existente, sin cambiar journald global. Hay que renderizar el drop-in con el machine-id real y montar su bind antes de cualquier start. El nuevo log Nginx queda fuera de /var/log/nginx/*.log, evitando rotaciones duplicadas. Revisar la plantilla independiente de logrotate; copytruncate puede perder líneas y no sustituye la auditoría SQL. El volumen acotado, no la rotación por sí sola, protege el disco.

Historia: no se añade purga automática. Para65 DVR/15min hay6240 verificaciones de DVR/día; cada una puede crear múltiples filas/endpoints/canales. Medir en la base NUEVA bytes por verificación e índices/TOAST, y proyectar meses, no asumir una fila por DVR ni prometer12meses con8GiB. Al70% revisar proyección/archivado y ampliar capacidad aprobada; al85% o falta de margen, pausar global por la API administrativa y conservar historia. Estas son acciones operativas a definir, no tareas nuevas instaladas. No habilitar monitoreo sin responsables y política de almacenamiento.

## PostgreSQL16 y límite de la convivencia

Reutilizar, tras revisión DBA, los SQL01-create.sql/02-policy.sql para crear SOLO laplata_monitor_prod y roles nuevos lp_monitor_owner(NOLOGIN), runtime, migrator, admin y backup. Colisión de nombres o propietario inesperado debe abortar; no reutilizar ni cambiar roles de Soporte IT. Contraseñas distintas mediante provisión protegida, no argumentos ni historial. El rol dueño no inicia sesión; migrator/admin usan SET ROLE explícito. Runtime carece de DDL/DELETE y de acceso al ledger de migraciones. Backup tiene solo lectura. No agregar pg_read_all_data global.

03-role-limits.sql añade, exclusivamente a esos nombres/base, conexiones runtime5, backup1, migrator1, admin2, y límite de base12. Runtime usa statement_timeout10s, lock_timeout2s, idle-in-transaction15s, work_mem4MiB, temp_file_limit64MiB y sin workers paralelos por gather. Backup usa statement_timeout900s y solo lectura. Estos parámetros son defaults de sesiones y límites parciales: work_mem aplica por operación y temp_file_limit por proceso; **no son una cuota dura de RAM/CPU/disco para la base**. Los límites de conexión no incluyen todos los procesos internos del servidor.

No se modifica postgresql.conf, pg_hba.conf, el servicio PG ni bases existentes en esta etapa. Las nuevas concesiones no eliminan derechos PUBLIC preexistentes en otras bases; el DBA deberá evaluar ACL/auth de los roles nuevos sin alterar aplicaciones existentes. La configuración del monitor fija base/usuario y el gate coteja la identidad real; no hay acceso directo de Tauri a SQL.

Una base dentro del mismo clúster comparte buffers, CPU, checkpoints, autovacuum, temporales y WAL. Una cuota/tablespace para sus tablas no limita pg_wal. Un tablespace tampoco es independiente del clúster y su pérdida puede afectar su arranque: no se entrega CREATE TABLESPACE ni se propone montarlo a ciegas. Si el DBA no puede demostrar convivencia y almacenamiento seguros respetando las restricciones, **usar PostgreSQL en la instancia Ubuntu separada**, no limitar o reconfigurar el PostgreSQL de Soporte IT.

## Runtime Node24, TLS y secretos

El backend requiere Node>=22 y se revisó como candidato portable a24; los tests locales no acreditan ejecución nativa. No instalar ni actualizar Node/npm globales del servidor para este proyecto: podrían afectar a Soporte IT. Se propone runtime Node24 x64 exclusivo, oficial y con SHA/procedencia aprobados, bajo runtimes/VERSION; node-current selecciona solo esa copia. La versión debe probarse antes; registrar checksum/versión y revisar librerías del SO necesarias. No copiar ejecutables ni secretos del puesto de desarrollo ni usar NVM en home con ProtectHome.

Se reutilizan environment.js, runtime.js y entry.js existentes, aunque estén en windows-service. El archivo de entorno privado mantiene NODE_ENV=production, HOST127.0.0.1, PORT8443 y destino SQL exclusivo. TLS es obligatorio. NodeOptions heredadas vacías; el heap se fija en ExecStart. Se eliminan variables PGOPTIONS/PGSERVICE/PGPASSFILE/DATABASE_URL y overrides TLS heredados solo para estas unidades, sin cambiar el entorno global; los valores PG aprobados se cargan después desde el archivo privado. No hay cambios al backend funcional ni al frontend.

Generar AES32bytes y token nuevos para una instalación vacía; guardar en DB solo ciphertextGCM de credenciales y en configuración solo hash del token. Token en admin/operator.json, nunca frontend ni parámetros. Certificados corporativos frontend con DNS exclusivo y backend con SAN monitor-backend.internal/127.0.0.1 según CA aprobada. Nginx debe verificar CA/SAN del backend; no apagar TLS ni instalar una CA de laboratorio. Si se migra ciphertext existente, se transferirá la AES correspondiente solo después de autorizar el corte, cifrada y por canal separado; no regenerar una clave sobre datos existentes.

## Inicio inicial realmente deshabilitado

La instalación futura deja el servicio STOPPED y DISABLED: ni start ni enable por un instalador, ni timers de backup. Migraciones únicamente en la base nueva por el migrador; la migración009 ya deja globalfalse. No cambiar sucursales/DVR del sistema actual.

ExecStartPre primero verifica límites del kernel, luego commissioning-check.cjs. Con commissioning.json phase=empty exige base/rol correctos, globalfalse, inventario/credenciales/destinos vacíos, ninguna sucursal/dispositivo habilitado y ninguna lease activa. Ante configuración/SQL/migraciones inaccesibles se aborta antes de abrir HTTPS. El helper solo lee, no pausa ni corrige DB silenciosamente. La aprobación organizativa es aparte: installationApproved=false es constante del verificador; no editarla para "habilitar" nada.

En un corte futuro phase=paused_import permite inventario conservado con globalfalse y sin leases; phase=operational requiere referencia de aprobación root y conserva la reanudación persistente ya autorizada de etapas anteriores. No se pasa a esas fases ahora. El archivo es root-owned, no editable por Tauri. El gate comprueba arranque, no bloquea por sí solo cambios posteriores en la API.

Por eso el vhost inicial nginx-commissioning.conf.template limita /api/ a GET/HEAD/OPTIONS; no autoriza POST/PATCH/DELETE ni diagnósticos. Junto con el token bajo custodia y el filtro de red loopback evita activaciones desde clientes durante commissioning. El acceso administrativo normal se habilitaría después por un cambio explícito y revisado SOLO del vhost nuevo, no debilitando autenticación, CORS o SSRF. No asumir que estar disabled en systemd significa globalfalse en PostgreSQL: comprobar ambos.

## Cambios exactos previstos — no ejecutar ahora

| Origen preparado | Destino futuro / cambio |
|---|---|
| units/laplatamonitor.slice | /etc/systemd/system/laplatamonitor.slice; solo slice nueva |
| units/la-plata-it-monitor.service | /etc/systemd/system/la-plata-it-monitor.service; usuario nuevo exclusivo |
| units/la-plata-it-monitor-backup.service | unidad nueva MANUAL; sin timer/autostart |
| units/systemd-journald@...conf.template | renderizar en el drop-in SOLO de systemd-journald@la-plata-it-monitor.service |
| units/io-limits.conf.template | renderizar laplatamonitor.slice.d/20-io.conf con dispositivo aprobado |
| commissioning-check.cjs, check-limits.cjs, resource-policy.json | /opt/la-plata-it-monitor/tools, root-owned, versión/hashes registrados |
| backup.cjs, lib.cjs, health.cjs existentes revisados | tools del monitor, sin alterar sus copias de origen ni otros proyectos |
| commissioning.json.template | private/commissioning.json; fase empty y permisos protegidos |
| nginx-commissioning.conf.template | archivo y enlace nuevos de sitio, DNS y certificados exclusivos |
| SQL existentes01/02 + nuevos03/04 | SOLO la base/roles nuevos; ejecución DBA separada |
| paquete backend limpio y runtime aprobado | releases/ID y runtimes/VERSION; dos selectores locales root |

Debe aprobarse antes: usuario/grupo laplata-monitor sin home/login, volúmenes/cuotas/montajes, almacenamiento adicional y ACL exactas. No cambiar lpsupp, postgres, www-data ni permisos de carpetas de otras aplicaciones. Los files templates con APPROVED_.../MONITOR_FQDN no son instalables literalmente.

**No utilizar manage.cjs --apply de6.5.5 para esta propuesta.** Aquel instalador no incorpora slice, runtime separado, gates, volúmenes o drop-ins6.5.8. Sus funciones de empaquetado, checksum, pause, health y rollback son referencias reutilizables; falta integrar/revisar un instalador futuro tras decidir el destino. No se genera ahora un nuevo ZIP instalable que aparente aprobación. Los ZIP655/656 permanecen intactos y el segundo no se ejecutará en producción.

## Gates de autorización y fases futuras

1. **Decisión de alojamiento y capacidad.** Responsable de Soporte IT + DBA + infraestructura. Obtener24–72h de CPU, steal, MemoryAvailable, swap, disco/latencia, slots y WAL sin volcar consultas/credenciales. Margen propuesto: mínimo1,5GiB realmente disponible, CPU de aplicaciones dentro del presupuesto acordado y almacenamiento reservado completo con20% de reserva del SO. Son umbrales de revisión, no garantías universales. Si no se acredita margen/aislamiento de PG, instanciaUbuntu separada.
2. **Compatibilidad nativa.** Validar Node24/PG16, systemd255/cgroups2/BPF, unidades y pipeline de backup en entorno Ubuntu controlado autorizado. Nunca laboratorio6.5.6 en el servidor compartido ni VMWindows. Sin evidencia nativa y resultados guardados, no aprobar instalación.
3. **Cambio escrito.** Autorizar usuario/carpeta/volúmenes, runtime y hashes, DNS/PKI, nueva base/roles y ventana. Inventario de nombres/rutas: si ya existen, no sobrescribir ni detener nada. Backups de configuración compartida bajo DBA/infra, no scripts que copien sus secretos al proyecto.
4. **Staging e instalación detenida.** Transferir solo release/productos aprobados mediante SSH con huella confirmada y SHA por canal independiente. Crear recursos nuevos, migrar únicamente base nueva y aplicar permisos/límites. Preparar servicios deshabilitados y vhost aún sin activar. No se ejecutan estos pasos ahora.
5. **Primer start separado.** Autorizar después de los pasos anteriores. Verificar unidades renderizadas antes de daemon-reload; un reload de metadatos no inicia servicios pero sigue siendo un cambio. Start únicamente del monitor, inicialmente vacío/globalfalse; no enable automático. Comprobar estado, TLS, SQL y límites reales.
6. **Vhost y cliente.** Validar nueva configuración, todos los sitios con nginx -t y certificados antes de reload autorizado del Nginx compartido. No restart. Comprobar que los sitios existentes y puerto3000 conservan comportamiento; retirar solo el vhost nuevo si falla. Primer acceso solo consulta.
7. **Aceptación.** Mantener globalfalse, sin DVR y sin cambios al origen22. No probar caída del PG compartido, OOM ni reboot del servidor. Recuperación/arranque sin sesión y pruebas destructivas requieren entorno separado o una ventana posterior explícita. Enable de la unidad solo cuando se autorice su permanencia; activar monitoreo es otra autorización, no parte de esta etapa.

## Pruebas mínimas y comandos de lectura preparados

En el puesto de trabajo, estos comandos solo revisan propuestas y pruebas locales:

```powershell
node deployment/linux/production-658/check-limits.cjs proposal
node --test backend/test/linux-production-plan.test.js
npm run test:linux
```

Después de instalación/start AUTORIZADOS, las siguientes son comprobaciones de lectura; **no ejecutarlas ahora**:

```bash
NODE=/opt/la-plata-it-monitor/node-current/bin/node
"$NODE" --version
systemctl show la-plata-it-monitor.service -p ActiveState -p SubState -p User -p Group -p Slice -p ControlGroup
"$NODE" /opt/la-plata-it-monitor/tools/check-limits.cjs live
sudo "$NODE" /opt/la-plata-it-monitor/tools/health.cjs
```

Health usa token desde archivo y CA explícita, no argumentos secretos. Exigir HTTP200, ready=true y scheduler disabled/paused. No llamar POSTdiagnostics, recordings, discovery ni activación. Verificar loopback8443 y ninguna escucha nueva en3000. El smoke SQL04, con rol runtime, es una transacción readonly con rechazo previo de base/rol incorrectos: flags de privilegios, globalfalse, inventario vacío y límites deben ser correctos; no consulta contraseñas ni el contenido de otras bases.

El verificador live lee cgroups reales de las cuatro unidades, no solo systemctl show de valores configurados. Un backup detenido no tiene cgroup: aparecerá como no verificado; no iniciarlo solo para conseguir un resultado verde sin autorización. Auditar su presupuesto durante un backup autorizado de la base nueva. self/self-backup verifican slice, proceso propio y journal antes de continuar. La herramienta nunca emite aprobación de producción aunque todos los números pasen. Comprobar además io.max, pertenencia al dispositivo real, filtros BPF adjuntos/efectivos y cuotas/montajes; no se infiere enforcement de un archivo .service.

Para reinicio del servicio en la aceptación solo se operaría la unidad nueva con globalfalse; no modificar Soporte IT ni detener PG. Funcionamiento sin sesión SSH: la unidad systemd no depende del cliente, pero demostrarlo con start/enable/logoff queda para aprobación futura. NativeNode24 no está probado por correr los tests de este puesto Windows.

## Backups, retención y restauración

Se reutiliza el flujo pg_dump16→OpenSSL CMS del código existente, con rol SQLbackup separado y un servicio manual limitado por slice/CPU/memoria/procesos y RuntimeMaxSec1800 (Type=exec, no oneshot). El límite duro mata el grupo si se excede; no garantiza que un dump grande quepa en30min. El rol de backup tiene default statement_timeout900s, pero pg_dump16 desactiva en su sesión statement_timeout, lock_timeout e idle-in-transaction. No tratar esos defaults como un límite efectivo del dump. RuntimeMaxSec1800 limita el árbol cliente, no al backend PostgreSQL compartido ni su WAL. El bloqueo/tiempo del servidor requiere un control DBA adicional validado o el clúster separado; medir con I/O/CPU propuestos y datos representativos. Si no cabe, no quitar límites sobre el servidor compartido: revisar ventana/capacidad o usar la instancia separada.

El helper actual exige root: por eso esta propuesta de mantenimiento usa root, capacidades vacías, filesystem readonly, escritura solo al volumen de backup y acceso denegado a private/operator/migration. No es la cuenta permanente del backend. No automatizar ni darlo por aprobado sin revisión de permisos y pruebas; una futura cuenta de backup distinta exige adaptar de forma controlada el helper, no abrir permisos a secretos. No instalar perfiles de restore de laboratorio ni claves privadas de recuperación en producción por defecto.

Política propuesta: RPO24h, objetivoRTO4h por medir; retención externa cifrada7diarios/4semanales/3mensuales. Localmente conservar como máximo una copia completa verificada ANTES de escribir la siguiente; al finalizar pueden coexistir dos. Con20GiB y presupuesto8GiB de origen hay margen provisional para esa pareja, no para toda la retención. Transferir/verificar fuera del host y aplicar limpieza aprobada de copias antes de una tercera; el helper no borra nada automáticamente. Rechazar un backup si no hay espacio para dump completo más reserva. No confiar en compresión para aprobar capacidad.

Verificar SHA contra un catálogo protegido fuera del archivo; CMS del helper cifra pero no firma al emisor. AES/versiones y claves de descifrado se custodian por canal separado: el dump de ciphertext no basta. Restaurar primero en una instanciaUbuntu separada, base nueva vacía, sin DVR ni monitoreo. No restaurar encima de una base existente ni usar --clean contra el clúster compartido. Cotejar historia/checks/incidencias/canales/notificaciones y decrypt con AES correspondiente; conservar IDs para AAD. No afirmarRTO ni respaldo válido hasta medir y documentar restauración completa.

## Actualización, rollback y corte

- Versiones inmutables y manifiestos con ID de app, runtime Node, configuración y schemaHash; mantener anterior. No actualizar Node/npm del SO ni usar npm install en producción. Binario propio solo de fuente oficial aprobada, con rollback independiente de Soporte IT.
- Antes de actualización: backup/restore válidos, pausa global por API y drenaje, stop SOLO del nuevo monitor y de su backup si está activo. Cambiar current/node-current mientras ambos están detenidos, validar pareja y hashes, start posterior autorizado y smoke con globalfalse. No existen dos selectores atómicos juntos: registrar estado y no arrancar a medio cambio.
- Rollback de app/runtime solo con esquema compatible. No downgrade automático de DB ni restaurar datos antiguos sobre historia nueva. Si cambia schemaHash, plan DBA específico y probado. No modificar AES/destinos/habilitaciones para hacer pasar la prueba. Conservar DB/historial/secretos al revertir código.
- Rollback inicial: parar SOLO las unidades nuevas identificadas por manifiesto, mantenerlas disabled y retirar SOLO el sitio nuevo tras nginx -t/reload autorizado. No DROP DATABASE, borrar usuarios, volúmenes, logs ni claves automáticamente; no deshacer cambios del sitio de tickets. Mantener el origen22 operativo durante commissioning vacío.
- Migración futura: operador del origen confirma pausa global, drenaje y ausencia de leases, detiene/deshabilita su proceso exacto; backup final con globalfalse y transferencia cifrada de AES autorizada. Restaurar SOLO en la nueva base, reaplicar ACL y límites. phase=paused_import acepta datos pero no activa. Comprobar historia, claves e identidad antes del cambio de cliente/DNS.
- La liberación operational, red de destinos aprobados y escrituras en el vhost requieren aprobación posterior y auditoría root. La activación global usa la confirmación administrativa existente. Los locks protegen una misma DB, no dos copias activas: nunca reactivar el origen y el destino simultáneamente. Si el destino ya escribió datos, reconciliar con DBA antes de volver, no arrancar una copia obsoleta.

## Evidencia y archivos de esta preparación

Las propuestas incluyen unidades/slice/drop-ins, Nginx de commissioning, roles/límites/smokeSQL, config de fase, verificador readonly y guard de arranque. No hay cambios en backend/src, frontend, migraciones existentes, .env ni secretos. No se ejecutó el laboratorio ni se consultó el candidato. Los scripts anteriores y ZIP655/656 quedan intactos; no constituyen una aprobación para instalarlos.

Se agregaron pruebas locales del verificador y guard, y una integración de SQL en una base nueva de clúster temporal independiente: permisos runtime/backup, límites de rol/base y smoke readonly. Las pruebas del kernel real, Node24/PG16 y el servicio propuesto siguen pendientes. Ver VALIDACION-658.md para resultados finales. No se publica ni hace push.

Fuentes técnicas: [systemd255 recursos](https://www.freedesktop.org/software/systemd/man/255/systemd.resource-control.html), [systemd255 RuntimeMaxSec](https://www.freedesktop.org/software/systemd/man/255/systemd.service.html), [ALTERROLE16](https://www.postgresql.org/docs/16/sql-alterrole.html), [setup de pg_dump16](https://raw.githubusercontent.com/postgres/postgres/REL_16_STABLE/src/bin/pg_dump/pg_dump.c), [tablespaces16 y sus riesgos](https://www.postgresql.org/docs/16/manage-ag-tablespaces.html), [Nginx limit_except](https://nginx.org/en/docs/http/ngx_http_core_module.html#limit_except). Los valores del plan no son reservas ni garantías de capacidad; el dictamen actual sigue siendo instanciaUbuntu separada.

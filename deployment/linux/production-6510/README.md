# Etapa 6.5.10 — paquete Ubuntu para revisión previa a instalación

**Preparado localmente. No instalar ni activar todavía.** El usuario confirma Ubuntu 24.04 x64, Node 24.18.1/npm 11.16.0, PostgreSQL 16.15 y Nginx activos; Soporte IT y sus dos sitios detenidos/deshabilitados, con código, bases y respaldos conservados. No se verifica ni altera ese estado por SSH durante esta etapa. Las advertencias históricas 6.5.5–6.5.8 describen su contexto original; este documento registra el contexto nuevo sin reescribirlas.

## Dictamen

El backend es candidato compatible: ESM, Node >=22, módulos JavaScript y dependencias de producción instaladas offline desde package-lock con `--ignore-scripts`. El verificador rechaza dependencias con scripts de instalación, restricciones de plataforma o binarios nativos, así como secretos/ejecutables del puesto. Esto no acredita ejecución nativa de Node 24/Ubuntu 24/PostgreSQL 16: esa prueba sigue pendiente en un Ubuntu independiente, con DVR simulados y PostgreSQL temporal. No ejecutar el laboratorio 6.5.6 en este servidor.

**Paquete apto para transferencia y revisión de integridad; instalación bloqueada por capacidad y validación pendiente.** Deshabilitar Soporte libera su proceso, pero conserva su disco, datos, respaldos y el PostgreSQL compartido. No reducir protecciones ni borrar archivos para hacer caber el diseño.

## Contenido y procedencia

El builder nuevo `backend/scripts/build-linux-6510.cjs` reutiliza `buildRelease` sin modificarlo. Instala dependencias de producción en una salida nueva con npm offline, no copia node_modules operativos. Exige URLs HTTPS del registro npm oficial e integridad SHA-512 del lock; no descarga Node ni binarios Linux. No se entrega npm como requisito runtime del servicio.

- `release/`: backend, script original de migraciones, SQL originales y dependencias de producción. Sin `.env`, frontend/Tauri, tests/fixtures, certificados, AES, contraseñas ni tokens.
- `linux/`: herramientas revisadas lib/migrate/health/backup y plantillas exclusivas; propuestas 6.5.8 de cgroups, commissioning, Nginx y SQL. Incluye este procedimiento y verificador offline.
- No incluye laboratorio, auditorías de retiro, WinSW, SSH privado, el instalador `manage.cjs` 6.5.5 ni su unidad/vhost anteriores. Se evita ejecutar accidentalmente un instalador que no aplica las protecciones 6.5.8.
- `manifest.json`: hashes SHA-256 de todos los archivos y del esquema; `deploymentStage=6.5.10`, `installationApproved=false`, `monitoringEnabled=false`, `nativeValidation=pending`. `stage=6.5.5` identifica el formato del manifiesto conservado para reutilizar el verificador, no una aprobación del instalador anterior.

SHA externo del ZIP aprobado por canal separado es la referencia de transferencia. El manifiesto detecta alteraciones, pero un atacante que pueda reemplazar el paquete y el hash no queda detenido por autoverificación. No se afirma certificación criptográfica de ausencia de cualquier secreto: la exclusión usa fuentes permitidas, instalación limpia, igualdad con originales y reglas de contenido; una revisión humana del origen continúa siendo necesaria.

## Arquitectura y límites preservados

Tauri independiente → DNS exclusivo/HTTPS 443 en un nuevo vhost → HTTPS `127.0.0.1:8443` con CA/SAN verificados → servicio `la-plata-it-monitor.service` → base nueva `laplata_monitor_prod`. Nunca utilizar ni migrar `lp_soporte`, su restauración o `laplata_it_monitor` del monitor actual.

Se conservan las unidades 6.5.8 sin relajarlas: usuario sin login `laplata-monitor`, código root-owned, sin capacidad de escribir releases o secretos, filesystem protegido, red inicial solo loopback, SIGTERM/cierre de 60 s frente al deadline backend de 45 s, restart on-failure cada 30 s y tres intentos en 300 s. El runtime Node 24 dedicado se selecciona por `/opt/la-plata-it-monitor/node-current`; no se actualiza Node global ni se usa NVM de un usuario. El binario oficial y sus librerías/hash deben aprobarse antes de aprovisionarlo.

| Ámbito | CPU máxima (porcentaje de una CPU) | RAM high / máxima | Tareas |
|---|---|---|---|
| Slice agregada | 50% | 512 / 768 MiB | 192 |
| Backend | 25% | 256 / 512 MiB | 128 |
| Journal propio | 5% | 32 / 64 MiB | 16 |
| Backup manual | 15% | 128 / 192 MiB | 32 |

Swap máximo cero. I/O propuesto 20 MiB/s lectura, 10 MiB/s escritura, 500/250 IOPS, pendiente del dispositivo real y evidencia del kernel. No adivinar `/dev/sda`. CPUQuota=50% es media CPU, no la mitad de todas las CPU del host. Cgroups/BPF, filtros de socket/IP, mounts e I/O deben verificarse realmente; no basta validar la sintaxis. PostgreSQL y Nginx compartidos están fuera de estos límites, incluso con Soporte detenido. Un filtro de loopback en commissioning impide consultar DVR; no se amplía en esta etapa.

## Rutas, permisos y almacenamiento

| Ruta exclusiva | Permisos / uso | Presupuesto 6.5.8 |
|---|---|---|
| `/opt/la-plata-it-monitor` | root:root, directorios 0755; release/Node/tools sin escritura runtime | 2 GiB |
| `/etc/la-plata-it-monitor/private` | root:laplata-monitor 0750, archivos 0640 | Configuración, AES/TLS |
| `/etc/la-plata-it-monitor/admin` | root:root 0700, archivos 0600 | Tokens y perfiles DBA/backup |
| `/var/log/la-plata-it-monitor` | journal propio y nginx separado, permisos específicos root/adm | 1 GiB |
| `/var/backups/la-plata-it-monitor` | root:root 0700, copias cifradas 0600 | 20 GiB |
| Objetos PostgreSQL nuevos | Solo roles del monitor; no chown de directorios PG a la app | 8 GiB |

Son **31 GiB antes de WAL/temporales/reserva del SO**, frente a aproximadamente 28 GB disponibles informados (si son GB decimales, unos 26,1 GiB). No caben los presupuestos actuales. Falta capacidad adicional o un diseño alternativo formalmente revisado que conserve respaldo externo, capacidad de restauración y límites efectivos. No se crea una cuota ficticia, no se quitan AssertPathIsMountPoint y no se remonta almacenamiento de Soporte.

Journal conserva 200 MiB/14 días dentro de su volumen, con namespace exclusivo. Log Nginx independiente con plantilla de rotación 14 copias/10 MiB; copytruncate puede perder líneas y su tamaño no es una cuota dura. Backups cifrados CMS y catálogo/hash; retención y número de copias dependen del tamaño medido, no se borra automáticamente ninguna copia. AES, claves de descifrado y roles/configuración necesitan custodia separada para una recuperación completa.

No se añade purga de historial. 65 DVR cada 15 minutos generan 6.240 diagnósticos/día, cada uno con varias filas/índices/TOAST; medir tamaño por ciclo y proyección con margen. Propuesta de operación: revisión al 70%, pausa administrativa explícita al 85% o pérdida de reserva; no son tareas instaladas. No activar sin responsables, proyección, backup y restauración aprobados.

## SQL e inicio vacío

Reutilizar `linux/postgresql/01-create.sql`, `02-policy.sql` y `production-658/postgresql/03-role-limits.sql`, `04-smoke-runtime.sql`. La creación aborta por colisión de nombres. Owner NOLOGIN; migrator/admin NOINHERIT con SET ROLE explícito; runtime sin DDL/DELETE y sin ledger de migraciones; backup solo lectura. Conexiones runtime 5, backup 1, migrator 1, admin 2; base 12. Estos límites/defaults de sesión no son cuotas de CPU/RAM/WAL de PostgreSQL.

El DBA debe revisar además ACL PUBLIC y autenticación del clúster: no suponer que crear una base exclusiva elimina accesos heredados a otras bases. No modificar bases/roles de Soporte ni pg_hba global sin una autorización aparte. Contraseñas distintas por `\password` o gestor protegido, nunca literales/argumentos.

La migración 009 existente deja global false. Commissioning `empty` exige inventario, credenciales y destinos vacíos, sucursales y equipos deshabilitados y ninguna lease; si falla DB/identidad/configuración, aborta antes de abrir HTTPS. Se conserva bloqueo API de escrituras del vhost inicial y permisos ISAPI vacíos. El servicio se instala detenido y deshabilitado; no hay enable/start ni timers ejecutados por el paquete. No se importa la instancia actual ni su AES en esta etapa.

## Bloqueos que deben cerrarse

1. Ampliar o rediseñar almacenamiento formalmente: 31 GiB + WAL/temporales/reserva y conservación de Soporte. Confirmar capacidad y aislamiento de PostgreSQL compartido, CPU/RAM actuales y dispositivos/volúmenes.
2. Validación nativa Ubuntu24/Node24/PG16, unit/cgroups/BPF/I/O y restauración funcional externa, con datos ficticios. Las pruebas locales Windows no la sustituyen.
3. DNS/FQDN del monitor, certificado frontend confiable para Tauri, CA y leaf backend con SAN `monitor-backend.internal`/loopback, custodia y renovación. No se eligió un dominio arbitrario ni reutilizan certificados de Soporte.
4. Runtime Node24 x64 aprobado (hash, procedencia, librerías, ruta dedicada), usuario/volúmenes/permisos/drop-ins revisados; evitar colisiones y staging escribible por terceros.
5. Autorización de instalación separada. No confundir la aprobación para preparar/transferir el paquete con permiso de crear usuarios, bases, mounts, unidades o vhost.

Los comandos por fase, salud y reversión están en `INSTALLATION.md`. Este paquete es una entrega de preparación verificable, no un instalador automático listo para aplicar. No hay cambios operativos que revertir hoy.
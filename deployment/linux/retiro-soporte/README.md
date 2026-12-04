# Plan de retiro reversible de Soporte IT

## Estado y autorización

**PLAN PREPARADO; RETIRO NO EJECUTADO.** El usuario informó que Soporte IT no se utiliza por ahora y autorizó preparar una baja reversible, sin cambios ni borrados. No es autorización para eliminar datos, detener servicios, modificar Nginx/PostgreSQL o instalar el monitor. La ejecución futura requiere respaldo/restauración comprobados y una autorización específica de la ventana.

Servidor objetivo identificado en auditorías anteriores: lpsupp@10.0.111.140, Ubuntu24.04. No se hizo una nueva conexión SSH durante esta preparación. No se ejecutará el laboratorio6.5.6 en producción ni se utilizará la VM Windows. El monitor operativo de sucursal22 continúa fuera del alcance.

## Componentes identificados y alcance

| Componente | Evidencia anterior | Tratamiento propuesto |
|---|---|---|
| lp-soporte-backend.service | Node.js, server.js, loopback3000, administrado por systemd | Conservar unidad/código/configuración; detener y deshabilitar solo después de aprobar respaldo y retiro |
| soporteit.laplata.com.py | Vhost HTTP/HTTPS, proxy hacia3000 y contenido estático configurado | Mantenimiento controlado; conservar original y TLS |
| ticket.laplata.com.py | Otro vhost hacia el mismo backend3000, con contenido estático | Mismo tratamiento; confirmar que también está sin uso |
| nginx.service | Servidor compartido80/443 | Conservar funcionando; cambio limitado a los sitios de Soporte con reload autorizado |
| postgresql@16-main.service | PostgreSQL16.15 en loopback5432 | Conservar; no detener, reinstalar, vaciar ni borrar sus bases |
| Base(s), roles y adjuntos de Soporte | Nombres/rutas/dependencias todavía NO confirmados | Inventario y respaldo específico antes de cualquier intervención |
| Monitor existente de sucursal22 | Servicio/ruta/conexión efectiva por confirmar con su operador | No detener ni modificar; verificar que no depende de un componente que se retire |

Son datos de la auditoría previa, no una medición actual ni una prueba de ausencia de consumidores. No inventar el nombre de la base ni asumir que es laplata_it_monitor: ese nombre se ha utilizado para el monitor. No desactivar PostgreSQL por considerar que pertenece únicamente a Soporte IT.

## Resultado buscado

- Soporte IT permanece recuperable con sus históricos, usuarios, adjuntos y configuración.
- El proceso Node de Soporte deja de consumir recursos y no vuelve a arrancar por un timer u otro supervisor.
- Sus dominios no exponen la aplicación ni los adjuntos y no sirven accidentalmente el monitor como default de Nginx.
- PostgreSQL, Nginx, certificados compartidos y el monitor22 siguen disponibles según su estado autorizado.
- Se vuelve a evaluar la capacidad real antes de decidir si este host puede alojar el monitor. La baja no constituye una aprobación automática del plan6.5.8.

Conservar datos en disco no libera ese espacio; generar respaldos locales puede consumir más. Se prioriza una copia cifrada fuera del servidor. No se presupuestará espacio liberado por una eliminación que no está autorizada.

## Fase0 — inventario actual, solo lectura y con autorización posterior

Responsables: dueño de Soporte IT, administrador Ubuntu, DBA y custodio del respaldo. Confirmar ambos dominios sin uso, integraciones/API, trabajos programados, sesiones y dependencias del monitor22. No basarse solo en que no hay usuarios conectados en ese momento.

Capturar en un expediente privado el estado original active/substate/unit-file-state, fragmento y drop-ins, usuario/grupo, WorkingDirectory, triggers/dependencias; rutas reales del entry, runtime, estáticos, adjuntos y certificados. La auditoría anterior solo conservó etiquetas de directorios y no identifica todas esas rutas.

Comandos de lectura propuestos para esa futura fase, sin incluir valores de Environment ni argumentos de proceso:

```bash
systemctl show lp-soporte-backend.service -p ActiveState -p SubState -p UnitFileState -p FragmentPath -p DropInPaths -p User -p Group -p WorkingDirectory -p Triggers -p TriggeredBy -p Requires -p Wants
systemctl is-enabled lp-soporte-backend.service
ss -ltn '( sport = :80 or sport = :443 or sport = :3000 or sport = :5432 )'
```

Registrar tipo de archivo, enlace y destino resuelto de los dos entries de sites-enabled: no asumir que son symlinks. Revisar únicamente las directivas necesarias de sus vhosts, sin publicar claves, URLs con credenciales ni nginx -T completo. Identificar mecanismos de renovación TLS/ACME y default_server; no deshabilitar Certbot ni timers compartidos.

DBA identifica la(s) base(s) efectiva(s), roles exclusivos/compartidos, versión, extensiones, propietarios, ACL, tamaño y conexiones/dependencias. No volcar datos ni pg_authid a la conversación. Las credenciales se manejan interactivamente o por archivos corporativos protegidos, nunca como parámetros/historial. El expediente privado conserva referencias, no se copian secretos al proyecto.

**Gate:** si una ruta/base/consumidor/trigger no está identificado o comparte uso con el monitor22, detenerse y resolverlo antes de preparar comandos de desactivación.

## Fase1 — respaldo inicial y restauración verificada

Antes de tocar servicios, obtener un respaldo inicial consistente de cada base de Soporte confirmada, con pg_dump16 en formato custom y destino explícito. No ejecutar pg_dumpall ni respaldar todo el clúster compartido por comodidad. pg_dump cubre una base y sus objetos, no adjuntos externos ni todos los roles/configuraciones del clúster.

El DBA preserva propietarios/ACL y la definición necesaria de roles exclusivos mediante un expediente protegido, sin publicar contraseñas ni exportar hashes globales de otros usuarios. Identificar extensiones y versiones para reproducir el entorno de recuperación.

Inventario de respaldo:

- Base(s) de Soporte: esquema, datos, secuencias, historial y objetos necesarios.
- Aplicación, lock/dependencias recuperables, binario/versiones, estáticos y archivos subidos; no afirmar que todo reside en WorkingDirectory.
- Unidad y drop-ins, estado de habilitación, enlaces de arranque, entradas Nginx y sus destinos originales, renovación TLS y metadatos de permisos/UID/GID.
- Configuración sensible, certificados y secretos bajo custodia separada del propietario, cifrada y autorizada. No transferirlos al repositorio, frontend o configuración del monitor. Si no se autoriza su resguardo recuperable, el respaldo no se declara completo.
- Manifiesto de archivos/tamaños/hashes, fechaUTC, origen, herramienta, alcance y responsable. Hash cotejado también contra un catálogo externo protegido.

Cifrar antes de almacenar fuera del host; conservar al menos una copia externa y comprobar que el custodio puede recuperarla. No dejar dumps/configuraciones privados sin cifrar en carpetas públicas, /tmp compartido, descargas o el repositorio. No reutilizar secretos/AES del monitor para esta operación.

**No utilizar deployment/linux/backup.cjs para Soporte IT:** está restringido a laplata_monitor_prod y no respalda automáticamente las bases de tickets. El procedimiento específico se completa una vez identificadas las bases y el destinatario, con autorización DBA. No se entrega un comando con un nombre de base supuesto.

Restaurar en un entorno PostgreSQL16 independiente aprobado, en una base nueva, sin sobrescribir el servidor actual. No usar la VM Windows ni el laboratorio6.5.6 en producción. Comprobar conteos y relaciones del historial, usuarios/roles necesarios, secuencias, adjuntos y checksums. Si se prueba la aplicación restaurada, usar red/configuración de pruebas sin integraciones reales ni DVR, y comprobar acceso/adjuntos con autorización del dueño. No restaurar archivos encima de / ni de otro proyecto; validar permisos/UID/GID en el destino aislado.

**Gate:** el dueño y DBA firman restauración real exitosa y custodia de claves. Un dump legible, pg_restore --list o un SHA correcto por sí solos no acreditan recuperación funcional. Si no hay entorno de restauración disponible, el retiro sigue pendiente.

## Fase2 — ventana autorizada y respaldo final coherente

1. Aprobar ventana, responsables, tiempo máximo y reversión. Registrar el estado actual inmediatamente antes del cambio. Confirmar que sigue siendo el mismo servicio y que el monitor22 no utiliza ese proceso ni sus tareas.
2. Preparar configuración de mantenimiento solo para soporteit y ticket, conservando referencias TLS válidas y originales fuera de los includes activos. Debe responder503 y dejar de publicar proxy, root/alias y adjuntos de la aplicación. Preservar exclusivamente la validación ACME aprobada si es necesaria para renovar certificados; no detener renovación compartida.
3. Validar esa configuración y el conjunto de Nginx antes de un reload autorizado. No restart ni stop global de Nginx. Si no se puede separar del resto, no aplicar el cambio.
4. Pausar únicamente jobs/consumidores exclusivos de Soporte identificados. Los timers compartidos se preservan. Detener solo lp-soporte-backend.service después de confirmar identidad y gate de respaldo inicial; no pkill/node ni detener PostgreSQL.
5. Con escritores de Soporte detenidos, generar respaldo final de base y adjuntos de la misma ventana. La consistencia de pg_dump no sincroniza por sí sola una carpeta externa cambiante. Verificar hashes y copia externa; comprobar la restauración final según el procedimiento aprobado antes de cerrar definitivamente la ventana.
6. Si el respaldo final o su validación fallan, restaurar configuración/estado anterior del servicio y sitios según la fase de reversión. No continuar para "liberar recursos" a costa de una copia incompleta.

Este plan describe acciones futuras; ninguna se ejecutó en esta preparación. No contiene un script que las aplique.

## Fase3 — baja reversible

Tras cumplir los gates y la autorización específica:

- Mantener detenido el backend de Soporte y deshabilitar su arranque solo si estaba habilitado. Registrar exactamente qué enlaces/estado cambiaron; enabled-runtime, linked, static o masked requieren su caso particular, no enable/disable indiscriminado. No enmascarar ni borrar la unidad de forma predeterminada.
- Comprobar que ningún trigger o supervisor lo reinicia; si lo hace, identificarlo, no matar el proceso repetidamente. Desactivar solo los mecanismos exclusivos documentados.
- Conservar código, unidad, drop-ins, dependencias/runtime y configuración en sus rutas y permisos originales. No renombrar árboles ni reasignar archivos a laplata-monitor.
- Conservar bases, roles, adjuntos y secretos bajo su custodia actual. No DROP/TRUNCATE, cambio de contraseñas, NOLOGIN, borrado de usuarios ni de directorios PostgreSQL. Nunca borrar pg_wal o archivos de data para recuperar espacio.
- Mantener los sitios en mantenimiento o desactivados mediante un diseño Nginx aprobado y reversible, con originales conservados. Retirar solo un symlink si se confirmó que es tal; si es un archivo regular, no usar unlink ni sobrescribirlo sin resguardo y procedimiento específico.
- Confirmar DNS/default-server: al desaparecer un server_name, Nginx puede enviar la petición al sitio por defecto. Los dominios de Soporte no deben terminar sirviendo el monitor. Revisar HTTP y HTTPS/SNI, contenido estático y renovación de certificados.
- No modificar DNS, certificados o reglas de firewall como efectos secundarios. Cualquier cambio de esos ámbitos es una autorización separada.

No se incluyen comandos ejecutables de stop/disable/reload hasta completar inventario y acta. Esto evita aplicar una baja sobre identidades, estados o rutas supuestos.

## Validaciones de aceptación

- lp-soporte-backend.service queda inactive sin reinicios inesperados; su estado de boot es el aprobado y documentado.
- El puerto3000 no tiene listener de Soporte; si aparece otro proceso, no detenerlo sin identificarlo. La ausencia de ese listener no prueba por sí sola toda la baja.
- Ambos dominios responden según mantenimiento aprobado, sin aplicación/adjuntos, sin redirección al monitor ni exposición por default_server. No hacer pruebas con cuentas o datos privados en logs públicos.
- nginx.service y PostgreSQL16 conservan disponibilidad y se verifica cualquier otra aplicación detectada en inventario.
- El operador del monitor22 confirma continuidad por sus métricas/estado existentes, sin disparar nuevas consultas DVR desde esta tarea.
- Respaldo final externo/restaurable, originales y secretos bajo custodia, acta con hashes y cambios lista para revertir.
- Medición de CPU/RAM/disk antes/después y observación de jobs según la ventana acordada. No reiniciar el servidor para probar autostart sin autorización adicional.

## Reversión

Si una validación falla o el dueño requiere recuperar Soporte:

1. Verificar si el monitor llegó a instalarse/activarse en una fase posterior. No modificarlo ni alterar sus datos para revertir Soporte sin un plan coordinado; si hay conflicto de recursos, no arrancar ambos a ciegas. Este retiro no instala el monitor.
2. Comprobar que código, datos, adjuntos, unidad, runtime, secretos y sus permisos originales siguen íntegros. En la baja prevista no se alteran las bases, por lo que no se restaura un dump sobre ellas.
3. Reconstruir exactamente enlaces y archivos activados de Nginx a partir del inventario; conservar una copia de mantenimiento antes de retirarla. Ejecutar la validación de configuración antes de un reload autorizado. No tocar un vhost del monitor u otras aplicaciones.
4. Recuperar el estado de habilitación que realmente tenía la unidad y solo sus triggers modificados. Arrancar únicamente el servicio de Soporte con su configuración original, después de validar sus dependencias. No usar start --all, wildcard ni reiniciar PostgreSQL.
5. Comprobar listener3000, rutas de aplicación y adjuntos mediante acceso controlado, TLS y datos/historial según el dueño. Confirmar que la reversión no afectó al monitor22.
6. Si existen cambios inesperados de datos o una falla de disco, detener la recuperación automática y aplicar el procedimiento DBA de restauración desde la copia final verificada. No sobrescribir una base que haya recibido datos nuevos.

Registrar hora, motivo, cambios y resultado en el acta. La recuperación por reversión de configuración y una restauración por desastre son procedimientos diferentes; ambos necesitan evidencia previa.

## Conservación y nueva decisión de capacidad

Propuesta para el dueño: conservar al menos30días antes de siquiera evaluar una eliminación permanente, ajustado a su política de historial. El plazo no programa un borrado ni sustituye autorización. No crear cron/timer de limpieza ni hacer housekeeping automático de datos de Soporte.

Tras la baja, medir los recursos actuales. Es esperable liberar recursos del Node detenido; PostgreSQL conserva sus bases y puede continuar mantenimiento/autovacuum. Tampoco desaparecen otros consumidores ni se reduce necesariamente el WAL acumulado de inmediato. No afirmar que el servidor ya quedó exclusivo ni que hay disco suficiente sin comprobarlo.

El plan6.5.8 sigue condicionado a compatibilidad nativa y límites efectivos, almacenamiento y backups. Sus31GiB propuestos no incluyen WAL/temporales/reserva; conservar las bases antiguas mantiene ocupación. Si no alcanza, ampliar recursos o usar una instancia Ubuntu separada. No debilitar cuotas ni borrar datos para cumplir el presupuesto sin una decisión nueva.

Una eliminación permanente, traslado de bases o modificación del servicio PostgreSQL requeriría otra autorización, restauración ya comprobada y evaluación de dependencias. No forma parte de esta baja reversible ni de la preparación actual.

## Entrega y verificaciones de esta preparación

Se crearon este plan y un acta/checklist sin secretos y se agregó un enlace al README del proyecto. No hubo cambios funcionales ni scripts destructivos; no corresponde ejecutar pruebas de aplicación por una modificación documental. Se verifican los archivos locales y sus enlaces y que los archivos protegidos anteriores permanezcan iguales. Los462 tests anteriores son evidencia histórica de6.5.8, no pruebas de esta baja ni una restauración de Soporte.

No se conectó al servidor, transfirieron archivos, copiaron secretos, detuvieron procesos, modificaron Nginx/PostgreSQL/usuarios, instalaron componentes ni se realizó push. No hay cambios operativos que revertir hoy.

Referencias: [pg_dump16](https://www.postgresql.org/docs/16/app-pgdump.html), [selección de vhosts y default Nginx](https://nginx.org/en/docs/http/request_processing.html), [estados y control de unidades systemd255](https://www.freedesktop.org/software/systemd/man/255/systemctl.html).

## Revisión 6.5.9

La validación actual, el alcance del inventario de solo lectura y sus límites se documentan en [VALIDACION-659.md](VALIDACION-659.md). Las afirmaciones de no conexión en las secciones anteriores describen la preparación original; no certifican un inventario nuevo. El retiro continúa sin autorizar hasta cerrar dependencias y acreditar una restauración funcional.

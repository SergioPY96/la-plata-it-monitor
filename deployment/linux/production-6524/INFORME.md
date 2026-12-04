# Etapa 6.5.24 — Operacion permanente del backend Ubuntu

Fecha: 04/11/2026. Servidor: 10.0.111.140. Acciones realizadas directamente por SSH como lpsupp, con elevacion limitada a los componentes propios del monitor. Huella SSH previamente aprobada y comprobacion estricta de known_hosts. Sin contrasenas en archivos o parametros. No se realizo push.

## Resultado y alcance

El backend piloto quedo **active/running y enabled**, con autorizacion de operacion **persistente, protegida y revocable**, sin vencimiento administrativo de 48 horas. HTTPS/PostgreSQL respondieron correctamente. Se probaron reinicio ordenado, revocacion con parada segura, rechazo por integridad alterada y recuperacion automatica del proceso. No se reinicio Ubuntu por tratarse de un servidor compartido.

**El monitoreo automatico real permanece desactivado.** Se conserva el perfil manual de un DVR de sucursal 65, sus restricciones SQL y el transporte blocked. No se habilitaron sucursales, dispositivos, destinos ISAPI o credenciales, ni se realizaron consultas a DVR reales. Esta etapa no convierte el piloto en una instalacion productiva de 65 sucursales.

## Cambios implementados directamente en Ubuntu

1. Ensayo previo con Node 24 y PostgreSQL 16 temporal, aislado del clúster operativo mediante directorio, credenciales ficticias, red privada y puerto 55425 dentro de ese namespace. Sin rutas externas ni listener 55425 en la red del host. Limpieza comprobada al finalizar.
2. Registro previo del estado SQL, configuraciones, rutas, nftables, recursos y hashes de respaldos. Copia root-only de cada archivo a reemplazar en `/opt/la-plata-it-monitor-pilot/validation-6524/rollback`, con inventario `ROLLBACK.json`.
3. Breve parada exclusivamente del backend piloto y guard.timer para actualizar coherentemente siete archivos propios: authorization.cjs, manual.cjs, guard.cjs, ensure-network.cjs, enlace modular profile/network.cjs, plantilla block.service y nueva backup.timer. Se actualizaron manifiesto y toolingHash: 909 archivos verificados; mismo release y schemaHash.
4. Instalacion del block.service propio actualizado y backup.timer propio. El bloqueo ahora detiene backend, guard.timer y las unidades de respaldo del piloto ante guardia fallida. Ningun servicio ajeno forma parte de la orden de parada. Unidades verificadas con systemd-analyze verify.
5. Conversion explicita de las dos politicas protegidas a version 2, eliminando expiresAt. Autorizacion root-only, UUID estable, revision, responsable, referencia y auditoria de intencion/confirmacion. Revision final 3, activa, despues de probar revocacion y reautorizacion.
6. Nuevo respaldo cifrado del piloto, con catalogo, limites originales y verificacion de hashes anteriores. Temporizador diario propio activo/habilitado.

No se modificaron el backend de aplicacion, frontend funcional, dependencias npm, migraciones, roles o permisos SQL. Se cotejaron roles/ACL de las otras bases, estado del piloto y cgroups de PostgreSQL. Soporte IT sigue inactive/disabled; PostgreSQL y Nginx siguen activos. No se alteraron SSH, rutas, Nginx, reglas nftables o configuracion de DVR.

## Autorizacion persistente y vigilancia

Identidad final: `8e87538d-7190-4cf1-b9e6-ed36b5f821b1`, revision 3; referencia `ETAPA_6.5.24_REACTIVACION_DESPUES_DE_REVOCACION_PROBADA`. Alcance exclusivo backend_service. No contiene expiresAt ni implica permiso para monitorear dispositivos. Las politicas temporales v1 anteriores siguen caducando y no se convierten silenciosamente.

La aprobacion queda vinculada por SHA-256 al manifiesto, configuracion critica, secretos, certificados y unidades propias. La guardia verifica todos los archivos desplegados y el vinculo antes de admitir funcionamiento. Un cambio critico requiere revision administrativa nueva con el backend detenido. El usuario del servicio y la aplicacion no pueden conceder autorizacion. El CLI root exige confirmacion literal y referencia, y registra seis eventos de auditoria en esta etapa: intencion/confirmacion para concesion, revocacion y reconcesion. El log tiene limite de 16 MiB; no se purga automaticamente.

Se mantienen guardia cada 60 segundos y atestacion maxima de 120 segundos, comprobaciones de TLS, clave AES, secretos, permisos, nftables, cgroups, SQL y almacenamiento. La revocacion real produjo parada y rechazo de arranque, sin listener 9443. La alteracion controlada de un archivo produjo deployment_integrity_mismatch y backend detenido. Se restauraron exactamente los bytes originales antes de recuperar el servicio. No se omitieron controles ni se reiniciaron limites de systemd para forzar arranques.

La autorizacion de transporte se mantiene separada: v2 exige una aprobacion especifica diferente para dvr65_transport, ligada al destino y evidencia; la concesion de operacion no la genera. No existe un canal cifrado aprobado al DVR65. Su diagnostico autenticado permanece bloqueado antes del transporte.

## Estado efectivo y recursos

| Componente | Estado final / comprobacion |
| --- | --- |
| Backend | active/running, enabled, PID 9215, PPID 1, sin terminal, usuario laplata-monitor |
| Recuperacion | Restart=on-failure, 30 s, limite 3 arranques/5 min; recuperacion medida 39,293 s |
| Guardia | servicio oneshot y timer activo; timer arrastrado por backend; atestacion ok sin advertencias |
| Red propia | network.service activo/habilitado; hash normalizado nft sin cambios; transporte blocked |
| HTTPS | solo 127.0.0.1:9443; CA/SAN/cadena verificados; CA no confiable y nombre incorrecto rechazados |
| PostgreSQL | laplata_monitor_pilot; global=false; 1 dispositivo, 0 habilitados, 0 sucursales habilitadas, 0 checks, 0 credenciales, 0 destinos, 0 leases |
| Slice agregada | CPU 50%, RAM alta 512 MiB/maxima 768 MiB, swap 0, 192 tareas |
| Backend | CPU 25%, RAM alta 256 MiB/maxima 512 MiB, swap 0, 128 tareas |
| I/O agregado | dispositivo 8:0: lectura 20.000.000 B/s, escritura 10.000.000 B/s, 500/250 IOPS; heredado por unidades; PostgreSQL sin cambios |
| Espacio | 69.077.639.168 bytes disponibles en la comprobacion; no se declaran cuotas duras de directorio |
| Aplicacion | panel abre sin inicio de sesion obligatorio; funciones administrativas protegidas; acceso probado mediante tunel SSH y HTTPS verificado |
| Monitoreo automatico | deshabilitado; sin diagnosticos reales ni busquedas automaticas de grabaciones |

El servicio ya estaba habilitado desde 6.5.23; se conservo su dependencia de red propia y guardia posterior a PostgreSQL. Se valido persistencia de la nueva autorizacion tras reiniciar el backend. El arranque completo de Ubuntu despues de esta actualizacion queda pendiente de una ventana autorizada; no se declara probado en esta etapa. El proceso final depende de PID 1 y no de la consola SSH, que se cerro al finalizar.

## Respaldos y custodia

Nuevo respaldo `20261104T185725914Z-3827e59e.dump.cms`, 76.371 bytes, SHA-256 `64cacc729d3b4c57e5f14d6f3622983857f284157af5ad254506fa9bb6e5ee49`, con catalogo. Tres copias cifradas en total. Las dos anteriores conservan exactamente sus hashes. No se eliminaron ni modificaron copias anteriores.

backup.timer activo/habilitado: diario a las 02:30, hora del servidor, desfase hasta 10 min y persistencia; proxima ejecucion observada 05/11/2026 02:35:20 Paraguay. Se conserva servicio acotado: 30 min, CPU 15%, RAM maxima 192 MiB, 32 tareas, archivo maximo 8 GiB y reserva minima 12 GiB. Se vigila el crecimiento de respaldos, logs, DB y WAL; no existe eliminacion automatica. Debe mantenerse espacio y retirar copias hacia un destino externo aprobado antes de llegar al umbral; no hay garantia de retencion ilimitada en el disco local.

La restauracion independiente satisfactoria del respaldo anterior esta documentada en 6.5.22; esta etapa comprueba su integridad y conserva el mecanismo, sin repetir una restauracion ni tocar bases existentes. La custodia externa entregada en 6.5.23 permanece en Documentos del responsable autorizado: se volvio a cotejar el hash del sobre cifrado y sus ACL protegidas, sin descifrarlo, copiar claves al repositorio o exportar token. Sigue pendiente firmar el verificador PowerShell conforme a la politica corporativa y conservar el contexto DPAPI; no se eludio la politica de ejecucion.

## Pruebas y evidencias

| Grupo | Aprobadas | Fallas / omisiones |
| --- | --- | --- |
| Suite completa backend con PostgreSQL temporal local | 392 | 0 / 0 |
| Suite escritorio e integracion local, incluido Edge | 136 | 0 / 0 |
| Integracion nativa Ubuntu/Node24/PG16 aislado | 105 | 0 / 0 |
| API/HTTPS real Ubuntu, token solo en memoria del servidor | 8 | 0 |
| Interfaz publica real Edge contra Ubuntu por tunel | 6 | 0 |

Las 105 pruebas nativas incluyen 65 sucursales, multiples DVR, diagnosticos individuales simulados, historial, dos trabajos concurrentes entre instancias, prevencion de duplicados, pausa/cancelacion, persistencia de control, incidencias/notificaciones y sondas livianas. Los fixtures usan credenciales ficticias y transportes inyectados. No se guardaron resultados simulados en la base piloto.

Pruebas adicionales de autorizacion: permanencia mas alla de 48 h y de anos mediante reloj inyectado en pruebas puras; revocacion; rechazo de identidad/politica invalida; separacion de transporte; integridad de archivos; cambios criticos; TLS invalido. En Ubuntu se verifico la politica actual contra una fecha posterior al antiguo vencimiento, sin modificar el reloj del sistema ni prolongar certificados.

Pruebas operativas reales: reinicio ordenado con nuevo PID y misma autorizacion; revocacion con parada y arranque denegado; rechazo por archivo alterado; recuperacion posterior; SIGKILL solo del proceso principal propio y recuperacion systemd en 39,293 s; health listo con SQL/TLS y programador deshabilitado. No se reiniciaron servicios ajenos.

Se corrigio el empaquetado Windows de entradas ZIP para usar rutas POSIX explicitas antes del ensayo. La salida del ensayo se conserva. La comparacion final se ajusto para permitir exactamente tres cambios previstos en unidades propias (block.service, backup.timer y su enlace de habilitacion); el resto de configuracion, rutas y nftables coincide con la linea base. Estos ajustes no afectaron las bases ni los servicios ajenos.

Evidencias root-only: `/opt/la-plata-it-monitor-pilot/validation-6524`. Exportacion local permitida en `evidence/server/`, 16 archivos cotejados por manifiesto; ZIP con 17 entradas incluido MANIFEST.json, SHA-256 `59d303413560ad7bfda9e2b3cf2ad3a431cf3f9b7136deea6e889f7e74c41a22`. Sin politicas privadas, claves, contrasenas ni tokens. Scripts de ejecucion unica conservados para auditoria: no reejecutar deploy sobre este estado.

Paquete de actualizacion de herramientas: `payload.zip`, SHA-256 `c95a77cc56936058bda5d533fbb60959140bb0c5ba4d1f6012e4f5750e4fffcd`; siete archivos cotejados mediante PAYLOAD.json. No es un instalador general. Los ZIP aprobados 6510/6512/6517/6518-r3 conservaron sus SHA-256. No hubo migraciones nuevas ni cambios SQL.

## Riesgos y requisitos pendientes

- Certificado del backend vigente hasta **04/12/2026 12:37:14 UTC**. Renovarlo con aprobacion de cambio critico antes de vencer. La persistencia administrativa no anula caducidad criptografica ni otras comprobaciones.
- No hay DNS/certificado confiable de acceso directo aprobados. La validacion del cliente uso tunel SSH; no se modifico Nginx, confianza del sistema ni TLS. No se probo Tauri nativo en esta etapa.
- Aprobar y demostrar cifrado autenticado hasta DVR65, incluido ultimo tramo, antes de ingresar credenciales o habilitar su destino. No se admite HTTP sin proteccion por tener solo autenticacion Digest.
- El perfil SQL/fachada manual actual limita el piloto a un DVR65 y bloquea el motor. La ampliacion requiere un perfil productivo autorizado y revisado, validacion de rutas/protocolos/credenciales/capacidad y lotes pequenos; no retirar restricciones para habilitar indiscriminadamente las 65 sucursales.
- El motor general y sus adaptadores/sondas ofrecen una base para multiples equipos por local; no todos los diagnosticos especificos de routers, telefonos o computadoras estan implementados. No se afirma monitoreo real de esos equipos.
- Las copias cifradas de la base siguen locales; custodia externa de claves no equivale a copia externa de todos los respaldos. Aprobar destino y retencion externa, renovar certificados y revisar almacenamiento/auditoria regularmente.
- Ensayo de reinicio completo del host pendiente. El banner SSH informa actualizaciones disponibles; su evaluacion/aplicacion pertenece a mantenimiento separado, con comprobacion posterior de Node, kernel, I/O y manifiestos. No se instalaron actualizaciones.

## Reversion y siguientes pasos

Ver `OPERACION.md`. La revocacion root puede detener el monitor de forma inmediata sin afectar otros sistemas. Para volver a herramientas anteriores: detener exclusivamente backend, guard.timer y backup.timer/service, deshabilitar el nuevo backup.timer, restaurar los archivos inventariados en ROLLBACK.json con sus modos/propietarios/hashes y retirar solo los archivos nuevos indicados; daemon-reload, verificacion completa y arranque solo con aprobacion valida. La politica v1 anterior conserva su vencimiento original: si ya vencio, dejar detenido. No tocar base, claves, certificados, historial ni respaldos.

La operacion permanente del backend y sus controles estan comprobadas. La siguiente fase debe resolver acceso HTTPS definitivo y transporte cifrado al DVR65 antes de autorizar un primer diagnostico individual; el monitoreo real progresivo sigue condicionado a validacion y autorizacion, sin activacion automatica por esta etapa.

## Archivos locales creados o modificados

- `deployment/linux/production-6518/authorization.cjs` (nuevo), `manual.cjs`, `backup.timer` (nuevo) e `INSTALLATION.md`: autorizacion, separacion de transporte, respaldo diario y mantenimiento.
- `backend/scripts/build-linux-6518.cjs`: generacion de guardia, comparacion de politicas, nuevo control persistente, bloqueo ampliado y template inicialmente revocado.
- `backend/scripts/build-linux.cjs` y `backend/test/linux-deployment.test.js`: exclusion de los artefactos operativos 6524 del paquete general.
- `backend/test/linux-persistent-authorization.test.js` (nuevo): ocho regresiones de autorizacion, integridad, transporte y TLS.
- `deployment/linux/production-6524/`: plan, payload y hashes, ejecutores de auditoria de una sola ejecucion, prueba API/Edge, evidencias verificadas, TEST-RESULTS.json, INTEGRITY.json, este informe y OPERACION.md.
- `README.md`: estado actual y enlaces al informe/operacion. Las secciones de etapas anteriores son historicas; el plazo administrativo de 6.5.23 queda sustituido por esta etapa.

No hay migraciones nuevas, dependencias nuevas ni cambios funcionales de frontend en esta entrega.

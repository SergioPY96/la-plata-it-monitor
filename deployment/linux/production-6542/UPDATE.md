# Actualización 6.5.42 sobre el perfil instalado 6.5.18

Este expediente define y prueba el contrato permitido para la transición de esquema **018 → 019**. `updater.cjs` es el coordinador de fases: requiere evidencia verificada de respaldo y restauración antes de parar el servicio; después aplica una única migración, cambia el release atómicamente, prueba salud y restaura el selector de código anterior si falla. El rollback conserva la migración 019 porque es aditiva; nunca elimina datos ni baja el esquema.

## Controles del contrato

- Perfil instalado exacto: 6.5.18.
- Historial previo exacto: migraciones 001–018 con sus SHA-256 coincidentes con el release.
- Único cambio de esquema: `019_dvr_hdd_event_evidence.sql`, SHA-256 `28e230e34ebf112a86b86356a09a41e751af037a41b23b135cef4de83805736e`.
- Rechaza cualquier diferencia o ausencia en las huellas de política, aprobación de host, tooling, unidad, TLS, nftables, inventario o estado del monitoreo.
- Compara inventario, credenciales cifradas, canales, comprobaciones, incidencias, eventos, notificaciones y activación del programador antes/después.
- No edita aprobaciones, reglas, unidades ni configuración. No añade destinos ni activa equipos.

## Validación aislada

`updater.test.cjs` prueba rechazo de perfil/checksum incorrectos, orden de fases, bloqueo si no se valida restauración, fallo de readiness y rollback de código con el esquema conservado.

`backend/test/update-6542.integration.test.js` construye un esquema desde migraciones 001–018, agrega datos ficticios de inventario, credencial cifrada, chequeo, incidencia, notificación y monitoreo activo. Ejecuta un `pg_dump` real de PostgreSQL en formato custom, lo restaura a otra base temporal, compara la huella de datos, migra la base original 018→019 y simula activación/rollback. El entorno de prueba usa loopback y se destruye al finalizar; no usa datos de Ubuntu ni accede a DVR.

## Límite de despliegue

Este código **no es aún un comando de producción**. El coordinador recibe las operaciones por una interfaz `ops` deliberadamente inyectada y no trae una implementación root que escriba en `/opt`, gestione los archivos de atestación del host, invoque el rol migrador protegido y coordine `systemd`. Tampoco se ha probado contra una copia restaurada del respaldo real cifrado.

Por ese motivo, el perfil no debe instalarse ni ejecutarse en Ubuntu todavía. Antes hace falta una implementación Linux nativa de `ops`, empacada y atestada por el procedimiento 6.5.18, con pruebas de sintaxis y de permisos bajo root en Linux aislado; después una restauración verificada del backup cifrado real en una base aislada. Si el manager 6.5.18 no puede aceptar la nueva atestación sin relajar sus gates, se mantiene el bloqueo y se prepara una revisión nueva del tooling.

No correr `updater.cjs` directamente contra producción: sus funciones no hacen I/O por sí mismas, pero el adaptador de producción aún no existe.

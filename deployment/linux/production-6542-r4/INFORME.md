# La Plata IT Monitor 6.5.42 — compatibilidad con perfil Linux 6.5.18

Fecha: 11/11/2026.

## Resultado de la revisión

No conviene modificar `profile/manage.cjs`, el guardián ni la lista de tooling. El manager 6.5.18 incluye controles de integridad y atestación: rechaza cambios en `schemaHash` o `toolingHash`; cambiar el propio manager invalida la huella de herramientas que valida. También exige que el servicio esté detenido y deshabilitado para actualizar.

Se preparó un paquete dividido que conserva intactas esas herramientas. Su bundle de código reutiliza exactamente el perfil 6.5.18 y su huella de esquema empaquetado (`8448646b8b53d0dd947d2ce446b8ec3ea8d14dd5afff02e1126221f6e26b6695`). El bundle no lleva 019. La migración 019 se entrega en un bundle separado que el `linux/production-6518/migrate.cjs` existente ya acepta; ese bundle contiene únicamente `019_dvr_hdd_event_evidence.sql` con SHA-256 `28e230e34ebf112a86b86356a09a41e751af037a41b23b135cef4de83805736e`.

La historia real de base esperada se verifica aparte, en modo de solo lectura, mediante `CHECK-018.sql`: exige exactamente las migraciones 001–018 y comprueba cada SHA, incluido 018 (`37fd2ce860b64cbda4e3dc432eb78a0605f989b366308bd5b4540dc3f7c43d7e`). El registro de migraciones no forma parte del `schemaHash` de tooling de esta versión del manager: el artefacto aprobado 6.5.18 empaqueta únicamente 001–010. No se debe fingir que ese hash representa el ledger SQL completo.

## Pruebas completadas localmente

- La verificación real del artefacto 6.5.18-r3 confirmó su integridad, hash de esquema y metadata de perfil.
- El `manage.cjs plan` del paquete 6.5.18 aceptó el bundle 6.5.42 compatible. Su plan declara `start=false`, `enable=false`, `migrate=false`; el plan no ejecutó cambios.
- El verificador del bundle de migración aceptó el manifiesto y los archivos; solo incluye SQL 019.
- Las pruebas del paquete rechazan alteraciones en 018, 019, toolingHash y migraciones adicionales.
- La prueba de integración con PostgreSQL temporal realiza dump y restauración aislada, prepara ledger 018, ejecuta `backend/scripts/migrate.js` del bundle con solo 019 y comprueba conservación de inventario, credencial cifrada ficticia, comprobaciones, incidencias, eventos, notificaciones y estado del monitoreo.

## Estado de seguridad y despliegue

No se conectó ni escribió en Ubuntu. No se aplicaron migraciones, no se detuvo el servicio y no se consultaron DVR. No se modificaron los paquetes anteriores.

El paquete es compatible con el **formato/gates del manager**, pero **no queda aprobado para producción**. Falta una restauración satisfactoria del backup cifrado real en PostgreSQL aislado y una prueba Linux nativa bajo el perfil exacto 6.5.18. Antes de producción también se debe confirmar que el `deployment.json` instalado tenga precisamente el `schemaHash` y `toolingHash` fijados por este paquete; el propio manager rechazará cualquier diferencia.

La migración existente requiere que el servicio esté inactivo, que la unidad esté deshabilitada para el paso de actualización y que `monitoring_control.enabled=false`; el rol migrador y `/etc/la-plata-it-monitor-pilot/admin/migration.json` deben seguir sus protecciones actuales. Si el monitoreo estaba habilitado, se debe pausar con auditoría, comprobar que no queden leases y anotar el estado previo. Tras validar salud, un administrador restaura expresamente el estado previo. El paquete no habilita monitoreo.

No hay rollback destructivo del esquema: 019 es aditiva. Si falla el código posterior, el manager selecciona el release anterior; se conserva 019 y el sistema vuelve a 6.5.18. No usar `pg_restore` sobre la base operativa para revertir código.

## Límites confirmados de la evidencia

La prueba local usó Node.js 22.17.1 y PostgreSQL 18 en Windows: 3 comprobaciones de integración aprobadas con dump/restore real de datos ficticios y ejecución real del migrador de aplicación. No ejecutó el wrapper root, systemd, el guardián ni un rollback nativo. No se adaptó el manager instalado para autorizar 018→019: el paquete dividido es una alternativa candidata que requiere revisión del responsable de atestaciones. La conservación aditiva comprobada mediante SQL no equivale a probar la recuperación del servicio. No está listo para desplegar en producción hasta cerrar estos requisitos.

Resultados de regresión de esta entrega: backend 333 aprobadas, 0 fallidas, 30 omitidas; escritorio 156 aprobadas, 0 fallidas, 1 omitida; paquete 4/4; integración aislada 3/3 y API de escritorio 4/4. Las omisiones incluyen pruebas nativas/opt-in; no constituyen evidencia de producción.

Artefacto entregable: la-plata-linux-6542-compatible-r4c.zip y su sidecar SHA-256. Los otros directorios de preparación y ZIP sin sidecar validado no son entregables.

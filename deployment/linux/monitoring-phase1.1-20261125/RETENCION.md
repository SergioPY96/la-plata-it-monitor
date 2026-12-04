# Retención propuesta; no aplicada

La nueva tabla `monitoring_executions` agrega una fila por claim, no por canal ni solicitud Digest. `completed` significa tarea terminada, no salud normal ni consulta necesariamente ejecutada; revisar siempre `real_device_query`, motivo y check vinculado.

Con la topología auditada (60 DVR a 900 s, tres a 300 s, 63 relojes a 300 s y dos grabaciones a 3.600 s), la demanda teórica es **24.912 claims/día** antes de reintentos de adquisición o recuperación de leases: 6.624 generales +18.144 relojes +48 grabaciones. No es una medición nueva del servidor ni autoriza esas cadencias para equipos adicionales.

Propuesta: 30 días de trazas detalladas nuevas y agregados diarios hasta 365 días, con exportación cifrada y respaldo restaurable. No eliminar checks, incidencias, eventos ni históricos actuales. No existe todavía un job de purga aprobado: habilitar una retención requerirá diseño, pruebas y autorización independientes.

Dimensionar mediante `pg_total_relation_size('monitoring_executions')`, filas reales y variación diaria, separando tamaño fijo de páginas/índices. No extrapolar ciegamente una tabla de pocas centenas de filas. Como presupuesto conservador inicial, reservar 2 KiB/claim, aproximadamente 49 MiB/día y 1,43 GiB/30 días; con factor dos para índices/WAL/bloat/operaciones, aproximadamente 2,85 GiB. Son supuestos, no cuotas ni mediciones de producción. WAL depende también del resto de la instancia PostgreSQL y sus respaldos; revisar la retención existente antes de asignar una reserva común.

Mantener los umbrales más estrictos del guardián y de almacenamiento existentes. Proponer aviso al superar 70% de uso o caer por debajo de 15 GiB libres, y bloquear nuevas operaciones pesadas al superar 85% o caer por debajo de 8 GiB, sin perder registros ni desactivar controles. Estos valores no se aplicaron y no sustituyen los límites actuales. Directorios protegidos en ext4 **no son cuotas**.

El futuro mantenimiento debe borrar, si se autoriza, solamente trazas nuevas vencidas, en lotes pequeños con índice y fuera del camino crítico; no VACUUM FULL ni borrado masivo durante monitoreo. Antes: exportación, comprobación de referencias, prueba de restauración y espacio suficiente. Registrar duración, filas y errores sin secretos. Mantener las políticas actuales de backups, logs y custodia hasta aprobar un cambio específico.

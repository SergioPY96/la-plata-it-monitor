# Pruebas omitidas en las suites generales

No se contabilizan como aprobadas. Las suites generales se ejecutaron en Windows sin activar sus integraciones optativas de PostgreSQL/navegador/Linux. Los ensayos nativos específicos de este candidato están documentados por separado en INFORME.md y no equivalen a ejecutar todos estos casos históricos.

## BACKEND — 42

- 6528: autorizacion persistente, sesiones, expiracion y revocacion PostgreSQL. Motivo: integración optativa no habilitada en la ejecución general de Windows; requiere su entorno aislado específico.
- 6533: alert overview and lifecycle with isolated PostgreSQL; no DVR network. Motivo: integración optativa no habilitada en la ejecución general de Windows; requiere su entorno aislado específico.
- 6531 integral: planificador, historial, politicas, alertas, recuperacion y cancelacion. Motivo: integración optativa no habilitada en la ejecución general de Windows; requiere su entorno aislado específico.
- integracion optativa: GET branches coincide con PostgreSQL real sin modificar datos. Motivo: integración optativa no habilitada en la ejecución general de Windows; requiere su entorno aislado específico.
- descubrimiento manual K1: sincronización transaccional idempotente e historial intacto. Motivo: integración optativa no habilitada en la ejecución general de Windows; requiere su entorno aislado específico.
- clock only: 65 DVR, three instances, five-minute cadence, two-read recovery and unchanged other schedules. Motivo: integración optativa no habilitada en la ejecución general de Windows; requiere su entorno aislado específico.
- clock integration: cadence, warning/critical confirmation, recovery, NTP failures, concurrency and recording warning. Motivo: integración optativa no habilitada en la ejecución general de Windows; requiere su entorno aislado específico.
- panel PostgreSQL independiente: lectura coherente, métricas, paginación, antigüedad e historial intacto. Motivo: integración optativa no habilitada en la ejecución general de Windows; requiere su entorno aislado específico.
- diagnóstico manual con PostgreSQL aislado y SOLO respuestas ISAPI simuladas. Motivo: integración optativa no habilitada en la ejecución general de Windows; requiere su entorno aislado específico.
- isolated PostgreSQL: Digest + Streaming registers four cameras, optional HDD timeout and idempotent confirmation. Motivo: integración optativa no habilitada en la ejecución general de Windows; requiere su entorno aislado específico.
- detección/reemplazo: PostgreSQL temporal, equipos independientes y trazabilidad. Motivo: integración optativa no habilitada en la ejecución general de Windows; requiere su entorno aislado específico.
- DVR inventory PostgreSQL: 65 branches, independent DVR, stored errors, duplicates and no writes. Motivo: integración optativa no habilitada en la ejecución general de Windows; requiere su entorno aislado específico.
- DVR overview traverses the complete application router with PostgreSQL, authentication and all filters. Motivo: integración optativa no habilitada en la ejecución general de Windows; requiere su entorno aislado específico.
- isolated PostgreSQL: two failures confirm offline, authentication is distinct and two successes recover without deleting history. Motivo: integración optativa no habilitada en la ejecución general de Windows; requiere su entorno aislado específico.
- 6529: vista tecnica guardada y bloqueo seguro sin consultas a DVR. Motivo: integración optativa no habilitada en la ejecución general de Windows; requiere su entorno aislado específico.
- global DVR interval: isolated PostgreSQL, approval, progressive batches, concurrency, restart, backlog and reversible individual settings. Motivo: integración optativa no habilitada en la ejecución general de Windows; requiere su entorno aislado específico.
- incidencias integrales: PostgreSQL independiente, diagnósticos y DVR exclusivamente simulados. Motivo: integración optativa no habilitada en la ejecución general de Windows; requiere su entorno aislado específico.
- inventario real en esquema temporal: migracion, asociaciones y API administrativa. Motivo: integración optativa no habilitada en la ejecución general de Windows; requiere su entorno aislado específico.
- cache persists across instances; fresh channel evidence opens and recovers incidents 2/2 without changing schedules. Motivo: integración optativa no habilitada en la ejecución general de Windows; requiere su entorno aislado específico.
- Linux: política SQL real + DVR simulado + backup CMS/restore en PostgreSQL independiente. Motivo: integración optativa no habilitada en la ejecución general de Windows; requiere su entorno aislado específico.
- 6518: UI → perfil piloto → PostgreSQL propio → DVR simulado, sin planificador. Motivo: integración optativa no habilitada en la ejecución general de Windows; requiere su entorno aislado específico.
- 658: roles, límites y smoke readonly en base nueva de clúster temporal. Motivo: integración optativa no habilitada en la ejecución general de Windows; requiere su entorno aislado específico.
- 6526: 65 sucursales, TCP simulado multiequipo, incidencias 2/2 y persistencia. Motivo: integración optativa no habilitada en la ejecución general de Windows; requiere su entorno aislado específico.
- 6527: 65 sucursales, ICMP/TCP simulados multiequipo, incidencias 2/2 y persistencia. Motivo: integración optativa no habilitada en la ejecución general de Windows; requiere su entorno aislado específico.
- registro habilita ambos diagnósticos manuales sin listas por ID. Motivo: integración optativa no habilitada en la ejecución general de Windows; requiere su entorno aislado específico.
- 6516: 65 sucursales, multiples DVR, diagnosticos individuales y concurrencia global. Motivo: integración optativa no habilitada en la ejecución general de Windows; requiere su entorno aislado específico.
- persistencia global real en PostgreSQL independiente: reinicios, permisos, pausas y fallos simulados. Motivo: integración optativa no habilitada en la ejecución general de Windows; requiere su entorno aislado específico.
- phase 1: real isolated SQL, authentication deadlines, durable claims, outages and pool recovery. Motivo: integración optativa no habilitada en la ejecución general de Windows; requiere su entorno aislado específico.
- phase 1.1 native current-cadence load: 63 DVR, 304 channels, real SQL, slow/offline fixtures, DB restart. Motivo: integración optativa no habilitada en la ejecución general de Windows; requiere su entorno aislado específico.
- phase 1.1: representative 019 to 020, lock timeout, data preservation, old dispatcher and storage. Motivo: integración optativa no habilitada en la ejecución general de Windows; requiere su entorno aislado específico.
- programador PostgreSQL independiente, DVR simulados, reinicios, permisos e historial. Motivo: integración optativa no habilitada en la ejecución general de Windows; requiere su entorno aislado específico.
- notificaciones reales en PostgreSQL desechable: transacciones, concurrencia, persistencia y eventos 2/2. Motivo: integración optativa no habilitada en la ejecución general de Windows; requiere su entorno aislado específico.
- native protected reader config is root-owned, digest-bound and not writable by the runtime user. Motivo: integración optativa no habilitada en la ejecución general de Windows; requiere su entorno aislado específico.
- reader API: isolated PostgreSQL preserves inventory, checks, incidents, credentials and schedules. Motivo: integración optativa no habilitada en la ejecución general de Windows; requiere su entorno aislado específico.
- grabaciones con PostgreSQL temporal: modelos 26/35/65, API segura e historial independiente. Motivo: integración optativa no habilitada en la ejecución general de Windows; requiere su entorno aislado específico.
- señal: migración e historial en PostgreSQL temporal; ISAPI siempre simulado. Motivo: integración optativa no habilitada en la ejecución general de Windows; requiere su entorno aislado específico.
- 6530 integral: solicitud administrativa, sincronizacion, registro cifrado, alta periodica y revocacion. Motivo: integración optativa no habilitada en la ejecución general de Windows; requiere su entorno aislado específico.
- 6.5.42 compatible: backup/restore aislado, ledger 018, migrator existente aplica solo 019 y rollback conserva esquema. Motivo: integración optativa no habilitada en la ejecución general de Windows; requiere su entorno aislado específico.
- 6542 upgrade: PostgreSQL aislado, backup/restore real, 018→019 y rollback de código. Motivo: integración optativa no habilitada en la ejecución general de Windows; requiere su entorno aislado específico.
- paquete limpio y laboratorio real aislado: TLS, PostgreSQL, simulación y reinicio sin SCM. Motivo: integración optativa no habilitada en la ejecución general de Windows; requiere su entorno aislado específico.
- registro por VPN desde aplicacion: permiso, vista previa, confirmacion y diagnostico sin activar monitoreo. Motivo: integración optativa no habilitada en la ejecución general de Windows; requiere su entorno aislado específico.
- servicio HTTPS + PostgreSQL independiente: persistencia, instancias concurrentes, fallos y recuperación; ISAPI simulado. Motivo: integración optativa no habilitada en la ejecución general de Windows; requiere su entorno aislado específico.

## DESKTOP — 4

- Edge: actual branch screen → authenticated API → isolated PostgreSQL, independent dated camera states. Motivo: integración optativa no habilitada en la ejecución general de Windows; requiere su entorno aislado específico.
- Edge release + isolated PostgreSQL: DVR summary, all branches, protected registration entry and refresh without diagnostics. Motivo: integración optativa no habilitada en la ejecución general de Windows; requiere su entorno aislado específico.
- Edge + isolated PostgreSQL: DVR summary, all branches, protected registration entry and refresh without diagnostics. Motivo: integración optativa no habilitada en la ejecución general de Windows; requiere su entorno aislado específico.
- reemplazo integral: navegador real → Express → PostgreSQL independiente, ISAPI simulado. Motivo: integración optativa no habilitada en la ejecución general de Windows; requiere su entorno aislado específico.

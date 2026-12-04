# Omisiones de la suite inicial

Cada omision se conserva como requisito de entorno, no como aprobacion.

| # | Prueba | Archivo | Variables de entorno detectadas |
|---|---|---|---|
| 1 | 6528: autorizacion persistente, sesiones, expiracion y revocacion PostgreSQL | backend/test/admin-authorizations.integration.test.js | TEST_REPLACEMENT_E2E |
| 2 | 6533: alert overview and lifecycle with isolated PostgreSQL; no DVR network | backend/test/alerts.integration.test.js | TEST_REPLACEMENT_E2E, REPLACEMENT_TEST_DATABASE |
| 3 | 6531 integral: planificador, historial, politicas, alertas, recuperacion y cancelacion | backend/test/automatic-recordings.integration.test.js | TEST_REPLACEMENT_E2E |
| 4 | integracion optativa: GET branches coincide con PostgreSQL real sin modificar datos | backend/test/branches.integration.test.js | TEST_POSTGRES |
| 5 | descubrimiento manual K1: sincronización transaccional idempotente e historial intacto | backend/test/channel-discovery.integration.test.js | TEST_DIAGNOSTICS_POSTGRES |
| 6 | clock only: 65 DVR, three instances, five-minute cadence, two-read recovery and unchanged other schedules | backend/test/clock-five-minute.integration.test.js | TEST_REPLACEMENT_E2E |
| 7 | clock integration: cadence, warning/critical confirmation, recovery, NTP failures, concurrency and recording warning | backend/test/clock.integration.test.js | TEST_REPLACEMENT_E2E |
| 8 | panel PostgreSQL independiente: lectura coherente, métricas, paginación, antigüedad e historial intacto | backend/test/dashboard.integration.test.js | TEST_REPLACEMENT_E2E, REPLACEMENT_TEST_DATABASE |
| 9 | diagnóstico manual con PostgreSQL aislado y SOLO respuestas ISAPI simuladas | backend/test/diagnostics.integration.test.js | TEST_DIAGNOSTICS_POSTGRES |
| 10 | isolated PostgreSQL: Digest + Streaming registers four cameras, optional HDD timeout and idempotent confirmation | backend/test/discovery-streaming.integration.test.js | TEST_DIAGNOSTICS_POSTGRES |
| 11 | detección/reemplazo: PostgreSQL temporal, equipos independientes y trazabilidad | backend/test/discovery.integration.test.js | TEST_DIAGNOSTICS_POSTGRES |
| 12 | DVR inventory PostgreSQL: 65 branches, independent DVR, stored errors, duplicates and no writes | backend/test/dvr-inventory.integration.test.js | TEST_REPLACEMENT_E2E |
| 13 | DVR overview traverses the complete application router with PostgreSQL, authentication and all filters | backend/test/dvr-inventory.integration.test.js | TEST_REPLACEMENT_E2E |
| 14 | isolated PostgreSQL: two failures confirm offline, authentication is distinct and two successes recover without deleting history | backend/test/dvr-offline.integration.test.js | TEST_REPLACEMENT_E2E |
| 15 | 6529: vista tecnica guardada y bloqueo seguro sin consultas a DVR | backend/test/dvr-overview.integration.test.js | TEST_REPLACEMENT_E2E |
| 16 | global DVR interval: isolated PostgreSQL, approval, progressive batches, concurrency, restart, backlog and reversible individual settings | backend/test/global-interval.integration.test.js | TEST_REPLACEMENT_E2E |
| 17 | incidencias integrales: PostgreSQL independiente, diagnósticos y DVR exclusivamente simulados | backend/test/incidents.integration.test.js | TEST_REPLACEMENT_E2E, REPLACEMENT_TEST_DATABASE |
| 18 | inventario real en esquema temporal: migracion, asociaciones y API administrativa | backend/test/inventory.integration.test.js | TEST_INVENTORY_POSTGRES |
| 19 | cache persists across instances; fresh channel evidence opens and recovers incidents 2/2 without changing schedules | backend/test/isapi-cache.integration.test.js | TEST_REPLACEMENT_E2E |
| 20 | Linux: política SQL real + DVR simulado + backup CMS/restore en PostgreSQL independiente | backend/test/linux-deployment.integration.test.js | TEST_REPLACEMENT_E2E, REPLACEMENT_TEST_DATABASE, TEST_POSTGRES_BIN, TEST_OPENSSL_BIN, PATH, S |
| 21 | 6518: UI → perfil piloto → PostgreSQL propio → DVR simulado, sin planificador | backend/test/linux-pilot-6518.integration.test.js | TEST_REPLACEMENT_E2E, REPLACEMENT_TEST_DATABASE, TEST_LINUX_LAB_SOURCE_PROJECT |
| 22 | 658: roles, límites y smoke readonly en base nueva de clúster temporal | backend/test/linux-production-plan.integration.test.js | TEST_REPLACEMENT_E2E, REPLACEMENT_TEST_DATABASE |
| 23 | 6526: 65 sucursales, TCP simulado multiequipo, incidencias 2/2 y persistencia | backend/test/managed-connectivity.integration.test.js | TEST_REPLACEMENT_E2E |
| 24 | 6527: 65 sucursales, ICMP/TCP simulados multiequipo, incidencias 2/2 y persistencia | backend/test/managed-icmp.integration.test.js | TEST_REPLACEMENT_E2E |
| 25 | registro habilita ambos diagnósticos manuales sin listas por ID | backend/test/manual-isapi-targets.integration.test.js | TEST_DIAGNOSTICS_POSTGRES |
| 26 | 6516: 65 sucursales, multiples DVR, diagnosticos individuales y concurrencia global | backend/test/monitoring-65.integration.test.js | TEST_REPLACEMENT_E2E, REPLACEMENT_TEST_DATABASE |
| 27 | persistencia global real en PostgreSQL independiente: reinicios, permisos, pausas y fallos simulados | backend/test/monitoring-persistence.integration.test.js | TEST_REPLACEMENT_E2E, REPLACEMENT_TEST_DATABASE |
| 28 | phase 1: real isolated SQL, authentication deadlines, durable claims, outages and pool recovery | backend/test/monitoring-phase1.integration.test.js | TEST_REPLACEMENT_E2E, REPLACEMENT_TEST_DATABASE |
| 29 | programador PostgreSQL independiente, DVR simulados, reinicios, permisos e historial | backend/test/monitoring.integration.test.js | TEST_REPLACEMENT_E2E, REPLACEMENT_TEST_DATABASE |
| 30 | notificaciones reales en PostgreSQL desechable: transacciones, concurrencia, persistencia y eventos 2/2 | backend/test/notifications.integration.test.js | TEST_REPLACEMENT_E2E, REPLACEMENT_TEST_DATABASE |
| 31 | native protected reader config is root-owned, digest-bound and not writable by the runtime user | backend/test/reader-config.test.js | TEST_READER_CONFIG_FILE, TEST_READER_CONFIG_SHA256 |
| 32 | reader API: isolated PostgreSQL preserves inventory, checks, incidents, credentials and schedules | backend/test/reader-postgres.integration.test.js | TEST_READER_POSTGRES |
| 33 | grabaciones con PostgreSQL temporal: modelos 26/35/65, API segura e historial independiente | backend/test/recordings.integration.test.js | TEST_DIAGNOSTICS_POSTGRES |
| 34 | señal: migración e historial en PostgreSQL temporal; ISAPI siempre simulado | backend/test/signals.integration.test.js | TEST_DIAGNOSTICS_POSTGRES |
| 35 | 6530 integral: solicitud administrativa, sincronizacion, registro cifrado, alta periodica y revocacion | backend/test/target-control.integration.test.js | TEST_REPLACEMENT_E2E, TEST_TARGET_NATIVE_NFT |
| 36 | 6.5.42 compatible: backup/restore aislado, ledger 018, migrator existente aplica solo 019 y rollback conserva esquema | backend/test/update-6542-compatible.integration.test.js | LAPLATA_COMPAT_PACKAGE_ROOT, TEST_COMPAT_6542, LAPLATA_COMPAT_TRANSITION_ROOT, REPLACEMENT_ARTIFACTS_DIR, TEST_POSTGRES_BIN |
| 37 | 6542 upgrade: PostgreSQL aislado, backup/restore real, 018→019 y rollback de código | backend/test/update-6542.integration.test.js | TEST_REPLACEMENT_E2E, REPLACEMENT_ARTIFACTS_DIR, TEST_POSTGRES_BIN |
| 38 | paquete limpio y laboratorio real aislado: TLS, PostgreSQL, simulación y reinicio sin SCM | backend/test/vm-lab-bundle.test.js | TEST_REPLACEMENT_E2E, TEST_POSTGRES_BIN |
| 39 | registro por VPN desde aplicacion: permiso, vista previa, confirmacion y diagnostico sin activar monitoreo | backend/test/vpn-discovery.integration.test.js | TEST_REPLACEMENT_E2E |
| 40 | servicio HTTPS + PostgreSQL independiente: persistencia, instancias concurrentes, fallos y recuperación; ISAPI simulado | backend/test/windows-service.integration.test.js | TEST_REPLACEMENT_E2E, REPLACEMENT_TEST_DATABASE |

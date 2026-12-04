# Adaptación 6.5.42-r5 a la base real 6.5.40

Fecha: 11/11/2026.

## Resultado

Se implementó un adaptador local de actualización con operaciones preflight, prepare, apply y rollback. Parte del procedimiento de 6.5.40 y reutiliza las funciones de operación 6.5.32. Conserva las herramientas y atestaciones instaladas; no intenta aplicar el manager original 6.5.18 sobre una revisión distinta. r4c queda descartado para este servidor.

La huella de migraciones 001–018 calculada sobre el nuevo payload coincide con el schemaHash reportado por Ubuntu: 1e37e2866cdf2b58ab3689e0eafb24bd8c821fead38d7c2bcd93a39c95d537a7. El toolingHash requerido es 53cf061cd7e37e51dfdf618dbf79e7de54e5900aad26145187e8b63624f1fba0. La única migración admitida es 019, SHA 28e230e34ebf112a86b86356a09a41e751af037a41b23b135cef4de83805736e.

El payload conserva las 19 migraciones completas. La actualización combina sus entradas release con las entradas linux del manifiesto vigente; actualiza el hash de esquema y conserva el hash de tooling. El nuevo estado distingue la versión de aplicación y el endurecimiento de arranque 6.5.32.

## Controles implementados

- Verificación del ledger completo, baseline exacta, árbol de archivos instalado, selector current y autorización existente.
- Staging root-owned sin enlaces, con manifiesto completo y fuente legacy fijada por SHA. No importa scripts privilegiados desde /home/lpsupp.
- Lock de despliegue compartido, nueva comprobación antes de la pausa y evidencia de restauración/nativo vinculada al paquete y respaldo, con vencimiento.
- Backup usando el servicio actual, transacción 019 con advisory lock y timeout, SET ROLE al owner del piloto y comprobación de permisos individuales runtime/backup.
- Comparación de configuración, conteos de historia y huella de credenciales cifradas durante la pausa. No se escriben datos de inventario ni se cambia global enabled.
- Comparación de unidades, políticas, configuraciones ajenas y reglas nftables propias/ajenas antes del cambio y arranque.
- Rollback del runtime conservando 019 si fue confirmada. Error crítico y tentativa de parada exclusiva del piloto si falla la recuperación.
- Los recibos de evidencia son entradas root-only de un proceso de ensayo administrado. No son pruebas criptográficas autosuficientes; no se incluyeron recibos positivos ficticios.

## Pruebas ejecutadas

- Diez pruebas de política/orquestación: baseline y checksums, rechazo de cambios no autorizados, pruebas de evidencia, orden del cambio, fallo antes de pausar, fallo de migración, recuperación de código y parada solicitada si falla el rollback. Todas aprobadas.
- PostgreSQL 18 temporal local, independiente: tres comprobaciones aprobadas de backup/restore real con datos ficticios y ejecución del migrador del payload r5 sobre ledger 018. Se verificó 019 y conservación de inventario, credenciales cifradas ficticias, canales, checks, incidencias/eventos, notificaciones y control de monitoreo.
- Cuatro pruebas de API de escritorio aprobadas en el mismo runner; sin DVR reales.
- Comprobación de sintaxis JavaScript y auditoría de cada archivo del paquete.

Las pruebas de orquestación usan operaciones simuladas; no prueban el adaptador privilegiado, el guardián o systemd. El ensayo SQL usa PostgreSQL 18/Node 22 en Windows, no PostgreSQL 16/Node 24 en Ubuntu. No se volvió a atribuir el resultado de fixtures a una restauración del respaldo real.

## Estado y siguiente paso

Adaptación local preparada para revisión y preflight en Ubuntu. **No instalada y no aprobada aún para ejecutar apply en producción.** No se modificó el servidor durante este trabajo, no se detuvo el monitoreo y no se consultó ningún DVR. No se modificaron backend funcional, migraciones existentes, secretos ni paquetes anteriores; no se realizó push.

El siguiente paso es transferir y verificar r5, colocarlo en staging protegido y ejecutar únicamente preflight. Después se necesitan evidencia de restauración del backup real y ensayo nativo del procedimiento bajo las protecciones actuales. prepare y apply son operaciones distintas; prepare genera un backup y apply pausa el backend. Las instrucciones y confirmaciones exactas están en README.md.

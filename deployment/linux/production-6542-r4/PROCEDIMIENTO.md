# Procedimiento controlado propuesto (no ejecutar todavía)

Todo se ejecuta en la ventana aprobada, desde staging root-owned, con el paquete y SHA-256 ya verificados. Si cualquier condición no coincide, abortar sin editar manifiestos, hashes, guardián o configuración.

## Antes de la pausa

1. Restaurar el backup cifrado más reciente en un clúster/base aislados y comparar una huella de datos protegida; conservar evidencia sin filas, tokens o secretos.
2. Verificar en solo lectura el estado de servicio, release actual, `deployment.json`, manifiesto y ledger SQL. Los hashes instalados deben coincidir con `schemaHash=8448646b8b53d0dd947d2ce446b8ec3ea8d14dd5afff02e1126221f6e26b6695` y `toolingHash=27ff7e1409c319cd2926c56619de8f91b85930b038d238de91c00f579a3bf139`. Si el servidor difiere, detenerse: este paquete no sirve para esa revisión.
3. Como el perfil base verifica atestaciones/archivos del bundle, ejecutar `node verify.cjs <raíz-del-paquete>` sobre la extracción final y `node linux/production-6518/profile/manage.cjs plan code-bundle`. Confirmar que el plan no inicia, habilita, migra ni toca red.
4. Utilizando una conexión de solo lectura al rol de migraciones y TLS/CA vigente cuando corresponda, ejecutar `psql ... -v ON_ERROR_STOP=1 -f CHECK-018.sql`. Debe devolver `PASS: exact migration ledger 001-018`. No basta con comprobar solo la fila 018.
5. Registrar el estado anterior del monitoreo global, sucursales/dispositivos autorizados y servicio. Si el global está activo, pausarlo por la operación administrativa auditada; esperar a que terminen los leases. No cambiar autorizaciones de dispositivos.
6. Tomar backup cifrado con el procedimiento existente y completar su restauración de ensayo. No continuar por un mero archivo creado o por una prueba con datos ficticios.

## Pausa y actualización

1. `systemctl disable --now la-plata-it-monitor-pilot.service` y verificar `inactive` y `disabled`. No detener PostgreSQL, Nginx, guardianes globales ni SSH.
2. Ejecutar el migrador ya instalado con el bundle root-owned, sin cambiar tooling:

   ```sh
   /usr/bin/node migration-019-bundle/linux/production-6518/migrate.cjs \
     migration-019-bundle --apply --confirm=MIGRATE_EXCLUSIVE_MONITOR_DB
   ```

   El wrapper usa su `migration.json` protegido, comprueba la base/rol exclusivos, el servicio parado y el scheduler global pausado. El release de migración solo contiene SQL 019. Confirmar en el ledger el nombre y SHA exactos antes de seguir.

3. Ejecutar la operación de código del manager 6.5.18 existente:

   ```sh
   /usr/bin/node code-bundle/linux/production-6518/profile/manage.cjs \
     update code-bundle --apply --confirm=PREPARE_MANUAL_PILOT_6518
   ```

   El manager crea un release nuevo y conmuta `current` atómicamente. La operación no habilita ni inicia el servicio y no modifica tooling, TLS, nftables ni la configuración de monitoreo.

4. Revisar el manifiesto/release seleccionado, ownership, guardia e integridad. Luego iniciar/habilitar el servicio según procedimiento operativo aprobado, validar `/api/service/health`, conexión PostgreSQL, HTTPS y logs protegidos. El scheduler debe seguir pausado durante estas comprobaciones.
5. Comparar conteos/huellas de dispositivos, credenciales cifradas, canales, checks, incidencias/eventos, notificaciones, autorizaciones y monitoreo. Solo después, un administrador puede restaurar la activación anterior del monitoreo con registro de auditoría.

## Reversión

- Si falla `CHECK-018.sql`, backup/restauración o el migrador, no ejecutar la actualización de código. La transacción de migración revierte su SQL si falla.
- Si 019 se aplica y falla el cambio de código o la salud, mantener el scheduler pausado y usar el rollback de código del manager 6.5.18 con el mismo bundle compatible. El manager selecciona `previous`; no borra 019 ni datos.
- Iniciar 6.5.18 y validar salud. Rehabilitar el estado previo del monitoreo solo tras validación explícita.
- Si falla la restauración o se sospecha corrupción, parar y escalar al DBA. Restaurar una base requiere un plan de recuperación separado; no borrar manualmente tablas ni aplicar un rollback inverso.

## Límites pendientes

El paquete no sustituye la aprobación de una ventana de mantenimiento, la evidencia del backup cifrado real restaurado ni el ensayo nativo del manager/guardian/systemd 6.5.18 en una VM/clon aislado. Hasta completar ambas validaciones, no ejecutar estos comandos en el Ubuntu de producción.

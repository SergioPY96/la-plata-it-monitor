-- SOLO LECTURA, ejecutar posteriormente con el rol runtime de la base nueva.
\set ON_ERROR_STOP on
BEGIN READ ONLY;
DO $$ BEGIN IF current_database()<>'laplata_monitor_pilot' OR current_user<>'lp_monitor_pilot_runtime' THEN RAISE EXCEPTION 'Destino runtime no autorizado'; END IF; END $$;
SELECT current_database()='laplata_monitor_pilot' AS correct_database,
       current_user='lp_monitor_pilot_runtime' AS correct_role;
SELECT NOT rolsuper AND NOT rolcreatedb AND NOT rolcreaterole AND NOT rolreplication AS restricted_role
FROM pg_roles WHERE rolname=current_user;
SELECT NOT has_schema_privilege(current_user,'public','CREATE') AS no_schema_ddl,
       NOT has_table_privilege(current_user,'public.checks','DELETE') AS no_history_delete,
       NOT has_table_privilege(current_user,'public.schema_migrations','SELECT') AS no_migration_ledger;
SELECT enabled=false AS monitoring_disabled FROM public.monitoring_control WHERE id=1;
SELECT count(*)=0 AS inventory_empty FROM public.devices;
SELECT current_setting('statement_timeout') AS statement_timeout,
       current_setting('lock_timeout') AS lock_timeout,
       current_setting('work_mem') AS work_mem,
       current_setting('temp_file_limit') AS temp_file_limit;
SELECT pg_database_size(current_database()) AS monitor_database_bytes;
COMMIT;
-- Exigir todos los booleanos true. No consulta credenciales, DVR ni otras bases.

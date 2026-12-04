-- SOLO PROPUESTA DBA para la NUEVA base, tras 01-create.sql/02-policy.sql.
-- No ejecutar en esta etapa. No cambiar postgresql.conf ni otros roles.
\set ON_ERROR_STOP on
BEGIN;
DO $$ BEGIN
 IF current_database()<>'laplata_monitor_prod' OR
 (SELECT pg_get_userbyid(datdba) FROM pg_database WHERE datname=current_database())<>'lp_monitor_owner'
 THEN RAISE EXCEPTION 'Base/propietario no exclusivos'; END IF;
END $$;
ALTER DATABASE laplata_monitor_prod CONNECTION LIMIT 12;
ALTER ROLE lp_monitor_runtime CONNECTION LIMIT 5;
ALTER ROLE lp_monitor_backup CONNECTION LIMIT 1;
ALTER ROLE lp_monitor_migrator CONNECTION LIMIT 1;
ALTER ROLE lp_monitor_admin CONNECTION LIMIT 2;
ALTER ROLE lp_monitor_runtime IN DATABASE laplata_monitor_prod SET statement_timeout='10s';
ALTER ROLE lp_monitor_runtime IN DATABASE laplata_monitor_prod SET lock_timeout='2s';
ALTER ROLE lp_monitor_runtime IN DATABASE laplata_monitor_prod SET idle_in_transaction_session_timeout='15s';
ALTER ROLE lp_monitor_runtime IN DATABASE laplata_monitor_prod SET work_mem='4MB';
ALTER ROLE lp_monitor_runtime IN DATABASE laplata_monitor_prod SET max_parallel_workers_per_gather=0;
ALTER ROLE lp_monitor_runtime IN DATABASE laplata_monitor_prod SET temp_file_limit='64MB';
ALTER ROLE lp_monitor_runtime IN DATABASE laplata_monitor_prod SET search_path=public,pg_catalog;
ALTER ROLE lp_monitor_backup IN DATABASE laplata_monitor_prod SET statement_timeout='900s';
ALTER ROLE lp_monitor_backup IN DATABASE laplata_monitor_prod SET lock_timeout='2s';
ALTER ROLE lp_monitor_backup IN DATABASE laplata_monitor_prod SET idle_in_transaction_session_timeout='15s';
ALTER ROLE lp_monitor_backup IN DATABASE laplata_monitor_prod SET work_mem='4MB';
ALTER ROLE lp_monitor_backup IN DATABASE laplata_monitor_prod SET max_parallel_workers_per_gather=0;
ALTER ROLE lp_monitor_backup IN DATABASE laplata_monitor_prod SET temp_file_limit='64MB';
ALTER ROLE lp_monitor_backup IN DATABASE laplata_monitor_prod SET default_transaction_read_only=on;
COMMIT;
-- Los límites de conexión son por rol. statement_timeout/work_mem son defaults,
-- no un presupuesto duro del servidor ni del cluster compartido.
-- temp_file_limit es por proceso; no limita tablas/índices/WAL.

-- SOLO FUTURA EJECUCION MANUAL DBA; psql -X -v ON_ERROR_STOP=1 -d postgres -f ...
-- No reutiliza roles ni bases de Soporte IT. Aborta si un nombre ya existe.
\set ON_ERROR_STOP on
DO $$ BEGIN
 IF current_database()<>'postgres' OR EXISTS(SELECT 1 FROM pg_database WHERE datname='laplata_monitor_prod')
 OR EXISTS(SELECT 1 FROM pg_roles WHERE rolname IN ('lp_monitor_owner','lp_monitor_migrator','lp_monitor_admin','lp_monitor_runtime','lp_monitor_backup'))
 THEN RAISE EXCEPTION 'Destino o nombres no exclusivos; detener y revisar'; END IF;
END $$;
BEGIN;
CREATE ROLE lp_monitor_owner NOLOGIN NOSUPERUSER NOCREATEDB NOCREATEROLE NOREPLICATION;
CREATE ROLE lp_monitor_migrator LOGIN NOINHERIT NOSUPERUSER NOCREATEDB NOCREATEROLE NOREPLICATION;
CREATE ROLE lp_monitor_admin LOGIN NOINHERIT NOSUPERUSER NOCREATEDB NOCREATEROLE NOREPLICATION;
CREATE ROLE lp_monitor_runtime LOGIN NOINHERIT NOSUPERUSER NOCREATEDB NOCREATEROLE NOREPLICATION;
CREATE ROLE lp_monitor_backup LOGIN NOINHERIT NOSUPERUSER NOCREATEDB NOCREATEROLE NOREPLICATION;
GRANT lp_monitor_owner TO lp_monitor_migrator,lp_monitor_admin;
COMMIT;
CREATE DATABASE laplata_monitor_prod OWNER lp_monitor_owner;
REVOKE ALL ON DATABASE laplata_monitor_prod FROM PUBLIC;
GRANT CONNECT ON DATABASE laplata_monitor_prod TO lp_monitor_migrator,lp_monitor_admin,lp_monitor_runtime,lp_monitor_backup;
-- Asignar contraseñas distintas por \password interactivo, nunca literales ni argumentos.
-- Ante fallo intermedio: inspección DBA; no eliminar ni reutilizar nombres automáticamente.

-- SOLO FUTURA EJECUCION MANUAL DBA; psql -X -v ON_ERROR_STOP=1 -d postgres -f ...
-- No reutiliza roles ni bases de Soporte IT. Aborta si un nombre ya existe.
\set ON_ERROR_STOP on
DO $$ BEGIN
 IF current_database()<>'postgres' OR EXISTS(SELECT 1 FROM pg_database WHERE datname='laplata_monitor_pilot')
 OR EXISTS(SELECT 1 FROM pg_roles WHERE rolname IN ('lp_monitor_pilot_owner','lp_monitor_pilot_migrator','lp_monitor_pilot_admin','lp_monitor_pilot_runtime','lp_monitor_pilot_backup'))
 THEN RAISE EXCEPTION 'Destino o nombres no exclusivos; detener y revisar'; END IF;
END $$;
BEGIN;
CREATE ROLE lp_monitor_pilot_owner NOLOGIN NOSUPERUSER NOCREATEDB NOCREATEROLE NOREPLICATION;
CREATE ROLE lp_monitor_pilot_migrator LOGIN NOINHERIT NOSUPERUSER NOCREATEDB NOCREATEROLE NOREPLICATION;
CREATE ROLE lp_monitor_pilot_admin LOGIN NOINHERIT NOSUPERUSER NOCREATEDB NOCREATEROLE NOREPLICATION;
CREATE ROLE lp_monitor_pilot_runtime LOGIN NOINHERIT NOSUPERUSER NOCREATEDB NOCREATEROLE NOREPLICATION;
CREATE ROLE lp_monitor_pilot_backup LOGIN NOINHERIT NOSUPERUSER NOCREATEDB NOCREATEROLE NOREPLICATION;
GRANT lp_monitor_pilot_owner TO lp_monitor_pilot_migrator,lp_monitor_pilot_admin;
COMMIT;
CREATE DATABASE laplata_monitor_pilot OWNER lp_monitor_pilot_owner;
REVOKE ALL ON DATABASE laplata_monitor_pilot FROM PUBLIC;
GRANT CONNECT ON DATABASE laplata_monitor_pilot TO lp_monitor_pilot_migrator,lp_monitor_pilot_admin,lp_monitor_pilot_runtime,lp_monitor_pilot_backup;
-- Asignar contraseñas distintas por \password interactivo, nunca literales ni argumentos.
-- Ante fallo intermedio: inspección DBA; no eliminar ni reutilizar nombres automáticamente.

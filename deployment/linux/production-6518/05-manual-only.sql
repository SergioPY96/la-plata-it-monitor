-- SOLO base piloto exclusiva, después de migraciones existentes y política de permisos.
DO $$ BEGIN IF current_database()<>'laplata_monitor_pilot' THEN RAISE EXCEPTION 'Base no autorizada'; END IF; END $$;
BEGIN;
ALTER TABLE monitoring_control ADD CONSTRAINT pilot_no_scheduler CHECK (enabled=false);
ALTER TABLE branches ADD CONSTRAINT pilot_no_branch_monitor CHECK (enabled=false);
ALTER TABLE devices ADD CONSTRAINT pilot_no_device_monitor CHECK (enabled=false);
ALTER TABLE devices ADD CONSTRAINT pilot_dvr_target CHECK (device_type='dvr' AND ip_address=inet '172.168.165.8' AND (port IS NULL OR port IN (80,443)) AND (protocol IS NULL OR protocol IN ('http','https')));
CREATE UNIQUE INDEX pilot_one_active_device ON devices ((1)) WHERE lifecycle_status='active';
CREATE FUNCTION pilot_branch_guard() RETURNS trigger LANGUAGE plpgsql SET search_path=pg_catalog,public AS $$ BEGIN
 IF NOT EXISTS(SELECT 1 FROM public.branches WHERE id=NEW.branch_id AND number=65) THEN RAISE EXCEPTION 'Solo sucursal piloto' USING ERRCODE='23514'; END IF; RETURN NEW; END $$;
CREATE TRIGGER pilot_device_branch BEFORE INSERT OR UPDATE ON devices FOR EACH ROW EXECUTE FUNCTION pilot_branch_guard();
REVOKE INSERT,UPDATE,DELETE ON monitoring_control,device_monitoring FROM lp_monitor_pilot_runtime;
REVOKE INSERT,UPDATE,DELETE ON branches FROM lp_monitor_pilot_runtime;
GRANT INSERT(number,name,enabled) ON branches TO lp_monitor_pilot_runtime;
-- La aplicación puede registrar sucursales deshabilitadas; nunca UPDATE enabled.
REVOKE ALL ON FUNCTION pilot_branch_guard() FROM PUBLIC;
COMMIT;

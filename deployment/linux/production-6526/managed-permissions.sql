-- Solo base del monitor; expansion autorizada de inventario, no activa monitoreo.
DO $$ BEGIN IF current_database()<>'laplata_monitor_pilot' THEN RAISE EXCEPTION 'Base no autorizada'; END IF; IF EXISTS(SELECT 1 FROM monitoring_control WHERE enabled) OR EXISTS(SELECT 1 FROM device_monitoring WHERE lease_until>now()) THEN RAISE EXCEPTION 'Detenga el motor y pause antes de ampliar'; END IF; END $$;
ALTER TABLE monitoring_control DROP CONSTRAINT pilot_no_scheduler;
ALTER TABLE branches DROP CONSTRAINT pilot_no_branch_monitor;
ALTER TABLE devices DROP CONSTRAINT pilot_no_device_monitor;
ALTER TABLE devices DROP CONSTRAINT pilot_dvr_target;
DROP INDEX pilot_one_active_device;
DROP TRIGGER pilot_device_branch ON devices;
DROP FUNCTION pilot_branch_guard();
GRANT SELECT,INSERT,UPDATE ON monitoring_control,device_monitoring TO lp_monitor_pilot_runtime;
GRANT UPDATE(enabled) ON branches TO lp_monitor_pilot_runtime;
GRANT INSERT ON monitoring_audit TO lp_monitor_pilot_runtime;
GRANT USAGE,SELECT ON ALL SEQUENCES IN SCHEMA public TO lp_monitor_pilot_runtime;

-- Ejecutar SOLO en la base exclusiva, tras migrar como SET ROLE lp_monitor_pilot_owner.
DO $$ BEGIN IF current_database()<>'laplata_monitor_pilot' THEN RAISE EXCEPTION 'Base no autorizada'; END IF; END $$;
REVOKE ALL ON SCHEMA public FROM PUBLIC;
ALTER SCHEMA public OWNER TO lp_monitor_pilot_owner;
GRANT USAGE ON SCHEMA public TO lp_monitor_pilot_runtime,lp_monitor_pilot_backup;
GRANT SELECT,INSERT,UPDATE ON ALL TABLES IN SCHEMA public TO lp_monitor_pilot_runtime;
GRANT USAGE,SELECT ON ALL SEQUENCES IN SCHEMA public TO lp_monitor_pilot_runtime;
REVOKE ALL ON TABLE public.schema_migrations FROM lp_monitor_pilot_runtime;
GRANT SELECT ON ALL TABLES IN SCHEMA public TO lp_monitor_pilot_backup;
GRANT SELECT ON ALL SEQUENCES IN SCHEMA public TO lp_monitor_pilot_backup;
ALTER DEFAULT PRIVILEGES FOR ROLE lp_monitor_pilot_owner IN SCHEMA public GRANT SELECT,INSERT,UPDATE ON TABLES TO lp_monitor_pilot_runtime;
ALTER DEFAULT PRIVILEGES FOR ROLE lp_monitor_pilot_owner IN SCHEMA public GRANT USAGE,SELECT ON SEQUENCES TO lp_monitor_pilot_runtime;
ALTER DEFAULT PRIVILEGES FOR ROLE lp_monitor_pilot_owner IN SCHEMA public GRANT SELECT ON TABLES TO lp_monitor_pilot_backup;
ALTER DEFAULT PRIVILEGES FOR ROLE lp_monitor_pilot_owner IN SCHEMA public GRANT SELECT ON SEQUENCES TO lp_monitor_pilot_backup;

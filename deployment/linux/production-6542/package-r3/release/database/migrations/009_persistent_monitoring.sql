-- No hereda activaciones de procesos anteriores ni habilita sucursales/dispositivos.
CREATE TABLE monitoring_control (
  id smallint PRIMARY KEY CHECK (id=1),
  enabled boolean NOT NULL DEFAULT false,
  revision bigint NOT NULL DEFAULT 0 CHECK (revision>=0),
  activated_at timestamptz,
  paused_at timestamptz,
  updated_at timestamptz NOT NULL DEFAULT now(),
  next_dispatch_at timestamptz NOT NULL DEFAULT now(),
  CHECK (NOT enabled OR (activated_at IS NOT NULL AND revision>0))
);
INSERT INTO monitoring_control(id) VALUES(1);
ALTER TABLE device_monitoring ADD COLUMN claimed_revision bigint,
  ADD COLUMN last_error_category text CHECK (last_error_category IN
    ('security_unavailable','target_not_authorized','busy','interrupted','authentication','device_error'));
ALTER TABLE monitoring_audit DROP CONSTRAINT monitoring_audit_action_check;
ALTER TABLE monitoring_audit ADD CONSTRAINT monitoring_audit_action_check CHECK (action IN
  ('runtime_activate','runtime_pause','branch_config','device_config','runtime_restart','runtime_restore','runtime_blocked','runtime_recovered','runtime_stop'));
ALTER TABLE monitoring_audit ADD COLUMN details jsonb NOT NULL DEFAULT '{}'::jsonb CHECK (jsonb_typeof(details)='object');
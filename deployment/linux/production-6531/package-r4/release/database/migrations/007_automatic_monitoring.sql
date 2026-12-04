-- No cambia enabled ni habilita equipos existentes. La ejecución requiere además
-- una activación administrativa del proceso, que nunca se persiste ni se hereda.
CREATE TABLE device_monitoring (
  device_id bigint PRIMARY KEY REFERENCES devices(id) ON DELETE RESTRICT,
  interval_seconds integer NOT NULL DEFAULT 900 CHECK (interval_seconds BETWEEN 60 AND 86400),
  next_due_at timestamptz NOT NULL DEFAULT now(),
  claim_token uuid,
  lease_until timestamptz,
  last_attempt_at timestamptz,
  last_check_id bigint,
  last_outcome text CHECK (last_outcome IN ('completed','busy','error','paused')),
  CHECK ((claim_token IS NULL) = (lease_until IS NULL)),
  FOREIGN KEY (last_check_id,device_id) REFERENCES checks(id,device_id) ON DELETE RESTRICT
);
CREATE INDEX device_monitoring_due_idx ON device_monitoring(next_due_at);
CREATE TABLE monitoring_audit (
  id bigint GENERATED ALWAYS AS IDENTITY PRIMARY KEY,
  action text NOT NULL CHECK (action IN ('runtime_activate','runtime_pause','branch_config','device_config')),
  instance_id uuid NOT NULL,
  branch_id bigint REFERENCES branches(id) ON DELETE RESTRICT,
  device_id bigint REFERENCES devices(id) ON DELETE RESTRICT,
  enabled boolean NOT NULL,
  interval_seconds integer CHECK (interval_seconds BETWEEN 60 AND 86400),
  created_at timestamptz NOT NULL DEFAULT now()
);

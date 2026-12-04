-- Inventario independiente de la habilitación de monitoreo. No consulta dispositivos.
ALTER TABLE devices ADD COLUMN lifecycle_status text NOT NULL DEFAULT 'active'
 CHECK (lifecycle_status IN ('active','replaced'));
ALTER TABLE devices ADD COLUMN retired_at timestamptz;
ALTER TABLE devices ADD CONSTRAINT devices_retirement_consistent
 CHECK ((lifecycle_status='replaced')=(retired_at IS NOT NULL));
DROP INDEX devices_branch_ip_unique;
CREATE UNIQUE INDEX devices_branch_ip_unique ON devices(branch_id,ip_address) WHERE lifecycle_status='active';
CREATE UNIQUE INDEX devices_active_recorder_endpoint_unique
 ON devices(ip_address,coalesce(port,0),coalesce(protocol,''))
 WHERE lifecycle_status='active' AND device_type IN ('dvr','nvr');
CREATE TABLE device_registrations (
 device_id bigint PRIMARY KEY REFERENCES devices(id) ON DELETE RESTRICT,
 branch_id bigint NOT NULL REFERENCES branches(id) ON DELETE RESTRICT,
 previous_device_id bigint UNIQUE REFERENCES devices(id) ON DELETE RESTRICT,
 preview_id uuid NOT NULL UNIQUE,
 actor_hash char(64) NOT NULL,
 approved_ip inet NOT NULL,
 approved_port integer NOT NULL CHECK (approved_port BETWEEN 1 AND 65535),
 approved_protocol text NOT NULL CHECK (approved_protocol IN ('http','https')),
 observed_at timestamptz NOT NULL,
 registered_at timestamptz NOT NULL DEFAULT now(),
 detection jsonb NOT NULL CHECK (jsonb_typeof(detection)='object'),
 FOREIGN KEY(device_id,branch_id) REFERENCES devices(id,branch_id) ON DELETE RESTRICT,
 FOREIGN KEY(previous_device_id,branch_id) REFERENCES devices(id,branch_id) ON DELETE RESTRICT,
 CHECK(previous_device_id IS NULL OR previous_device_id<>device_id)
);

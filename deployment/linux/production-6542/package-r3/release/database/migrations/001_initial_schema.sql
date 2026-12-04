CREATE TABLE branches (
  id bigint GENERATED ALWAYS AS IDENTITY PRIMARY KEY,
  number smallint NOT NULL UNIQUE CHECK (number BETWEEN 1 AND 65),
  name text NOT NULL CHECK (btrim(name) <> ''),
  enabled boolean NOT NULL DEFAULT false,
  default_dvr_ip inet GENERATED ALWAYS AS
    (('172.168.' || (100 + number)::text || '.8')::inet) STORED,
  created_at timestamptz NOT NULL DEFAULT now()
);

CREATE TABLE devices (
  id bigint GENERATED ALWAYS AS IDENTITY PRIMARY KEY,
  branch_id bigint NOT NULL REFERENCES branches(id) ON DELETE RESTRICT,
  name text NOT NULL CHECK (btrim(name) <> ''),
  device_type text NOT NULL CHECK (device_type IN
    ('dvr', 'nvr', 'camera', 'computer', 'ip_phone', 'router', 'printer')),
  -- Direccion explicita: admite excepciones y varios DVR por sucursal.
  ip_address inet NOT NULL CHECK (
    (family(ip_address) = 4 AND masklen(ip_address) = 32) OR
    (family(ip_address) = 6 AND masklen(ip_address) = 128)),
  port integer CHECK (port BETWEEN 1 AND 65535),
  manufacturer text,
  model text,
  firmware_version text,
  serial_number text,
  channel_capacity integer CHECK (channel_capacity > 0),
  adapter_key text,
  capabilities jsonb NOT NULL DEFAULT '{}'::jsonb CHECK (jsonb_typeof(capabilities) = 'object'),
  capabilities_detected_at timestamptz,
  enabled boolean NOT NULL DEFAULT false,
  status text NOT NULL DEFAULT 'unknown' CHECK (status IN ('unknown', 'online', 'offline', 'degraded')),
  last_checked_at timestamptz,
  created_at timestamptz NOT NULL DEFAULT now(),
  UNIQUE (id, device_type),
  CHECK (device_type IN ('dvr', 'nvr') OR channel_capacity IS NULL)
);
CREATE INDEX devices_branch_idx ON devices(branch_id);

-- Sin columnas de usuario/contrasena en texto plano. Se reserva un sobre AES-256-GCM.
-- La clave pertenece a un gestor de secretos externo, nunca a esta base.
CREATE TABLE device_credentials (
  device_id bigint PRIMARY KEY REFERENCES devices(id) ON DELETE CASCADE,
  algorithm text NOT NULL DEFAULT 'aes-256-gcm' CHECK (algorithm = 'aes-256-gcm'),
  ciphertext bytea NOT NULL CHECK (octet_length(ciphertext) > 0),
  nonce bytea NOT NULL CHECK (octet_length(nonce) = 12),
  auth_tag bytea NOT NULL CHECK (octet_length(auth_tag) = 16),
  key_reference text NOT NULL CHECK (btrim(key_reference) <> ''),
  created_at timestamptz NOT NULL DEFAULT now()
);

CREATE TABLE dvr_channels (
  id bigint GENERATED ALWAYS AS IDENTITY PRIMARY KEY,
  device_id bigint NOT NULL,
  recorder_type text NOT NULL CHECK (recorder_type IN ('dvr', 'nvr')),
  channel_number integer NOT NULL CHECK (channel_number > 0),
  name text,
  enabled boolean NOT NULL DEFAULT true,
  status text NOT NULL DEFAULT 'unknown' CHECK (status IN ('unknown', 'online', 'offline', 'disabled')),
  capabilities jsonb NOT NULL DEFAULT '{}'::jsonb CHECK (jsonb_typeof(capabilities) = 'object'),
  created_at timestamptz NOT NULL DEFAULT now(),
  FOREIGN KEY (device_id, recorder_type) REFERENCES devices(id, device_type) ON DELETE RESTRICT,
  UNIQUE (device_id, channel_number),
  UNIQUE (id, device_id)
);

CREATE TABLE checks (
  id bigint GENERATED ALWAYS AS IDENTITY PRIMARY KEY,
  device_id bigint NOT NULL REFERENCES devices(id) ON DELETE RESTRICT,
  channel_id bigint,
  check_type text NOT NULL CHECK (btrim(check_type) <> ''),
  method text NOT NULL CHECK (btrim(method) <> ''),
  status text NOT NULL CHECK (status IN ('ok', 'warning', 'critical', 'unknown', 'unsupported', 'error')),
  started_at timestamptz NOT NULL DEFAULT now(),
  finished_at timestamptz,
  latency_ms integer CHECK (latency_ms >= 0),
  -- Solo resultados normalizados y sin secretos; nunca respuestas crudas de equipos.
  details jsonb NOT NULL DEFAULT '{}'::jsonb CHECK (jsonb_typeof(details) = 'object'),
  FOREIGN KEY (channel_id, device_id) REFERENCES dvr_channels(id, device_id) ON DELETE RESTRICT,
  UNIQUE (id, device_id),
  CHECK (finished_at IS NULL OR finished_at >= started_at)
);
CREATE INDEX checks_device_time_idx ON checks(device_id, started_at DESC);
CREATE INDEX checks_channel_idx ON checks(channel_id) WHERE channel_id IS NOT NULL;

CREATE TABLE incidents (
  id bigint GENERATED ALWAYS AS IDENTITY PRIMARY KEY,
  device_id bigint NOT NULL REFERENCES devices(id) ON DELETE RESTRICT,
  channel_id bigint,
  source_check_id bigint,
  title text NOT NULL CHECK (btrim(title) <> ''),
  description text,
  severity text NOT NULL CHECK (severity IN ('info', 'warning', 'critical')),
  status text NOT NULL DEFAULT 'open' CHECK (status IN ('open', 'acknowledged', 'resolved')),
  opened_at timestamptz NOT NULL DEFAULT now(),
  resolved_at timestamptz,
  FOREIGN KEY (channel_id, device_id) REFERENCES dvr_channels(id, device_id) ON DELETE RESTRICT,
  FOREIGN KEY (source_check_id, device_id) REFERENCES checks(id, device_id) ON DELETE RESTRICT,
  CHECK ((status = 'resolved') = (resolved_at IS NOT NULL)),
  CHECK (resolved_at IS NULL OR resolved_at >= opened_at)
);
CREATE INDEX incidents_device_time_idx ON incidents(device_id, opened_at DESC);
CREATE INDEX incidents_active_idx ON incidents(status, severity) WHERE status <> 'resolved';
CREATE INDEX incidents_channel_idx ON incidents(channel_id) WHERE channel_id IS NOT NULL;
CREATE INDEX incidents_source_check_idx ON incidents(source_check_id) WHERE source_check_id IS NOT NULL;

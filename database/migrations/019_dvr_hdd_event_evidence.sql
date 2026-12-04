-- Conserva únicamente evidencia normalizada de eventos HDD recibidos por ISAPI.
-- No guarda el texto crudo de los logs del DVR.
CREATE TABLE dvr_hdd_event_evidence (
  device_id bigint NOT NULL REFERENCES devices(id) ON DELETE RESTRICT,
  fingerprint char(64) NOT NULL CHECK (fingerprint ~ '^[0-9a-f]{64}$'),
  event_code text NOT NULL CHECK (event_code IN ('read_write_error','disk_error','storage_error')),
  transition text NOT NULL CHECK (transition IN ('failure','recovery')),
  event_at timestamptz NOT NULL,
  observed_at timestamptz NOT NULL,
  disk_id text CHECK (disk_id IS NULL OR disk_id ~ '^[A-Za-z0-9_.-]{1,32}$'),
  channel_id text CHECK (channel_id IS NULL OR channel_id ~ '^[A-Za-z0-9_.-]{1,32}$'),
  source_check_id bigint NOT NULL,
  incident_id bigint REFERENCES incidents(id) ON DELETE RESTRICT,
  evidence_state text NOT NULL CHECK (evidence_state IN ('active','recovered','unmatched_recovery')),
  resolved_at timestamptz,
  PRIMARY KEY(device_id,fingerprint),
  FOREIGN KEY(source_check_id,device_id) REFERENCES checks(id,device_id) ON DELETE RESTRICT,
  CHECK ((evidence_state='recovered') = (resolved_at IS NOT NULL))
);
CREATE INDEX dvr_hdd_event_active_idx ON dvr_hdd_event_evidence(device_id,event_code,disk_id,event_at DESC)
  WHERE evidence_state='active';
CREATE INDEX dvr_hdd_event_history_idx ON dvr_hdd_event_evidence(device_id,event_at DESC);

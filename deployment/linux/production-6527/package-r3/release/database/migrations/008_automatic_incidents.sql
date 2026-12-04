-- Las filas anteriores conservan estado, referencias y fechas; su origen es manual.
ALTER TABLE incidents
  ADD COLUMN origin text NOT NULL DEFAULT 'manual' CHECK (origin IN ('manual','automatic')),
  ADD COLUMN problem_type text CHECK (problem_type IN ('connection','hdd','signal')),
  ADD COLUMN first_detected_at timestamptz,
  ADD COLUMN last_detected_at timestamptz,
  ADD COLUMN updated_at timestamptz,
  ADD CONSTRAINT automatic_incident_scope CHECK (origin <> 'automatic' OR
    (problem_type IS NOT NULL AND ((problem_type='signal') = (channel_id IS NOT NULL))));
CREATE UNIQUE INDEX incidents_automatic_active_unique ON incidents(device_id,problem_type,COALESCE(channel_id,0))
  WHERE origin='automatic' AND status<>'resolved';
CREATE TABLE incident_events (
  id bigint GENERATED ALWAYS AS IDENTITY PRIMARY KEY,
  incident_id bigint NOT NULL REFERENCES incidents(id) ON DELETE RESTRICT,
  source_check_id bigint REFERENCES checks(id) ON DELETE RESTRICT,
  event_type text NOT NULL CHECK (event_type IN ('opened','failure_observed','recovery_pending','recovered','status_changed')),
  actor text NOT NULL CHECK (actor IN ('automatic','administrator')),
  previous_status text CHECK (previous_status IN ('open','acknowledged','resolved')),
  status text NOT NULL CHECK (status IN ('open','acknowledged','resolved')),
  note text CHECK (length(note)<=500),
  created_at timestamptz NOT NULL DEFAULT now()
);
CREATE INDEX incident_events_history_idx ON incident_events(incident_id,created_at DESC,id DESC);
CREATE TABLE incident_rules_state (
  device_id bigint NOT NULL REFERENCES devices(id) ON DELETE RESTRICT,
  problem_type text NOT NULL CHECK (problem_type IN ('connection','hdd','signal')),
  channel_id bigint,
  channel_key bigint GENERATED ALWAYS AS (COALESCE(channel_id,0)) STORED,
  failure_streak smallint NOT NULL DEFAULT 0 CHECK (failure_streak BETWEEN 0 AND 2),
  success_streak smallint NOT NULL DEFAULT 0 CHECK (success_streak BETWEEN 0 AND 2),
  first_failure_at timestamptz,
  last_check_id bigint NOT NULL,
  PRIMARY KEY(device_id,problem_type,channel_key),
  FOREIGN KEY(channel_id,device_id) REFERENCES dvr_channels(id,device_id) ON DELETE RESTRICT,
  FOREIGN KEY(last_check_id,device_id) REFERENCES checks(id,device_id) ON DELETE RESTRICT,
  CHECK ((problem_type='signal') = (channel_id IS NOT NULL))
);
CREATE TABLE incident_device_cursor (
  device_id bigint PRIMARY KEY REFERENCES devices(id) ON DELETE RESTRICT,
  last_check_id bigint NOT NULL,
  target_signature text,
  FOREIGN KEY(last_check_id,device_id) REFERENCES checks(id,device_id) ON DELETE RESTRICT
);
CREATE TABLE incident_evaluations (
  check_id bigint PRIMARY KEY,
  device_id bigint NOT NULL,
  evaluated_at timestamptz NOT NULL DEFAULT now(),
  FOREIGN KEY(check_id,device_id) REFERENCES checks(id,device_id) ON DELETE RESTRICT
);